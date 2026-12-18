// Says whether the booth is set up for real AI portraits. Costs nothing.
//
//     npm run check-ai
//
// It makes two read-only requests to WaveSpeed (balance and model list). It never
// starts a generation, sends no photograph and never prints the key.
import { loadSettings } from './config.js';
import { ASPECT_RATIO, FORMAT, RESOLUTION } from './output.js';
import { TEMPLATE_IDS } from './variations.js';
import { API, MODEL } from './wavespeed.js';

const settings = loadSettings();
const key = settings.wavespeedApiKey.reveal();
let ready = true;

function report(name, ok, detail) {
  ready = ready && ok;
  console.log(`${ok ? 'ok ' : 'NO '} ${name.padEnd(22)} ${detail}`);
}

report('AI provider', settings.aiProvider === 'wavespeed', settings.aiProvider);
report('Paid generation', settings.paidGenerationEnabled, settings.paidGenerationEnabled ? 'on' : 'off');
report('Pairing code', settings.kioskToken.length >= 32, settings.kioskToken.length ? 'set' : 'missing');
report('API key', Boolean(key), key ? 'set' : 'missing');
report('Templates with prompts', TEMPLATE_IDS.size === 20, String(TEMPLATE_IDS.size));
report('Fixed output', true, `${RESOLUTION}, ${ASPECT_RATIO}, ${FORMAT}, 1 image`);

if (key) {
  const headers = { Authorization: `Bearer ${key}` };
  try {
    const balance = await fetch(`${API}/balance`, { headers, signal: AbortSignal.timeout(30_000) });
    const accepted = balance.status === 200;
    report('Key accepted', accepted, accepted ? `balance $${(await balance.json()).data.balance}` : `HTTP ${balance.status}`);
    const models = (await (await fetch(`${API}/models`, { headers, signal: AbortSignal.timeout(60_000) })).json()).data ?? [];
    report('Model available', models.some((m) => m.model_id === MODEL), MODEL);
  } catch {
    report('WaveSpeed reachable', false, 'no usable answer');
  }
}

console.log(`\nLimits: ${settings.dailyGenerationLimit} paid portraits a day, ${settings.perMinuteLimit} a minute, one per visit.`);
console.log(ready ? 'READY: the next Continue on a paired tablet is a paid generation.' : 'NOT READY for real portraits.');
process.exit(ready ? 0 : 1);
