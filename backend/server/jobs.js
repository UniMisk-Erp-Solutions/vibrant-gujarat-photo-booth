// Generation jobs: one per visitor photo, held in memory until collected.
import { createHash, randomBytes } from 'node:crypto';

import * as images from './images.js';
import { ArchiveFailed } from './archive.js';
import { LimitReached } from './ledger.js';
import { logger } from './logs.js';
import { buildPrompt } from './prompts.js';
import * as wavespeed from './wavespeed.js';

const log = logger('photobooth');

// A request ID was reused for a different photo or template
export class RequestConflict extends Error {}

// Sleeps, and stops early (rejecting) when the job is cancelled
const sleep = (seconds, signal) =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, seconds * 1000);
    signal.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), { once: true });
  });

class TimedOut extends Error {}
class Cancelled extends Error {}

// One at a time, in order: the checks in create() must not interleave
class Mutex {
  #tail = Promise.resolve();
  run(work) {
    const result = this.#tail.then(work);
    this.#tail = result.catch(() => undefined);
    return result;
  }
}

export class JobManager {
  constructor(settings, ledger, client, prompts, archive = null) {
    this.settings = settings;
    this.archive = archive;
    this.prompts = prompts;
    this.ledger = ledger;
    this.client = client;
    this.jobs = new Map();
    this.requests = new Map(); // request ID -> job ID
    this.mutex = new Mutex();
  }

  get paid() {
    return this.settings.aiProvider === 'wavespeed';
  }

  /** Returns the existing job for a repeated request, so it costs nothing. */
  create(requestId, templateId, photo, sessionId, people, experience) {
    const key = `${templateId}/${experience}/${people}`;
    const fingerprint = createHash('sha256').update(key).update(Buffer.from([0])).update(photo).digest('hex');
    return this.mutex.run(async () => {
      this.prune();
      const known = this.jobs.get(this.requests.get(requestId) ?? '');
      if (known && known.fingerprint !== fingerprint) throw new RequestConflict();
      const same = [...this.jobs.values()].reverse().find((j) => j.fingerprint === fingerprint && j.status !== 'failed');
      if (same) {
        this.requests.set(requestId, same.id);
        return same;
      }
      // One paid portrait per visit: a second photo or template in the same
      // visit gets the portrait already made or being made
      if (this.paid && sessionId) {
        const earlier = [...this.jobs.values()].find((j) => j.sessionId === sessionId && j.status !== 'failed');
        if (earlier) {
          this.requests.set(requestId, earlier.id);
          return earlier;
        }
      }

      // No paid portrait without a working permanent archive: asked before anything is
      // reserved or submitted, so a refusal costs nothing
      if (this.paid && !(this.archive && (await this.archive.ready()))) throw new ArchiveFailed('archive_unavailable');

      const job = {
        id: randomBytes(24).toString('base64url'),
        requestId,
        fingerprint,
        templateId,
        placeholder: !this.paid,
        sessionId,
        people,
        experience,
        shareToken: null,
        shareExpires: 0,
        portraitId: null, // the archive's ID, once the portrait is saved for good
        status: 'processing', // processing | succeeded | failed
        error: null, // failed | timeout
        image: null,
        mediaType: null,
        created: performance.now() / 1000,
        abort: new AbortController(),
      };
      // A paid task from before a restart or an expired result is collected
      // again rather than bought again
      const earlierTask = this.paid ? await this.ledger.resumableTask(fingerprint) : null;
      let attemptId;
      let taskId;
      if (earlierTask) {
        attemptId = earlierTask.id;
        taskId = earlierTask.task_id;
      } else {
        taskId = null;
        attemptId = await this.ledger.reserve({
          requestId,
          fingerprint,
          templateId,
          provider: this.settings.aiProvider,
          billable: this.paid,
          settings: this.settings,
          sessionId,
        });
      }
      this.jobs.set(job.id, job);
      this.requests.set(requestId, job.id);
      job.task = this.#run(job, attemptId, taskId, photo);
      return job;
    });
  }

