// HTTP API used by the kiosk.
//
// The photo is sent as the raw request body, so it stays in memory: a multipart
// upload would be spooled to a temporary file.
import express from 'express';
import QRCode from 'qrcode';

import { ArchiveFailed, PortraitArchive } from './archive.js';
import * as auth from './auth.js';
import { loadSettings, SettingsError } from './config.js';
import { downloadRouter, joinStores, TEXT } from './download.js';
import { hasFace } from './faces.js';
import * as images from './images.js';
import { JobManager, RequestConflict } from './jobs.js';
import { Ledger, LedgerUnavailable, LimitReached } from './ledger.js';
import { SupabaseLedger } from './ledgerSupabase.js';
import { accessLog, logger } from './logs.js';
import * as output from './output.js';
import { MAX_PEOPLE } from './prompts.js';
import { Shares, fileStore } from './shares.js';
import * as variations from './variations.js';
import { WaveSpeedClient } from './wavespeed.js';

const REQUEST_ID = /^[A-Za-z0-9-]{16,64}$/;
const NO_STORE = { 'Cache-Control': 'no-store' };
const PEOPLE_COUNTS = new Set(Array.from({ length: MAX_PEOPLE }, (_, i) => String(i + 1)));
const log = logger('photobooth');

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// Starlette's trusted-host rule: the name without its port, an exact match or *.domain
function hostAllowed(header, allowed) {
  const host = (header ?? '').replace(/:\d+$/, '').toLowerCase();
  return allowed.some((entry) => entry === '*' || entry === host || (entry.startsWith('*.') && host.endsWith(entry.slice(1))));
}

class Semaphore {
  #free;
  #waiting = [];
  constructor(count) {
    this.#free = count;
  }
  async acquire() {
    if (this.#free > 0) return void this.#free--;
    await new Promise((resolve) => this.#waiting.push(resolve));
  }
  release() {
    const next = this.#waiting.shift();
    if (next) next();
    else this.#free++;
  }
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Reads and throws away what is left of an upload, up to `limit` bytes. A proxy that
// is still sending then gets the real answer (not a reset connection, which it shows
// as "bad gateway"). False if there was more than the limit.
async function drain(req, limit) {
  if (req.readableEnded) return true;
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) return false;
    }
  } catch {
    return false;
  }
  return true;
}

