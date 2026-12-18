// The booth API as one request handler: (Request) => Response, for Supabase Edge Functions.
//
// Same routes, rules and answers as the Node backend (backend/server/app.js), with two
// differences that come from running as a function:
//  - nothing is kept in memory between calls, so each status check also advances the job: it
//    asks WaveSpeed once and, when the picture is ready, saves it to the archive;
//  - Edge Functions cannot serve web pages, so the pairing page and the QR download page are
//    static pages of the app (public/pair.html, public/d.html) that use the JSON routes here.
//
// `client` stands in for WaveSpeed and `store` for Supabase (the tests give both a fake).
import * as images from './images.js';
import * as output from './output.js';
import { buildPrompt, isExperience, MAX_PEOPLE, peopleAllowed, TEMPLATE_IDS } from './prompts.js';
import { qrCode } from './qr.js';
import { ArchiveFailed, LimitReached, SupabaseStore, TOKEN, Unavailable } from './supabase.js';
import { hmacHex, randomId, sameText, sha256Hex } from './util.js';
import * as wavespeed from './wavespeed.js';
import { MIN_TOKEN_LENGTH } from './config.js';

const REQUEST_ID = /^[A-Za-z0-9-]{16,64}$/;
const PEOPLE_COUNTS = new Set(Array.from({ length: MAX_PEOPLE }, (_, i) => String(i + 1)));
const COOKIE = 'kiosk';
const COOKIE_SECONDS = 90 * 24 * 60 * 60;
const PAIR_ATTEMPTS_PER_MINUTE = 5;
const FILENAME = 'vibrant-gujarat-portrait.png';
const LANGUAGES = ['en', 'gu', 'hi'];
const NO_STORE = { 'Cache-Control': 'no-store' };
const DOWNLOAD_HEADERS = {
  ...NO_STORE,
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const json = (status, body, headers = {}) => Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
const log = (level, message) => console[level](`[booth] ${message}`);

function readCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at > 0) cookies[part.slice(0, at).trim()] = part.slice(at + 1).trim();
  }
  return cookies;
}

// null when the upload is larger than the limit
async function readBody(request, limit) {
  if (Number(request.headers.get('content-length')) > limit) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    body.set(chunk, at);
    at += chunk.length;
  }
  return body;
}

const describe = (job) => ({
  id: job.id,
  status: job.status === 'finishing' ? 'processing' : job.status,
  error: job.error ?? null,
  placeholder: false, // the function only ever makes real portraits
  template: job.template_id,
});

