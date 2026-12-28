import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { path } from './data.mjs';

// One empty home per app. The caller keeps its own environment for the browser guard.
export function startTestApp(port, {
  cwd = path('app'), env = process.env, args = [], detached = false, stdio = ['ignore', 'pipe', 'pipe'],
  barkpark = { BARKPARK_URL: '', BARKPARK_TOKEN: '' },
} = {}) {
  const home = mkdtempSync(join(tmpdir(), 'barkbot-app-'));
  const clean = () => {
    process.off('exit', clean);
    rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  process.once('exit', clean);
  try {
    const vite = path('app', 'node_modules/vite/bin/vite.js');
    const app = spawn(process.execPath, [vite, 'dev', ...args, '--port', String(port), '--strictPort'], {
      cwd, detached, stdio, env: { ...env, ...barkpark, HOME: home, USERPROFILE: home },
    });
    return app.once('close', clean);
  } catch (error) {
    clean();
    throw error;
  }
}
