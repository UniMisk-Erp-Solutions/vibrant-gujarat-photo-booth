// Local testing in one window: the booth API, plus the download pages on this
// network so that a phone on the same Wi-Fi can open a QR link.
//
//     npm run booth
//
// Portraits are stored in backend/data/shares until their link expires. The
// download pages are plain http, so this is for testing, not for an event.
import dgram from 'node:dgram';
import net from 'node:net';

import { loadSettings } from './config.js';
import { startApi } from './index.js';
import { createShareApp } from './shareServer.js';

const API_PORT = 8000;
const DOWNLOAD_PORT = 8001;

// This computer's address on the local network. Nothing is sent.
function lanAddress() {
  return new Promise((resolve) => {
    const probe = dgram.createSocket('udp4');
    probe.once('error', () => (probe.close(), resolve('127.0.0.1')));
    probe.connect(9, '192.0.2.1', () => {
      const { address } = probe.address();
      probe.close();
      resolve(address);
    });
  });
}

const inUse = (port) =>
  new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(true));
    probe.once('listening', () => probe.close(() => resolve(false)));
    probe.listen(port, '127.0.0.1');
  });

if ((await inUse(API_PORT)) || (await inUse(DOWNLOAD_PORT))) {
  console.error(
    `Port ${API_PORT} or ${DOWNLOAD_PORT} is already in use. If \`npm run dev\` started the ` +
      'backend, stop it, run `npm run booth` first, then `npm run dev`.',
  );
  process.exit(1);
}
// An address set in backend/.env or the environment is kept
if (!loadSettings().publicBaseUrl) process.env.PUBLIC_BASE_URL = `http://${await lanAddress()}:${DOWNLOAD_PORT}`;
const settings = loadSettings();
console.log(`QR download links: ${settings.publicBaseUrl}`);
console.log(`Paid generation: ${settings.paidReady ? 'ON' : 'off'}`);

createShareApp(settings).listen(DOWNLOAD_PORT, '0.0.0.0');
await startApi({ port: API_PORT, host: '127.0.0.1', settings });
