// Reads the repo's single sources of truth. Every generator and check goes
// through here, so a table means the same thing everywhere.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// Tests that run the launchers give each child a private cache for its artifacts.
const testCache = process.env.BARKBOT_TEST_CACHE_DIR;
export const path = (...p) =>
  testCache && p[0] === '.cache' ? join(resolve(testCache), ...p.slice(1)) : join(ROOT, ...p);
export const read = (...p) => readFileSync(path(...p), 'utf8');

export function readJSON(...p) {
  const source = read(...p);
  try { return JSON.parse(source); } catch {
    // JSON.parse diagnostics can include input that a capture was meant to redact.
    throw new Error(`${p.join('/')}: invalid JSON`);
  }
}

export function readState(file) {
  const state = readJSON('fixtures', 'states', file);
  const name = `fixtures/states/${file}`;
  if (state?.id !== file.slice(0, -5)) throw new Error(`${name}: state id must match its filename`);
  if (!Array.isArray(state.elements)) throw new Error(`${name}: expected an elements array`);
  for (const [i, element] of state.elements.entries()) {
    if (element?.i !== i) throw new Error(`${name}: element ${i} has an invalid index`);
    // The collector emits an ancestor before its descendants. A cycle would hang the readers.
    const { parent, box, style } = element;
    if (parent !== undefined && (!Number.isInteger(parent) || parent < 0 || parent >= i)) {
      throw new Error(`${name}: element ${i} has an invalid parent`);
    }
    if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) {
      throw new Error(`${name}: element ${i} has an invalid box`);
    }
    if (!style || typeof style !== 'object' || Array.isArray(style) || Object.values(style).some((v) => typeof v !== 'string')) {
      throw new Error(`${name}: element ${i} has an invalid style`);
    }
  }
  return state;
}

// One file per item in parity/items/ (decision 0007), ordered by slice, then id (F2 before F10).
// A file that does not parse names itself; an item with no slice or id sorts first instead of throwing,
// so check.mjs reaches its own line for it ('names unknown slice', 'holds undefined').
export function items() {
  const num = (id) => [String(id ?? '').replace(/\d+$/, ''), Number(String(id ?? '').match(/\d+$/)?.[0] ?? 0)];
  return readdirSync(path('parity', 'items'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ file: f, ...readJSON('parity', 'items', f) }))
    .sort((a, b) => String(a.slice ?? '').localeCompare(String(b.slice ?? '')) || num(a.id)[0].localeCompare(num(b.id)[0]) || num(a.id)[1] - num(b.id)[1]);
}

// Markdown table rows after the header separator: [[cell, cell, ...], ...]
// A cell may hold an escaped \| (as parityMd writes one): it is a | in that cell, not a cell's end,
// so the cells after it stay in their columns.
export function tableRows(markdown, firstHeader) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`| ${firstHeader} |`));
  if (start < 0) throw new Error(`no table starting with "| ${firstHeader} |"`);
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim().replace(/\\\|/g, '|')));
  }
  return rows;
}

export function slices() {
  return tableRows(read('docs', 'ROADMAP.md'), 'Id').map(([id, name, reward, journeys]) => ({
    id, name, reward, journeys: journeys === '—' ? [] : journeys.split(/\s+/),
  }));
}

export function journeys() {
  return tableRows(read('JOURNEYS.md'), 'Id').map(([id, slice, text, proof]) => ({ id, slice, text, proof }));
}

// parity/board.json is a snapshot of the Barkpark board, written by
// `npm run board`, so generators and CI need no Barkpark token.
export function board() {
  const p = path('parity', 'board.json');
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { slices: {} };
}

export function sliceStatus(all = slices(), its = items(), b = board()) {
  const out = {};
  let nowTaken = false;
  for (const s of all) {
    const mine = its.filter((i) => i.slice === s.id);
    const done = mine.filter((i) => i.status === 'done').length;
    const task = b.slices[s.id];
    let state;
    if (task && task.status === 'done') state = 'done';
    else if (!nowTaken) { state = 'now'; nowTaken = true; }
    else state = 'later';
    out[s.id] = { state, done, total: mine.length, task };
  }
  return out;
}

export function journeyStatus(j, its = items()) {
  const mine = its.filter((i) => i.journey === j.id);
  const done = mine.filter((i) => i.status === 'done').length;
  let state = 'open';
  if (mine.length && done === mine.length) state = 'done';
  else if (mine.some((i) => i.status === 'done' || i.status === 'partial')) state = 'partial';
  else if (mine.length && mine.every((i) => i.status === 'unknown')) state = 'unknown';
  return { state, done, total: mine.length };
}
