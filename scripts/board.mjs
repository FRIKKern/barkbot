// Snapshot the Barkpark board into parity/board.json, so the pictures and CI
// need no Barkpark token. Reads the BarkBot goal's children through `bp`.
// Slice tasks are matched by title: "BarkBot S<n> ...".
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { path } from './lib/data.mjs';

const { goal } = JSON.parse(readFileSync(path('.barkpark.json'), 'utf8'));
const fail = (msg) => {
  console.error(`board: ${msg}`);
  process.exit(1);
};
let raw;
try {
  // Pipe stderr so a refused call is reported as one line, not bp's whole output.
  // A 30 s cap so a hung network or a bp waiting on a login ends with one line, not a silent hang.
  raw = execFileSync('bp', ['task', 'get', goal, '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
    killSignal: 'SIGTERM',
  });
} catch (e) {
  if (e.code === 'ENOENT') fail('bp not found (install it)');
  if (e.code === 'ETIMEDOUT' || e.signal === 'SIGTERM') fail(`bp task get ${goal} did not answer within 30 s`);
  const first = String(e.stderr || '').split('\n').map((l) => l.trim()).find(Boolean) || e.message;
  fail(`bp task get ${goal} failed: ${first}`);
}
let children;
try {
  children = JSON.parse(raw).children || [];
} catch {
  fail('bp did not return JSON');
}

const slices = {};
for (const c of children) {
  const m = /^BarkBot (S\d+)\b/.exec(c.title || '');
  if (!m) continue;
  slices[m[1]] = { task: c.doc_id, status: c.lifecycle_status, criteria: c.criteria_progress ?? null };
}
if (!Object.keys(slices).length) {
  console.error(`board: no "BarkBot S<n>" tasks under ${goal}; refusing to write an empty board`);
  process.exit(1);
}
const sorted = Object.fromEntries(Object.entries(slices).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
writeFileSync(path('parity', 'board.json'), JSON.stringify({ goal, slices: sorted }, null, 2) + '\n');
console.log(`board: ${Object.keys(sorted).length} slices from ${goal}`);
