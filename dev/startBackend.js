// The app cannot make a portrait without the booth backend. `npm run dev` starts
// it when none is answering, with the settings in backend/.env, together with the
// download pages that QR codes open (backend/run_local.py, port 8001 on the local
// network). Set BOOTH_BACKEND=off to start it yourself.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const PORT = 8000;

async function answering() {
  try {
    await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(1000) });
    return true;
  } catch {
    return false;
  }
}

export function startBackend() {
  return {
    name: 'start-booth-backend',
    apply: (config, { command, isPreview }) => command === 'serve' && !isPreview,
    async configureServer(server) {
      const { root, env, logger } = server.config;
      // Not for tests or the demo. Vite restarts must not start a second one.
      if (process.env.VITEST || process.env.BOOTH_BACKEND === 'off') return;
      if (env.VITE_AI_MODE === 'mock' || globalThis.boothBackend || (await answering())) return;

      const python = join(
        root,
        'backend/.venv',
        process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
      );
      if (!existsSync(python)) {
        logger.warn('Booth backend not started: set it up first (docs/ai-generation-backend.md)');
        return;
      }

      logger.info(`Starting the booth backend on port ${PORT}`);
      const child = spawn(python, ['backend/run_local.py'], { cwd: root, stdio: 'inherit' });
      globalThis.boothBackend = child;
      process.once('exit', () => child.kill());
      child.on('exit', (code) => {
        globalThis.boothBackend = null;
        if (code) logger.error(`The booth backend stopped (code ${code}). Portraits will not work.`);
      });
    },
  };
}
