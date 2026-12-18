// Settings, read from the function's environment variables (Supabase "Edge Function secrets").
// `get(name)` returns a variable's value or undefined. The same names as the Node backend's
// backend/.env are used where they mean the same thing.
export const MIN_TOKEN_LENGTH = 32;

export class SettingsError extends Error {}

const truthy = (value) => ['1', 'true', 'yes', 'on'].includes(String(value ?? '').trim().toLowerCase());

function whole(name, value, fallback, min) {
  const raw = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(raw) || raw < min) throw new SettingsError(`${name} must be a whole number of at least ${min}`);
  return raw;
}

function positive(name, value, fallback) {
  const raw = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isFinite(raw) || raw <= 0) throw new SettingsError(`${name} must be above zero`);
  return raw;
}

function webAddress(name, value) {
  const text = String(value ?? '').trim().replace(/\/+$/, '');
  if (!text) return '';
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new SettingsError(`${name} must be a web address`);
  }
  if (url.protocol !== 'https:' || !url.hostname || url.search || url.hash) throw new SettingsError(`${name} must be an https address`);
  return text;
}

export function loadSettings(get) {
  const settings = {
    // Real AI portraits cost money: off unless asked for
    paidGenerationEnabled: truthy(get('PAID_GENERATION_ENABLED')),
    wavespeedApiKey: String(get('WAVESPEED_API_KEY') ?? ''),
    // The pairing code for tablets, at least 32 characters
    kioskToken: String(get('KIOSK_TOKEN') ?? ''),

    dailyGenerationLimit: whole('DAILY_GENERATION_LIMIT', get('DAILY_GENERATION_LIMIT'), 20, 0),
    perMinuteLimit: whole('PER_MINUTE_LIMIT', get('PER_MINUTE_LIMIT'), 4, 0),
    maxConcurrentGenerations: whole('MAX_CONCURRENT_GENERATIONS', get('MAX_CONCURRENT_GENERATIONS'), 2, 1),
    maxAttemptsPerPhoto: whole('MAX_ATTEMPTS_PER_PHOTO', get('MAX_ATTEMPTS_PER_PHOTO'), 2, 1),
    jobTimeoutSeconds: positive('JOB_TIMEOUT_SECONDS', get('JOB_TIMEOUT_SECONDS'), 150),
    resultTtlSeconds: positive('RESULT_TTL_SECONDS', get('RESULT_TTL_SECONDS'), 600),
    maxUploadBytes: whole('MAX_UPLOAD_BYTES', get('MAX_UPLOAD_BYTES'), 15 * 1024 * 1024, 1),

    // Supabase puts these into every function by itself
    supabaseUrl: webAddress('SUPABASE_URL', get('SUPABASE_URL')),
    supabaseKey: String(get('SUPABASE_SERVICE_ROLE_KEY') ?? get('SUPABASE_SERVICE_KEY') ?? ''),

    // The booth's public address (the Vercel site), used in QR download links
    publicBaseUrl: webAddress('PUBLIC_BASE_URL', get('PUBLIC_BASE_URL')),
    downloadTtlMinutes: positive('DOWNLOAD_TTL_MINUTES', get('DOWNLOAD_TTL_MINUTES'), 60),
  };
  Object.defineProperties(settings, {
    paidReady: { get: () => settings.paidGenerationEnabled && Boolean(settings.wavespeedApiKey) && settings.kioskToken.length >= MIN_TOKEN_LENGTH },
  });
  return settings;
}
