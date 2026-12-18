// Nested emphasis in the plain words made from a reply. Before, the hover preview and desktop
// notification (app/src/chat/previews.ts plainText) and voice chat (app/src/chat/speak.ts plainWords)
// took off one layer of marks in one replace, so the inner layer stayed: ***bold italic*** read
// "*bold italic*", ~~**gone**~~ "**gone**" and **~~x~~** "~~x~~", the marks shown in the preview and
// read aloud. The transcript draws them as words. Now every layer comes off (link-address.ts unwrapMarks).
// Node only: Barkpark and Start are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  '@tanstack/react-start': 'export const createServerFn = () => ({ validator() { return this; }, handler(f) { return f; } });',
  '../server/barkpark': 'export const bp = () => { throw new Error("no Barkpark here"); };',
  '../server/own-session': 'export const requireOwnSessionFn = () => {};',
};
const source = new URL('../app/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return next(stub(STUBS[specifier]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { plainLine } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');

const CASES = [
  ['***bold italic***', 'bold italic'],
  ['~~**gone**~~', 'gone'],
  ['**~~x~~**', 'x'],
  ['*__both__*', 'both'],
  ['~~***all three***~~', 'all three'],
  ['Pick ***this*** or ***that***.', 'Pick this or that.'],
];

test('the hover preview takes off every layer of nested emphasis', () => {
  for (const [md, words] of CASES) assert.equal(plainLine(md), words, md);
  // Controls: one layer, and marks that are not emphasis, read as before.
  assert.equal(plainLine('**bold** and _it_'), 'bold and it');
  assert.equal(plainLine('2 * 3 * 4'), '2 * 3 * 4');
  assert.equal(plainLine('snake_case_name'), 'snake_case_name');
});

test('voice chat reads no * or ~ of nested emphasis', () => {
  for (const [md, words] of CASES) assert.equal(plainWords(md), words, md);
  assert.equal(plainWords('**bold** and _it_'), 'bold and it');
  assert.equal(plainWords('2 * 3 * 4'), '2 * 3 * 4');
});

test('a long run of marks stays quick', () => {
  const stars = '*'.repeat(20000);
  const t = performance.now();
  plainLine(stars);
  plainWords(stars);
  assert.ok(performance.now() - t < 5000, 'a reply of 20,000 "*" takes under 5 s');
});
