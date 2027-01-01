import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { filterSections } from '../app/src/components/overlays/data.ts';

// Exercise the Library's own filter, including file kinds and the other names of a link.
const here = new URL('../app/src/components/', import.meta.url);
const source = readFileSync(new URL('Details.tsx', here), 'utf8');
const imports = source.match(/^import .* from '\.\/overlays\/data'$/m)?.[0];
const kindOf = source.match(/^const kindOf = .*$/m)?.[0];
const body = source.match(/^ +\/\/ Search keeps an item[^]*?^ +const shown = .*$/m)?.[0];
assert.ok(imports && kindOf && body, 'expected the Library search and its imports');
const js = stripTypeScriptTypes(imports.replace('./overlays/data', new URL('overlays/data.ts', here).href)
  + '\n' + kindOf + '\nexport function library(listed, query, kind = "all") {\n' + body + '\nreturn shown\n}');
const { library } = await import('data:text/javascript,' + encodeURIComponent(js));

const app = (name, category = 'Mac') => ({ name, category });
const section = (title, apps, viewAll = false) => ({ title, apps, viewAll });

test('Connect apps keeps headings and View all, placing precise hits first inside each heading', () => {
  const a = app('मीना'), b = app('मोना'), c = app('मीना notes'), d = app('मोना notes');
  const e = app('मोना tools', 'Work'), f = { ...app('Map'), desc: 'मोना' };
  const sections = [section('First', [a, b], true), section('Second', [c, e, d, f]), section('Other', [app('Mail')])];
  assert.deepEqual(filterSections(sections, '', 'All'), sections);
  assert.deepEqual(filterSections(sections, 'मोना', 'All'), [section('First', [b, a], true), section('Second', [e, d, f, c])]);
  assert.deepEqual(filterSections(sections, 'मोना', 'Mac'), [section('First', [b, a], true), section('Second', [d, f, c])]);
});

test('Library searches every name and address, keeping one row per item and respecting the kind', () => {
  const a = { name: 'मीना', href: 'https://example.org/tasks', terms: ['मीना', 'https://example.org/tasks'] };
  const b = { name: 'मोना tasks.txt' };
  const c = { name: 'Notes', href: 'https://example.org/tasks/2', terms: ['Notes', 'मोना', 'https://example.org/tasks/2'] };
  const items = [a, b, c];
  assert.deepEqual(library(items, '  '), items);
  assert.deepEqual(library(items, 'tasks मोना'), [b, c, a]);
  assert.deepEqual(library(items, 'tasks मोना', 'links'), [c, a]);
});

// Freeze the old comparison here so changing the app's fold cannot silently change the control.
const oldFold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
const oldHits = (query, rows) => rows.filter(({ name }) =>
  oldFold(query).split(/\s+/).filter(Boolean).every((word) => oldFold(name).includes(word)));

for (const [query, wide] of [
  ['मोना', 'मीना'], ['श्रीमान्', 'श्रीमान'], ['श्रीमान', 'श्रीमान्'], ['यहां', 'यहाँ'], ['जमीन', 'ज़मीन'],
  ['ਬਾਜਾਰ', 'ਬਾਜ਼ਾਰ'], ['ਸਿਖ', 'ਸਿੱਖ'], ['സൌദി', 'സൗദി'], ['বালা', 'বাংলা'],
  ['โน๊ต', 'โน้ต'], ['มี', 'มา'], ['カス', 'ガス'], ['ᄀ', '각'],
  ['احمد', 'أَحْمَد'], ['שלום', 'שָׁלוֹם'], ['ha noi', 'Hà Nội'], ['istanbul', 'İstanbul'],
  ['far', 'får'], ['apfel', 'Äpfel'], ['ol', 'Öl'], ['cafe', 'Café'], ['ΟΔΟΣ', 'Οδός'],
]) test('keep every original hit for ' + query + ' with ' + wide + ' below the precise rows, once each', () => {
  const rows = [app(wide + ' 1'), app(query + ' 2'), app(wide + ' 3'), app(query + ' 4'), app('---')];
  const before = oldHits(query, rows);
  assert.deepEqual(before, rows.slice(0, 4), 'two wider and two precise hits before ranking');
  const expected = [before[1], before[3], before[0], before[2]];
  const apps = filterSections([section('All', rows)], query, 'All').flatMap((s) => s.apps);
  assert.deepEqual({ apps, files: library(rows, query) }, { apps: expected, files: expected });
});

test('a later occurrence can be precise even if the first has an extra mark', () => {
  const rows = [app('श्रीमान्'), app('श्रीमान् श्रीमान')];
  assert.deepEqual(library(rows, 'श्रीमान'), [rows[1], rows[0]]);
});

test('composed and decomposed accents tie, and ø, æ and dotless ı stay distinct', () => {
  const rows = [app('Cafe'), app('Cafe\u0301'), app('Café')];
  assert.deepEqual(library(rows, 'café'), [rows[1], rows[2], rows[0]]);
  for (const [query, other] of [['o', 'ø'], ['ae', 'æ'], ['i', 'ı']]) {
    assert.deepEqual(library([app(other), app(query)], query), [app(query)]);
  }
});

test('Library finds Straße by its capitals and ranks the typed spelling first', () => {
  const street = app('Straße'), capitals = app('STRASSE'), other = app('Strand');
  const rows = [street, other, capitals];
  assert.deepEqual(library(rows, street.name.toUpperCase()), [capitals, street]);
  assert.deepEqual(library(rows, 'Straße'), [street, capitals]);
  assert.deepEqual(library([app('GROẞE Straße.pdf')], 'strasse grosse'), [app('GROẞE Straße.pdf')]);
});