async function qrCode(url) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const scale = 8;
  const border = 4;
  const size = modules.size + border * 2;
  let path = '';
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) path += `M${(x + border) * scale} ${(y + border) * scale}h${scale}v${scale}h-${scale}z`;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size * scale}" height="${size * scale}" viewBox="0 0 ${size * scale} ${size * scale}">` +
    `<rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

/**
 * Builds the booth API. `client` stands in for WaveSpeed (the tests give it a fake);
 * `ledger` stands in for the usage log and `archive` for the permanent portrait archive
 * (the tests give both a fake Supabase). Call `app.locals.close()` to stop it.
 */
export function createApp(settings = loadSettings(), { client = null, ledger = null, archive = null } = {}) {
  // Stops the server at start-up, naming the files, if any of the 60 prompts is unusable
  const prompts = variations.load(settings.promptVariationsPath);
  const shares = new Shares(settings.sharePath, settings.downloadTtlMinutes * 60);

  const provider = client ?? (settings.paidReady ? new WaveSpeedClient(settings.wavespeedApiKey) : null);
  const usage =
    ledger ??
    (settings.useSupabase
      ? new SupabaseLedger(settings.supabaseUrl, settings.supabaseServiceKey.reveal())
      : new Ledger(settings.databasePath));
  // Every real portrait is kept for good in Supabase when it is set up. Without it (local
  // testing) portraits only exist as temporary download files.
  const portraits =
    archive ?? (settings.useSupabase ? new PortraitArchive(settings.supabaseUrl, settings.supabaseServiceKey.reveal()) : null);
  // Permanent archiving is mandatory for real portraits. With paid generation switched on and
  // no Supabase to keep them in, the backend does not start: nothing could be saved after
  // the money was spent.
  if (settings.aiProvider === 'wavespeed' && settings.paidGenerationEnabled && !portraits) {
    throw new SettingsError('Paid generation needs the portrait archive: set SUPABASE_URL and SUPABASE_SERVICE_KEY, or switch paid generation off');
  }
  const jobs = new JobManager(settings, usage, provider, prompts, portraits);
  // One place the download pages ask: the archive, then the temporary files (samples)
  const downloads = joinStores(portraits, fileStore(shares));

  const sweeper = setInterval(() => shares.prune(), 60_000);
  sweeper.unref();
  log.info(`provider=${settings.aiProvider} paid_generation=${settings.paidReady ? 'on' : 'off'} archive=${portraits ? 'on' : 'off'}`);

  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.locals.jobs = jobs;
  app.locals.close = async () => {
    clearInterval(sweeper);
    await jobs.close();
    usage.close?.();
  };

  const allowed = settings.allowedHosts.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (settings.publicBaseUrl) allowed.push(new URL(settings.publicBaseUrl).hostname.toLowerCase());
  // Render names the service's own address in this variable
  if (process.env.RENDER_EXTERNAL_HOSTNAME) allowed.push(process.env.RENDER_EXTERNAL_HOSTNAME.toLowerCase());

  app.use(accessLog());
  app.use((req, res, next) => {
    if (hostAllowed(req.get('host'), allowed)) return next();
    res.status(400).type('text/plain').send('Invalid host header');
  });
  app.use(downloadRouter(downloads));

  // Limits how many uploads are held in memory at once
  const uploads = new Semaphore(4);
  const token = settings.kioskToken.reveal();
  const pairing = new auth.Attempts();

  const isAllowed = (req) => {
    if (!settings.authRequired) return true;
    // Without a long code there is nothing to pair with: refuse everyone
    return token.length >= auth.MIN_TOKEN_LENGTH && auth.isPaired(auth.readCookies(req.get('cookie')).kiosk, token);
  };
  const paired = (req, res, next) => (isAllowed(req) ? next() : next(new HttpError(401, 'unavailable')));
  const pairPage = (res, message, status = 200) => res.status(status).set(NO_STORE).type('html').send(auth.pairPage(message));

  const describe = (job) => ({ id: job.id, status: job.status, error: job.error, placeholder: job.placeholder, template: job.templateId });
  const find = (req) => {
    const job = jobs.get(req.params.jobId);
    if (!job) throw new HttpError(404, 'not_found');
    return job;
  };

  // For the real AI the archive must also work right now, or the booth says "unavailable"
  // instead of letting a visitor pose for a portrait that could not be kept
  app.get('/api/health', async (req, res) => {
    const archiveWorks = portraits ? settings.aiProvider !== 'wavespeed' || (await portraits.ready()) : false;
    res.json({
      status: 'ok',
      provider: settings.aiProvider,
      paid_generation: settings.paidReady && archiveWorks,
      paired: isAllowed(req),
      downloads: Boolean(settings.publicBaseUrl),
      archive: archiveWorks,
      output: { resolution: output.RESOLUTION, aspect_ratio: output.ASPECT_RATIO, format: output.FORMAT, count: output.COUNT },
    });
  });

  app.get('/api/pair', (req, res) => {
    if (token.length < auth.MIN_TOKEN_LENGTH) return pairPage(res, 'No pairing code is set on the booth computer.', 503);
    if (auth.isPaired(auth.readCookies(req.get('cookie')).kiosk, token)) return pairPage(res, 'This tablet is already paired.');
    pairPage(res, 'Staff only: enter the pairing code.');
  });

  app.post('/api/pair', async (req, res) => {
    if (token.length < auth.MIN_TOKEN_LENGTH) return pairPage(res, 'No pairing code is set on the booth computer.', 503);
    if (!pairing.allow()) return pairPage(res, 'Too many attempts. Wait a minute.', 429);
    const body = await readBody(req, 4096);
    if (body === null) return pairPage(res, 'That is not a pairing code.', 413);
    const entered = (new URLSearchParams(body.toString('utf8')).get('code') ?? '').trim();
    if (!auth.codeMatches(entered, token)) {
      log.warning('pairing refused');
      return pairPage(res, 'That code is not right.', 401);
    }
    res.cookie(auth.COOKIE, auth.cookieValue(token), {
      maxAge: auth.COOKIE_SECONDS * 1000,
      path: '/api',
      secure: true,
      httpOnly: true,
      sameSite: 'strict',
    });
    pairPage(res, 'Paired. You can open the photo booth now.');
    log.info('a device was paired');
  });

  app.post('/api/generations', paired, async (req, res) => {
    const header = (name) => req.get(name) ?? '';
    const templateId = header('x-template-id');
    const experience = header('x-experience');
    const peopleCount = header('x-people-count');
    const requestId = header('x-request-id');
    const sessionId = header('x-session-id');
    // Custom headers force a CORS preflight, which this API never approves,
    // so another website open in a browser cannot start a paid generation.
    if (!variations.TEMPLATE_IDS.has(templateId)) throw new HttpError(422, 'unknown_template');
    if (!variations.isExperience(experience)) throw new HttpError(422, 'bad_experience');
    if (peopleCount && !PEOPLE_COUNTS.has(peopleCount)) throw new HttpError(422, 'bad_people_count');
    // Single is one person, duo is two and a family is told its size: no other mix
    const people = variations.peopleAllowed(experience, PEOPLE_COUNTS.has(peopleCount) ? Number(peopleCount) : null);
    if (people === null) throw new HttpError(422, 'bad_people_count');
    if (!REQUEST_ID.test(requestId)) throw new HttpError(422, 'bad_request_id');
    // Paid portraits are counted per visit, so the visit must be named
    if ((sessionId || settings.aiProvider === 'wavespeed') && !REQUEST_ID.test(sessionId)) throw new HttpError(422, 'bad_session_id');
    if (!['image/png', 'image/jpeg'].includes(header('content-type').split(';')[0].trim())) throw new HttpError(415, 'unsupported_type');
    if (settings.aiProvider === 'wavespeed' && !settings.paidReady) throw new HttpError(503, 'unavailable');

    let photo;
    await uploads.acquire();
    try {
      const raw = await readBody(req, settings.maxUploadBytes);
      if (raw === null) throw new HttpError(413, 'too_large');
      try {
        photo = await images.preparePhoto(raw);
      } catch (error) {
        if (error instanceof images.InvalidImage) throw new HttpError(422, 'invalid_image');
        throw error;
      }
      // An empty camera view would otherwise get a made-up stranger. This runs
      // before the usage limits and the provider, so it costs nothing.
      if (settings.requireFace && !(await hasFace(photo))) throw new HttpError(422, 'no_face');
    } finally {
      uploads.release();
    }

    let job;
    try {
      job = await jobs.create(requestId, templateId, photo, sessionId, people, experience);
    } catch (error) {
      if (error instanceof RequestConflict) throw new HttpError(409, 'request_conflict');
      if (error instanceof LedgerUnavailable) {
        log.warning(`usage log unavailable: ${error.message}`);
        throw new HttpError(503, 'unavailable');
      }
      if (error instanceof ArchiveFailed) {
        log.warning(`portrait archive unavailable: ${error.message}`);
        throw new HttpError(503, 'unavailable');
      }
      if (error instanceof LimitReached) {
        log.warning(`limit reached: ${error.limit}`);
        throw new HttpError(429, error.limit === 'visit' ? 'used' : 'limit');
      }
      throw error;
    }
    res.status(202).json(describe(job));
  });

  app.get('/api/generations/:jobId', paired, (req, res) => {
    res.set(NO_STORE).json(describe(find(req)));
  });

  app.get('/api/generations/:jobId/image', paired, (req, res) => {
    const job = find(req);
    if (job.image === null) throw new HttpError(409, 'not_ready');
    res.set(NO_STORE).type(job.mediaType).send(job.image);
  });

  // A temporary download address for the portrait, and its QR code
  app.post('/api/generations/:jobId/link', paired, async (req, res) => {
    res.set(NO_STORE);
    const job = find(req);
    if (!settings.publicBaseUrl) throw new HttpError(503, 'not_configured');
    if (job.image === null) throw new HttpError(409, 'not_ready');
    // Asking again gives the same link for as long as it still works
    try {
      if (job.shareToken === null || (await downloads.info(job.shareToken)) === null) {
        // An archived portrait gets a time-limited link to the permanent copy; a sample
        // only ever has a temporary file
        [job.shareToken, job.shareExpires] = job.portraitId
          ? await portraits.createLink(job.portraitId, settings.downloadTtlMinutes * 60)
          : shares.create(job.image, job.placeholder);
      }
    } catch (error) {
      if (!(error instanceof ArchiveFailed)) throw error;
      log.warning(`download link not made: ${error.message}`);
      throw new HttpError(503, 'unavailable');
    }
    const lang = typeof req.query.lang === 'string' && Object.hasOwn(TEXT, req.query.lang) ? req.query.lang : 'en';
    const url = `${settings.publicBaseUrl}/d/${job.shareToken}?lang=${lang}`;
    res.json({ url, qr: await qrCode(url), expires_in: Math.trunc(job.shareExpires - Date.now() / 1000) });
  });

  app.delete('/api/generations/:jobId', paired, (req, res) => {
    jobs.discard(req.params.jobId);
    res.status(204).end();
  });

  app.use((req, res) => res.status(404).json({ detail: 'Not Found' }));
  // eslint-disable-next-line no-unused-vars
  app.use(async (error, req, res, next) => {
    if (error instanceof HttpError) {
      // An upload that was refused part-way is not read to its end; any other refusal
      // that came before the upload was read lets it finish first
      if (error.status === 413 || !(await drain(req, settings.maxUploadBytes))) res.set('Connection', 'close');
      return res.status(error.status).json({ detail: { code: error.code } });
    }
    // only the type is logged: texts may hold URLs or photographs' details
    log.error(`unexpected ${error?.constructor?.name ?? 'Error'} on ${req.method}`);
    res.status(500).json({ detail: { code: 'server_error' } });
  });

  return app;
}
