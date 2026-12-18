// Supabase Edge Function entry point: `booth`. Deploy with verify_jwt off (there is no pairing:
// every device may use the booth; the spending limits and the paid switch protect the money). Everything happens in app.js.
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
