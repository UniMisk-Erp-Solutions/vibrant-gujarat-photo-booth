// Settings, read from environment variables and backend/.env (same names as before).
// A real environment variable wins over the file.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

import { MIN_TOKEN_LENGTH } from './auth.js';

export const SERVER_DIR = dirname(fileURLToPath(import.meta.url));
export const BACKEND_DIR = resolve(SERVER_DIR, '..');
export const PROJECT_DIR = resolve(BACKEND_DIR, '..');
export const VARIATIONS_DIR = join(PROJECT_DIR, 'wildlife-template-variations');
export const ENV_FILE = join(BACKEND_DIR, '.env');

// A value that must never reach a log or a response by accident
export class Secret {
  #value;
  constructor(value = '') {
    this.#value = String(value ?? '');
  }
  reveal() {
    return this.#value;
  }
  get length() {
    return this.#value.length;
  }
  toString() {
    return '**********';
  }
  toJSON() {
    return '**********';
  }
  [Symbol.for('nodejs.util.inspect.custom')]() {
    return 'Secret(**********)';
  }
}

export class SettingsError extends Error {}

const truthy = (value) => ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());

function integer(name, value, min) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min) throw new SettingsError(`${name} must be a whole number of at least ${min}`);
  return number;
}

function number(name, value, { min = -Infinity, max = Infinity, exclusiveMin = false } = {}) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed > max || (exclusiveMin ? parsed <= min : parsed < min)) {
    throw new SettingsError(`${name} is out of range`);
  }
  return parsed;
}

function webAddress(name, value, { httpsOnly = false } = {}) {
  const text = String(value ?? '').trim().replace(/\/+$/, '');
  if (!text) return '';
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new SettingsError(`${name} must be a web address`);
  }
  const allowed = httpsOnly ? ['https:'] : ['http:', 'https:'];
  if (!allowed.includes(url.protocol) || !url.hostname || url.search || url.hash) {
    throw new SettingsError(`${name} must be ${httpsOnly ? 'an https' : 'an http or https'} address`);
  }
  return text;
}

/**
 * Settings from the environment and backend/.env, with `overrides` (camelCase) on top.
 * Pass `envFile: null` (as the tests do) to read no file at all.
 */
export function loadSettings(overrides = {}, { envFile = ENV_FILE } = {}) {
  const fileValues = envFile && existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
  const source = { ...fileValues, ...process.env };
  const pick = (envName, camel, fallback) => {
    if (camel in overrides) return overrides[camel];
    const raw = source[envName];
    return raw === undefined || raw === '' ? fallback : raw;
  };

  const aiProvider = pick('AI_PROVIDER', 'aiProvider', 'wavespeed');
  if (!['mock', 'wavespeed'].includes(aiProvider)) throw new SettingsError('AI_PROVIDER must be mock or wavespeed');

  const settings = {
    // "wavespeed" makes real portraits and also needs the switch below. "mock" is
    // for tests and development only, and must be asked for.
    aiProvider,
    paidGenerationEnabled: truthy(pick('PAID_GENERATION_ENABLED', 'paidGenerationEnabled', false)),
    wavespeedApiKey: new Secret(pick('WAVESPEED_API_KEY', 'wavespeedApiKey', '')),
    // Pairing code for tablets. Paid generation stays off without a long one.
    kioskToken: new Secret(pick('KIOSK_TOKEN', 'kioskToken', '')),

    // Spending limits. They apply to paid requests only.
    dailyGenerationLimit: integer('DAILY_GENERATION_LIMIT', pick('DAILY_GENERATION_LIMIT', 'dailyGenerationLimit', 20), 0),
    perMinuteLimit: integer('PER_MINUTE_LIMIT', pick('PER_MINUTE_LIMIT', 'perMinuteLimit', 4), 0),
    maxConcurrentGenerations: integer('MAX_CONCURRENT_GENERATIONS', pick('MAX_CONCURRENT_GENERATIONS', 'maxConcurrentGenerations', 2), 1),
    maxAttemptsPerPhoto: integer('MAX_ATTEMPTS_PER_PHOTO', pick('MAX_ATTEMPTS_PER_PHOTO', 'maxAttemptsPerPhoto', 2), 1),

    // Where the 60 prompt files are (see variations.js)
    promptVariationsPath: String(pick('PROMPT_VARIATIONS_PATH', 'promptVariationsPath', VARIATIONS_DIR)),

    // Turns away a photograph with no face in it, before anything is paid for.
    requireFace: truthy(pick('REQUIRE_FACE', 'requireFace', true)),

    jobTimeoutSeconds: number('JOB_TIMEOUT_SECONDS', pick('JOB_TIMEOUT_SECONDS', 'jobTimeoutSeconds', 150), { min: 0, exclusiveMin: true }),
    pollIntervalSeconds: number('POLL_INTERVAL_SECONDS', pick('POLL_INTERVAL_SECONDS', 'pollIntervalSeconds', 2), { min: 0 }),
    resultTtlSeconds: number('RESULT_TTL_SECONDS', pick('RESULT_TTL_SECONDS', 'resultTtlSeconds', 600), { min: 0 }),
    mockDelaySeconds: number('MOCK_DELAY_SECONDS', pick('MOCK_DELAY_SECONDS', 'mockDelaySeconds', 8), { min: 0 }),

    maxUploadBytes: integer('MAX_UPLOAD_BYTES', pick('MAX_UPLOAD_BYTES', 'maxUploadBytes', 15 * 1024 * 1024), 1),
    // Host names the API answers to; blocks DNS-rebinding from other web pages
    allowedHosts: String(pick('ALLOWED_HOSTS', 'allowedHosts', 'localhost,127.0.0.1')),
    databasePath: String(pick('DATABASE_PATH', 'databasePath', join(BACKEND_DIR, 'data', 'usage.db'))),

    // Supabase (hosted PostgreSQL) for the usage log. When both are set it is used
    // instead of the SQLite file above. The key is a secret: backend/.env only.
    supabaseUrl: webAddress('SUPABASE_URL', pick('SUPABASE_URL', 'supabaseUrl', ''), { httpsOnly: true }),
    supabaseServiceKey: new Secret(pick('SUPABASE_SERVICE_KEY', 'supabaseServiceKey', '')),

    // QR download. The address visitors' phones use to reach the download pages,
    // such as https://booth.example.com. Empty means QR download is not set up.
    publicBaseUrl: webAddress('PUBLIC_BASE_URL', pick('PUBLIC_BASE_URL', 'publicBaseUrl', '')),
    downloadTtlMinutes: number('DOWNLOAD_TTL_MINUTES', pick('DOWNLOAD_TTL_MINUTES', 'downloadTtlMinutes', 60), { min: 0, max: 7 * 24 * 60, exclusiveMin: true }),
    sharePath: String(pick('SHARE_PATH', 'sharePath', join(BACKEND_DIR, 'data', 'shares'))),
  };

  Object.defineProperties(settings, {
    // Always for the paid provider, and whenever a pairing code is set
    authRequired: { get: () => settings.aiProvider === 'wavespeed' || Boolean(settings.kioskToken.reveal()) },
    paidReady: {
      get: () =>
        settings.aiProvider === 'wavespeed' &&
        settings.paidGenerationEnabled &&
        Boolean(settings.wavespeedApiKey.reveal()) &&
        settings.kioskToken.length >= MIN_TOKEN_LENGTH,
    },
    useSupabase: { get: () => Boolean(settings.supabaseUrl) && Boolean(settings.supabaseServiceKey.reveal()) },
  });
  return settings;
}
