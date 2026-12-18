// A server with the download pages and nothing else.
//
// Run it where visitors' phones can reach it. It cannot start a generation and
// holds no key; it only reads the portraits the booth server saved.
//
//     node backend/server/shareServer.js        (npm run downloads)
import express from 'express';
import { pathToFileURL } from 'node:url';

import { loadSettings } from './config.js';
import { downloadRouter } from './download.js';
import { accessLog } from './logs.js';
import { Shares, fileStore } from './shares.js';

export function createShareApp(settings = loadSettings()) {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(accessLog());
  app.use(downloadRouter(fileStore(new Shares(settings.sharePath, settings.downloadTtlMinutes * 60))));
  app.use((req, res) => res.status(404).json({ detail: 'Not Found' }));
  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  createShareApp().listen(Number(process.env.PORT ?? 8001), '0.0.0.0');
}
