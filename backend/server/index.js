// Starts the booth API:  node backend/server/index.js   (npm run api)
import { pathToFileURL } from 'node:url';

import { createApp } from './app.js';
import { loadSettings } from './config.js';
import { prepareFaceCheck } from './faces.js';

// Local runs stay on this computer. A host such as Render must be reachable from outside,
// so it sets HOST (render.yaml does) or is recognised by the RENDER variable it provides.
export const defaultHost = () => process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1');

export async function startApi({ port = Number(process.env.PORT ?? 8000), host = defaultHost(), settings = loadSettings() } = {}) {
  const app = createApp(settings);
  // Load the face detector now, so the first visitor does not wait for it
  if (settings.requireFace) await prepareFaceCheck();
  const server = app.listen(port, host);
  await new Promise((resolve, reject) => (server.once('listening', resolve), server.once('error', reject)));
  const shutdown = () => app.locals.close().finally(() => server.close(() => process.exit(0)));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return { app, server };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  startApi().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
