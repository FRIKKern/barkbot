import { readFileSync, statSync } from 'node:fs';

function serverURL(value, allowLoopback) {
  if (typeof value !== 'string' || /[\s\\]/.test(value) || !/^https?:\/\/[^/?#]/i.test(value)) return false;
  const url = URL.parse(value);
  if (!url?.hostname) return false;
  return url.protocol === 'https:' ||
    (allowLoopback === true && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
}

function stateProblem(file) {
  const info = statSync(file);
  if (!info.isFile()) return 'the state must be a regular file';
  if (info.mode & 0o077) return 'state file permissions must be 0600 or stricter';
  const state = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof state?.credential !== 'string' || !state.credential.trim()) return 'no host credential in the state';
  if (state.allow_insecure_loopback != null && typeof state.allow_insecure_loopback !== 'boolean') {
    return 'invalid loopback setting in the state';
  }
  if (!serverURL(state.server_url, state.allow_insecure_loopback)) return 'invalid server URL in the state';
}

const [kind, file] = process.argv.slice(2);
let problem;
try {
  if (kind === 'state') problem = stateProblem(file);
  else if (!serverURL(process.env.BARKPARK_URL, false)) problem = 'BARKPARK_URL must be a valid HTTPS URL';
} catch {
  problem = 'the state file is unreadable or contains invalid JSON';
}
if (problem) {
  // The parser's error can include the contents of the enrollment file.
  console.error(`host: ${problem}`);
  process.exitCode = 1;
}
