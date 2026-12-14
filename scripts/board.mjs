// Snapshot the Barkpark board into parity/board.json, so the pictures and CI
// need no Barkpark token. Reads the BarkBot goal's children through `bp`.
// Slice tasks are matched by title: "BarkBot S<n> ...". `read` is the day it was taken (UTC), so a
// snapshot nobody refreshed shows its age instead of passing for today's board.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { path } from './lib/data.mjs';

const fail = (msg) => {
  console.error(`board: ${msg}`);
  process.exit(1);
};
let goal;
try {
  goal = JSON.parse(readFileSync(path('.barkpark.json'), 'utf8'))?.goal;
} catch (e) {
  fail(`could not read .barkpark.json: ${e.code ?? 'invalid JSON'}`);
}
if (typeof goal !== 'string' || !goal.trim()) fail('.barkpark.json needs a goal');

let raw;
try {
  // Pipe stderr so a refused call is reported as one line, not bp's whole output.
  // A 30 s cap so a hung network or a bp waiting on a login ends with one line, not a silent hang.
  raw = execFileSync('bp', ['task', 'get', goal, '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
    killSignal: 'SIGKILL',
  });
} catch (e) {
  if (e.code === 'ENOENT') fail('bp not found (install it)');
  if (e.code === 'ETIMEDOUT') fail(`bp task get ${goal} did not answer within 30 s`);
  const first = String(e.stderr || '').split('\n').map((l) => l.trim()).find(Boolean) || e.message;
  fail(`bp task get ${goal} failed: ${first}`);
}
let children;
try {
  children = JSON.parse(raw)?.children;
} catch {
  fail('bp did not return JSON');
}
if (!Array.isArray(children)) fail('bp did not return a children array');

const slices = {};
for (const c of children) {
  const m = /^BarkBot (S\d+)\b/.exec(c?.title ?? '');
  if (!m) continue;
  const [, slice] = m;
  if (Object.hasOwn(slices, slice)) fail(`bp returned more than one task for ${slice}`);
  if (typeof c.doc_id !== 'string' || !c.doc_id.trim() || typeof c.lifecycle_status !== 'string' || !c.lifecycle_status.trim()) fail(`bp returned a task for ${slice} without an id or status`);
  slices[slice] = { task: c.doc_id, status: c.lifecycle_status, criteria: c.criteria_progress ?? null };
}
if (!Object.keys(slices).length) fail(`no "BarkBot S<n>" tasks under ${goal}; refusing to write an empty board`);
const sorted = Object.fromEntries(Object.entries(slices).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
try {
  const temp = mkdtempSync(path('parity', '.board-'));
  try {
    const snapshot = `${temp}/board.json`;
    writeFileSync(snapshot, JSON.stringify({ goal, read: new Date().toISOString().slice(0, 10), slices: sorted }, null, 2) + '\n');
    renameSync(snapshot, path('parity', 'board.json'));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
} catch (e) {
  fail(`could not write parity/board.json: ${e.message}`);
}
console.log(`board: ${Object.keys(sorted).length} slices from ${goal}`);
