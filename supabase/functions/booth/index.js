// Supabase Edge Function entry point: `booth`. Deploy with verify_jwt off (pairing is the
// protection). Everything happens in app.js.
import { createHandler } from './app.js';
import { loadSettings } from './config.js';

let handler;
try {
  handler = createHandler(loadSettings((name) => Deno.env.get(name)));
} catch (error) {
  // A wrong setting is reported, never silently replaced by a default
  console.error(`[booth] settings problem: ${error?.message ?? 'unknown'}`);
  handler = () => Response.json({ detail: { code: 'misconfigured' } }, { status: 500 });
}

Deno.serve(handler);