/** Builds the handler. `client` and `store` default to the real WaveSpeed and Supabase. */
export function createHandler(settings, { client = null, store = null } = {}) {
  const provider = client ?? (settings.paidReady ? new wavespeed.WaveSpeedClient(settings.wavespeedApiKey) : null);
  const data = store ?? (settings.supabaseUrl && settings.supabaseKey ? new SupabaseStore(settings.supabaseUrl, settings.supabaseKey) : null);
  const pairingTimes = [];

  const cookieValue = () => hmacHex(settings.kioskToken, 'vibrant-gujarat-kiosk-v1');
  const isPaired = async (request) => {
    // Without a long code there is nothing to pair with: refuse everyone
    if (settings.kioskToken.length < MIN_TOKEN_LENGTH) return false;
    const sent = readCookies(request.headers.get('cookie') ?? '')[COOKIE];
    return Boolean(sent) && sameText(sent, await cookieValue());
  };
  const requirePaired = async (request) => {
    if (!(await isPaired(request))) throw new HttpError(401, 'unavailable');
  };

  const pairAllowed = () => {
    const now = Date.now();
    while (pairingTimes.length && pairingTimes[0] < now - 60_000) pairingTimes.shift();
    if (pairingTimes.length >= PAIR_ATTEMPTS_PER_MINUTE) return false;
    pairingTimes.push(now);
    return true;
  };

  // ---- job progress ------------------------------------------------------------------

  async function failJob(job, error, ledgerStatus, reason, billable = null) {
    await data.patchJob(job.id, { status: 'failed', error });
    await data.updateAttempt(job.attempt_id, ledgerStatus, { error: reason, billable });
    log('warn', `job=${job.id.slice(0, 8)} failed reason=${reason}`);
    return { ...job, status: 'failed', error };
  }

  // What each kind of failure means for the usage log (the same rules as the Node backend)
  async function failFrom(job, caught) {
    if (caught instanceof ArchiveFailed) {
      // Made but not saved. The paid task keeps its ID, so trying again collects the same
      // portrait for free and saves it, instead of buying another.
      return failJob(job, 'failed', 'submitted', `archive_${caught.message}`.slice(0, 80));
    }
    if (caught instanceof wavespeed.NotSent) return failJob(job, 'failed', 'failed', caught.code, false);
    if (caught instanceof wavespeed.Uncertain) return failJob(job, 'failed', 'uncertain', caught.code);
    if (caught instanceof wavespeed.Rejected) {
      // A request WaveSpeed refused outright (4xx) is not charged
      return failJob(job, 'failed', 'failed', caught.code, caught.code.startsWith('http_4') ? false : null);
    }
    if (caught instanceof wavespeed.ProviderError) return failJob(job, 'failed', 'submitted', caught.code);
    if (caught instanceof images.WrongOutput) return failJob(job, 'failed', 'uncertain', caught.message);
    // only the type is logged: texts may hold URLs
    return failJob(job, 'failed', 'uncertain', caught?.constructor?.name ?? 'Error');
  }

  /** Asks WaveSpeed once; when the picture is ready, saves it for good. Returns the job as it now is. */
  async function advance(job) {
    if (job.status !== 'processing' && job.status !== 'finishing') return job;
    if (Date.now() - Date.parse(job.created_at) > settings.jobTimeoutSeconds * 1000) {
      // A submitted task keeps its ID, so trying again collects it for free. Without an ID the
      // submit may or may not have been charged.
      const submitted = job.task_id || (await data.attemptTaskId(job.attempt_id));
      return failJob(job, 'timeout', submitted ? 'submitted' : 'uncertain', 'timeout');
    }
    if (!job.task_id) return job;

    let url;
    try {
      url = await provider.poll(job.task_id);
    } catch (caught) {
      if (caught instanceof wavespeed.Rejected) return failFrom(job, caught);
      return job; // a poll that did not work is tried again at the next check
    }
    if (!url) return job;
    if (!(await data.claimJob(job.id))) return (await data.getJob(job.id)) ?? job;

    try {
      const [image, mediaType] = images.checkResult(await provider.download(url));
      // A real portrait is saved for good before it counts as made
      const portraitId = await data.save({
        image,
        mediaType,
        templateId: job.template_id,
        experience: job.experience,
        people: job.people,
        sessionId: job.session_id,
        requestId: job.request_id,
        attemptId: job.attempt_id,
      });
      await data.patchJob(job.id, { status: 'succeeded', portrait_id: portraitId });
      await data.updateAttempt(job.attempt_id, 'succeeded');
      log('info', `job=${job.id.slice(0, 8)} template=${job.template_id} status=succeeded`);
      return { ...job, status: 'succeeded', portrait_id: portraitId };
    } catch (caught) {
      return failFrom(job, caught);
    }
  }

  const findJob = async (id) => {
    const job = /^[A-Za-z0-9_-]{16,64}$/.test(id) ? await data.getJob(id) : null;
    if (!job) throw new HttpError(404, 'not_found');
    return job;
  };

  // ---- routes ------------------------------------------------------------------------

  async function health(request) {
    const archive = data ? await data.ready() : false;
    return json(200, {
      status: 'ok',
      provider: 'wavespeed',
      paid_generation: settings.paidReady && archive,
      paired: await isPaired(request),
      downloads: Boolean(settings.publicBaseUrl),
      archive,
      // The Node backend also looked for a face here. A function cannot run that detector, so
      // only the kiosk's own check before the photo is taken applies.
      server_face_check: false,
      output: { resolution: output.RESOLUTION, aspect_ratio: output.ASPECT_RATIO, format: output.FORMAT, count: output.COUNT },
    });
  }

  async function pair(request) {
    if (settings.kioskToken.length < MIN_TOKEN_LENGTH) throw new HttpError(503, 'no_pairing_code');
    if (!pairAllowed()) throw new HttpError(429, 'too_many_attempts');
    const body = await readBody(request, 4096);
    if (body === null) throw new HttpError(413, 'bad_code');
    const text = new TextDecoder().decode(body);
    let entered = '';
    if ((request.headers.get('content-type') ?? '').includes('application/json')) {
      try {
        entered = String(JSON.parse(text).code ?? '');
      } catch {
        entered = '';
      }
    } else {
      entered = new URLSearchParams(text).get('code') ?? '';
    }
    if (!sameText(entered.trim(), settings.kioskToken)) {
      log('warn', 'pairing refused');
      throw new HttpError(401, 'wrong_code');
    }
    log('info', 'a device was paired');
    return json(
      200,
      { paired: true },
      { 'Set-Cookie': `${COOKIE}=${await cookieValue()}; Max-Age=${COOKIE_SECONDS}; Path=/api; Secure; HttpOnly; SameSite=Strict` },
    );
  }

  async function createGeneration(request) {
    await requirePaired(request);
    const header = (name) => request.headers.get(name) ?? '';
    const templateId = header('x-template-id');
    const experience = header('x-experience');
    const peopleCount = header('x-people-count');
    const requestId = header('x-request-id');
    const sessionId = header('x-session-id');
    // Custom headers force a CORS preflight, which this API never approves,
    // so another website open in a browser cannot start a paid generation.
    if (!TEMPLATE_IDS.has(templateId)) throw new HttpError(422, 'unknown_template');
    if (!isExperience(experience)) throw new HttpError(422, 'bad_experience');
    if (peopleCount && !PEOPLE_COUNTS.has(peopleCount)) throw new HttpError(422, 'bad_people_count');
    // Single is one person, duo is two and a family is told its size: no other mix
    const people = peopleAllowed(experience, PEOPLE_COUNTS.has(peopleCount) ? Number(peopleCount) : null);
    if (people === null) throw new HttpError(422, 'bad_people_count');
    if (!REQUEST_ID.test(requestId)) throw new HttpError(422, 'bad_request_id');
    // Paid portraits are counted per visit, so the visit must be named
    if (!REQUEST_ID.test(sessionId)) throw new HttpError(422, 'bad_session_id');
    if (!['image/png', 'image/jpeg'].includes(header('content-type').split(';')[0].trim())) throw new HttpError(415, 'unsupported_type');
    if (!settings.paidReady || !provider || !data) throw new HttpError(503, 'unavailable');

    const raw = await readBody(request, settings.maxUploadBytes);
    if (raw === null) throw new HttpError(413, 'too_large');
    let photo;
    try {
      photo = images.preparePhoto(raw);
    } catch (error) {
      if (error instanceof images.InvalidImage) throw new HttpError(422, 'invalid_image');
      throw error;
    }

    try {
      const fingerprint = await sha256Hex(`${templateId}/${experience}/${people}`, new Uint8Array([0]), photo.bytes);

      // A repeated request returns the job it already has, so it costs nothing
      const known = await data.jobByRequest(requestId);
      if (known && known.fingerprint !== fingerprint) throw new HttpError(409, 'request_conflict');
      if (known && known.status !== 'failed') return json(202, describe(known));
      const same = await data.liveJobByFingerprint(fingerprint);
      if (same) return json(202, describe(same));
      // One paid portrait per visit: a second photo or template in the same visit gets the
      // portrait already made or being made
      const earlier = await data.liveJobBySession(sessionId);
      if (earlier) return json(202, describe(earlier));

      // No paid portrait without a working permanent archive: asked before anything is
      // reserved or submitted, so a refusal costs nothing
      if (!(await data.ready())) throw new ArchiveFailed('archive_unavailable');

      // A paid task from before an interruption is collected again rather than bought again
      const resumable = await data.resumableTask(fingerprint);
      const attemptId = resumable ? resumable.id : await data.reserve({ requestId, fingerprint, templateId, sessionId, settings });
      let taskId = resumable ? resumable.task_id : null;

      let job = {
        id: randomId(),
        request_id: requestId,
        session_id: sessionId,
        fingerprint,
        template_id: templateId,
        experience,
        people,
        attempt_id: attemptId,
        task_id: taskId,
        status: 'processing',
        error: null,
        created_at: new Date().toISOString(),
      };
      await data.insertJob(job);

      if (taskId === null) {
        try {
          taskId = await provider.submit(buildPrompt(templateId, experience, people), photo.bytes, photo.mediaType);
        } catch (caught) {
          return json(202, describe(await failFrom(job, caught)));
        }
        await data.updateAttempt(attemptId, 'submitted', { taskId });
        await data.patchJob(job.id, { task_id: taskId });
        job = { ...job, task_id: taskId };
      }
      return json(202, describe(job));
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (error instanceof LimitReached) {
        log('warn', `limit reached: ${error.limit}`);
        throw new HttpError(429, error.limit === 'visit' ? 'used' : 'limit');
      }
      if (error instanceof Unavailable || error instanceof ArchiveFailed) {
        log('warn', `unavailable: ${error.message}`);
        throw new HttpError(503, 'unavailable');
      }
      throw error;
    }
  }

  const ageOk = (job) => Date.now() - Date.parse(job.created_at) <= settings.resultTtlSeconds * 1000;

  async function route(request, path) {
    const method = request.method;
    let match;

    if (method === 'GET' && path === '/api/health') return health(request);
    if (method === 'POST' && path === '/api/pair') return pair(request);
    // The pairing page is a static page of the app: Edge Functions cannot serve web pages
    if (method === 'GET' && path === '/api/pair') return new Response(null, { status: 302, headers: { Location: '/pair.html', ...NO_STORE } });
    if (method === 'POST' && path === '/api/generations') return createGeneration(request);

    if ((match = path.match(/^\/api\/generations\/([^/]+)(\/image|\/link)?$/))) {
      const [, id, tail] = match;
      await requirePaired(request);
      if (!data) throw new HttpError(503, 'unavailable');
      if (!tail && method === 'GET') {
        const job = await advance(await findJob(id));
        return json(200, describe(job));
      }
      if (!tail && method === 'DELETE') {
        const job = /^[A-Za-z0-9_-]{16,64}$/.test(id) ? await data.getJob(id) : null;
        // A running paid task is left to finish; anything else is forgotten
        if (job && job.status !== 'processing' && job.status !== 'finishing') await data.deleteJob(id);
        return new Response(null, { status: 204, headers: NO_STORE });
      }
      if (tail === '/image' && method === 'GET') {
        const job = await findJob(id);
        if (job.status !== 'succeeded' || !job.portrait_id) throw new HttpError(409, 'not_ready');
        if (!ageOk(job)) throw new HttpError(404, 'not_found');
        const picture = await data.portraitImage(job.portrait_id);
        if (!picture) throw new HttpError(404, 'not_found');
        return new Response(picture.bytes, { status: 200, headers: { ...NO_STORE, 'Content-Type': picture.mediaType } });
      }
      if (tail === '/link' && method === 'POST') {
        const job = await findJob(id);
        if (!settings.publicBaseUrl) throw new HttpError(503, 'not_configured');
        if (job.status !== 'succeeded' || !job.portrait_id) throw new HttpError(409, 'not_ready');
        const [token, expires] = await data.createLink(job.portrait_id, settings.downloadTtlMinutes * 60, settings.kioskToken);
        const lang = LANGUAGES.includes(new URL(request.url).searchParams.get('lang')) ? new URL(request.url).searchParams.get('lang') : 'en';
        const url = `${settings.publicBaseUrl}/d/${token}?lang=${lang}`;
        return json(200, { url, qr: qrCode(url), expires_in: Math.trunc(expires - Date.now() / 1000) });
      }
    }

    // What the QR download page (public/d.html) reads. The unguessable token is the permission.
    if (method === 'GET' && (match = path.match(/^\/api\/download\/([^/]+)$/))) {
      const expires = TOKEN.test(match[1]) && data ? await data.linkExpiry(match[1]).catch(() => 'down') : null;
      if (expires === 'down') return json(503, { detail: { code: 'unavailable' } }, DOWNLOAD_HEADERS);
      if (!expires) return json(410, { detail: { code: 'expired' } }, DOWNLOAD_HEADERS);
      return json(200, { expires_in: Math.max(0, Math.trunc(expires - Date.now() / 1000)) }, DOWNLOAD_HEADERS);
    }
    if (method === 'GET' && (match = path.match(/^\/d\/([^/]+)\/photo\.png$/))) {
      let picture;
      try {
        picture = TOKEN.test(match[1]) && data ? await data.linkImage(match[1]) : null;
      } catch {
        return json(503, { detail: { code: 'unavailable' } }, DOWNLOAD_HEADERS);
      }
      if (!picture) return json(410, { detail: { code: 'expired' } }, DOWNLOAD_HEADERS);
      const disposition = new URL(request.url).searchParams.get('download') === '1' ? 'attachment' : 'inline';
      return new Response(picture, {
        status: 200,
        headers: { ...DOWNLOAD_HEADERS, 'Content-Type': 'image/png', 'Content-Disposition': `${disposition}; filename="${FILENAME}"` },
      });
    }
    return json(404, { detail: 'Not Found' });
  }

  return async function handler(request) {
    // The function's own name and the platform's prefix are not part of the route
    const path = new URL(request.url).pathname.replace(/^\/(?:functions\/v1\/)?booth(?=\/|$)/, '') || '/';
    try {
      return await route(request, path);
    } catch (error) {
      if (error instanceof HttpError) return json(error.status, { detail: { code: error.code } });
      // only the type is logged: texts may hold URLs or details of a photograph
      log('error', `unexpected ${error?.constructor?.name ?? 'Error'} on ${request.method}`);
      return json(500, { detail: { code: 'server_error' } });
    }
  };
}
