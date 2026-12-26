// Our app calls itself BarkBot wherever a person meets the name: in a text, in a label read aloud, in what a phone's home screen shows.
// The real app's name, Grok Bot, stands in comments only. Reads the source; starts no browser.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

/** What is left of a source when its comments are out: block comments, and a // that opens a line or follows a space (not an address's). */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/.*$/gm, '$1');
/** The lines that say the name, also where it is split over a line, by a hard space or by {' '}. */
const says = (text) => code(text).match(/[^\n]*\bGrok(?:\s|\\u00a0|&nbsp;|\{' '\})+Bot\b[^\n]*/gi) ?? [];

test('nowhere in the app, nor in the terminal demo, does a person meet the name Grok Bot', () => {
  const files = ['src', 'public'].flatMap((dir) => readdirSync(path('app', dir), { recursive: true }).filter((f) => /\.(tsx?|css|html|json|webmanifest|svg)$/.test(f)).map((f) => ['app', dir, f]));
  files.push(...readdirSync(path('tui')).filter((f) => f.endsWith('.ts')).map((f) => ['tui', f]));
  assert.ok(files.length > 150 && files.some((f) => f.at(-1).endsWith('SettingsPages.tsx')) && files.some((f) => f.at(-1).endsWith('.webmanifest')) && files.some((f) => f.join('/') === 'tui/data.ts'), `${files.length} files`);
  assert.deepEqual(files.flatMap((f) => says(readFileSync(path(...f), 'utf8')).map((line) => `${f.join('/')}: ${line.trim()}`)), []);
});

test('the reading finds the name in a text, a label and a template, and leaves comments alone', () => {
  for (const line of ['<h2>Grok Bot on your phone</h2>', 'aria-label="Grok Bot settings"', '`Open ${x} in Grok Bot`', '<p>Get Grok\n  Bot</p>', "Grok{' '}Bot", "const at = 'https://a.b/'; const t = 'Grok Bot'"]) assert.equal(says(line).length, 1, line);
  for (const line of ['// Grok Bot 1.3.0', 'const x = 1 // as Grok Bot', '/* Grok Bot\n 1.2.3 */', "{/* Grok Bot's */}", "'BarkBot settings'"]) assert.deepEqual(says(line), [], line);
});

test('the places that said it say BarkBot', () => {
  for (const [file, ...words] of [['Settings.tsx', 'aria-label="BarkBot settings"'], ['SettingsPages.tsx', 'title="BarkBot updates"'], ['Menus.tsx', 'label="Get BarkBot for mobile"'], ['GetMobile.tsx', 'aria-label="BarkBot on your phone"', '<h2>BarkBot on your phone</h2>']]) {
    const text = code(readFileSync(path('app', 'src', 'components', 'overlays', file), 'utf8'));
    for (const w of words) assert.ok(text.includes(w), `${file}: ${w}`);
  }
});
