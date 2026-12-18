// A | inside a Markdown table cell, both ways. Reading (scripts/lib/data.mjs tableRows, behind
// journeys() and slices()): an escaped \| in a JOURNEYS.md or ROADMAP.md cell is a | in that cell, as
// Markdown shows it. Before, it ended the cell, so a journey's text was cut at the | and its proof
// column read the rest. Writing (scripts/generate-parity.mjs parityMd): an item's gate, evidence or
// out-of-scope line holding a | or a line break stays one cell of one row in docs/PARITY.md. Before,
// only the title's | was escaped: a | in the evidence made a sixth column, a line break ended the row.
// The generator runs on a copy of itself beside made-up sources in a temporary folder, so the repo's
// own items are not touched. Node only: no browser.
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { tableRows } from './lib/data.mjs';

const HERE = new URL('.', import.meta.url);

// The cells of a Markdown table row as GitHub reads them: split on each | that is not escaped.
const cellsOf = (row) => row.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());

test('tableRows: an escaped \\| stays in its cell, and the cells after it keep their columns', () => {
  const md = [
    '| Id | Slice | Journey | Proof |',
    '|---|---|---|---|',
    '| J01 | S1 | Pick a \\| b from the menu. | Gate A |',
    '| J02 | S2 | No pipe here. | Gate B |',
  ].join('\n');
  assert.deepEqual(tableRows(md, 'Id'), [
    ['J01', 'S1', 'Pick a | b from the menu.', 'Gate A'],
    ['J02', 'S2', 'No pipe here.', 'Gate B'],
  ]);
});

test('tableRows: a Windows line end still reads the last cell whole', () => {
  const md = '| Id | Slice |\r\n|---|---|\r\n| S1 | a \\| b |\r\n';
  assert.deepEqual(tableRows(md, 'Id'), [['S1', 'a | b']]);
});

// A copy of the generator and its two libraries beside made-up sources.
const root = mkdtempSync(join(tmpdir(), 'table-pipes-'));
after(() => rmSync(root, { recursive: true, force: true }));
for (const dir of ['scripts/lib', 'parity/items', 'docs']) mkdirSync(join(root, dir), { recursive: true });
copyFileSync(new URL('generate-parity.mjs', HERE), join(root, 'scripts', 'generate-parity.mjs'));
for (const lib of ['data.mjs', 'svg.mjs']) copyFileSync(new URL(`lib/${lib}`, HERE), join(root, 'scripts', 'lib', lib));
writeFileSync(join(root, 'docs', 'ROADMAP.md'), '| Id | Slice | Reward | Journeys |\n|---|---|---|---|\n| S1 | Talk | A \\| B | J01 |\n');
writeFileSync(join(root, 'JOURNEYS.md'), '| Id | Slice | Journey | Proof |\n|---|---|---|---|\n| J01 | S1 | Send a \\| b. | Gate A |\n');
const item = (id, more) => writeFileSync(join(root, 'parity', 'items', `${id}.json`), JSON.stringify({ id, slice: 'S1', journey: 'J01', status: 'done', title: `Item ${id}`, ...more }));
item('T1', { gate: 'Gate A a|b 1/1', evidence: 'traces/x.json' });
item('T2', { title: 'Two | sides', gate: 'Gate A', evidence: 'first line\nsecond line' });
item('T3', { status: 'open', outOfScope: ['0001: the | key'] });
// Imported inside the tests, not at the top: a top-level await lets the first tests end, and the
// clean-up run, before the tests below it are made.
const copied = (file) => import(pathToFileURL(join(root, 'scripts', file)).href);

test('journeys() and slices() read a cell holding \\| whole', async () => {
  const data = await copied('lib/data.mjs');
  assert.deepEqual(data.journeys(), [{ id: 'J01', slice: 'S1', text: 'Send a | b.', proof: 'Gate A' }]);
  assert.deepEqual(data.slices(), [{ id: 'S1', name: 'Talk', reward: 'A | B', journeys: ['J01'] }]);
});

test('parityMd: a | or a line break in an item keeps its row at five cells, on one line', async () => {
  const md = (await copied('generate-parity.mjs')).parityMd();
  const lines = md.split('\n');
  const rows = lines.filter((l) => /^\| T\d /.test(l));
  assert.equal(rows.length, 3, md);
  for (const row of rows) assert.equal(cellsOf(row).length, 5, row);
  const byId = Object.fromEntries(rows.map((r) => [cellsOf(r)[0], cellsOf(r)]));
  assert.equal(byId.T1[4], 'Gate: Gate A a\\|b 1/1. Evidence: traces/x.json');
  assert.equal(byId.T2[1], 'Two \\| sides');
  assert.equal(byId.T2[4], 'Gate: Gate A. Evidence: first line second line');
  assert.equal(byId.T3[4], 'Out of scope: 0001: the \\| key');
  // Nothing of a row spills onto a line of its own after it.
  assert.ok(!lines.some((l) => l.startsWith('second line')), md);
});