  async #run(job, attemptId, taskId, photo) {
    const { signal } = job.abort;
    const timer = setTimeout(() => job.abort.abort(new TimedOut()), this.settings.jobTimeoutSeconds * 1000);
    try {
      let data;
      if (this.paid) {
        data = await this.#generate(job, attemptId, taskId, photo, signal);
      } else {
        await sleep(this.settings.mockDelaySeconds, signal);
        data = await images.mockResult(photo);
      }
      const [image, mediaType] = await images.checkResult(data);
      // A real portrait is saved for good before it counts as made. The image is only
      // handed to the job afterwards, so a failed save never leaves a result to collect.
      // A sample (no AI) is never archived: it is not a visitor's portrait.
      if (this.archive && !job.placeholder) {
        job.portraitId = await this.archive.save({
          image,
          mediaType,
          templateId: job.templateId,
          experience: job.experience,
          people: job.people,
          sessionId: job.sessionId,
          requestId: job.requestId,
          attemptId,
          provider: this.settings.aiProvider,
          placeholder: job.placeholder,
        });
      }
      [job.image, job.mediaType] = [image, mediaType];
      job.status = 'succeeded';
      await this.ledger.update(attemptId, 'succeeded');
    } catch (error) {
      if (signal.aborted && signal.reason instanceof Cancelled) return; // the visitor left
      if (signal.aborted && signal.reason instanceof TimedOut) {
        // A submitted task keeps its ID, so trying again collects it for free.
        // Without an ID the submit may or may not have been charged.
        let status = 'failed';
        if (this.paid) status = (await this.ledger.taskId(attemptId)) ? 'submitted' : 'uncertain';
        await this.#fail(job, attemptId, 'timeout', status, 'timeout');
      } else if (error instanceof ArchiveFailed) {
        // Made but not saved. The paid task keeps its ID, so trying again collects the
        // same portrait for free and saves it, instead of buying another.
        await this.#fail(job, attemptId, 'failed', this.paid ? 'submitted' : 'failed', `archive_${error.message}`.slice(0, 80));
      } else if (error instanceof wavespeed.NotSent) {
        await this.#fail(job, attemptId, 'failed', 'failed', error.code, false);
      } else if (error instanceof wavespeed.Uncertain) {
        await this.#fail(job, attemptId, 'failed', 'uncertain', error.code);
      } else if (error instanceof wavespeed.Rejected) {
        // A request WaveSpeed refused outright (4xx) is not charged
        const refused = error.code.startsWith('http_4');
        await this.#fail(job, attemptId, 'failed', 'failed', error.code, refused ? false : null);
      } else if (error instanceof wavespeed.ProviderError) {
        await this.#fail(job, attemptId, 'failed', 'submitted', error.code);
      } else if (error instanceof images.WrongOutput) {
        // Already paid for, and buying it again would give the same: block it
        await this.#fail(job, attemptId, 'failed', this.paid ? 'uncertain' : 'failed', error.message);
      } else {
        // only the type is logged: texts may hold URLs
        await this.#fail(job, attemptId, 'failed', this.paid ? 'uncertain' : 'failed', error?.constructor?.name ?? 'Error');
      }
    } finally {
      clearTimeout(timer);
      log.info(`job=${job.id.slice(0, 8)} template=${job.templateId} status=${job.status}`);
    }
  }

  async #generate(job, attemptId, taskId, photo, signal) {
    if (taskId === null) {
      taskId = await this.client.submit(buildPrompt(this.prompts, job.templateId, job.experience, job.people), photo, signal);
      await this.ledger.update(attemptId, 'submitted', { taskId });
    }
    let failures = 0;
    for (;;) {
      await sleep(this.settings.pollIntervalSeconds, signal);
      try {
        const url = await this.client.poll(taskId, signal);
        if (url) return await this.client.download(url, signal);
        failures = 0;
      } catch (error) {
        if (signal.aborted || error instanceof wavespeed.Rejected || !(error instanceof wavespeed.ProviderError)) throw error;
        failures += 1;
        if (failures >= 5) throw error;
      }
    }
  }

  async #fail(job, attemptId, error, ledgerStatus, reason, billable = null) {
    job.status = 'failed';
    job.error = error;
    try {
      await this.ledger.update(attemptId, ledgerStatus, { error: reason, billable });
    } catch {
      // the log being down must not hide the failure from the visitor
    }
    log.warning(`job=${job.id.slice(0, 8)} failed reason=${reason}`);
  }

  get(jobId) {
    this.prune();
    return this.jobs.get(jobId);
  }

  /** Forgets the visitor's image. A running paid task is left to finish. */
  discard(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) return;
    if (job.status === 'processing' && !this.paid) job.abort.abort(new Cancelled());
    if (job.status !== 'processing' || !this.paid) this.#drop(jobId);
  }

  prune() {
    const limit = performance.now() / 1000 - this.settings.resultTtlSeconds;
    for (const job of [...this.jobs.values()]) {
      if (job.created < limit && job.status !== 'processing') this.#drop(job.id);
    }
  }

  #drop(jobId) {
    this.jobs.delete(jobId);
    for (const [requestId, id] of [...this.requests]) if (id === jobId) this.requests.delete(requestId);
  }

  async close() {
    const tasks = [...this.jobs.values()].map((job) => {
      job.abort.abort(new Cancelled());
      return job.task;
    });
    await Promise.allSettled(tasks);
    await this.client?.close();
  }
}

export { LimitReached };
