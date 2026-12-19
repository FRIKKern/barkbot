// A private-use character a reply holds itself stays as itself in the hover preview and desktop notification
// (app/src/chat/previews.ts plainText) and in voice chat (app/src/chat/speak.ts plainWords). Both hide an escaped
// mark (\*) as a private-use character, U+E000 plus the mark's code (app/src/chat/link-address.ts hideEscapes),
// and turn each such character back into its mark at the end (showEscapes). Before, showEscapes also turned the
// reply's own characters of that range into marks: an icon font's U+E02A glyph previewed and was spoken as "*",
// a U+E05F as "_", in its words and in a `code span` alike. An escaped mark reads as the mark alone, as before.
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

const { hideEscapes, showEscapes } = await import('../app/src/chat/link-address.ts');
const { plainLine, plainText } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');

test('hideEscapes then showEscapes gives back a private-use character the text held itself', () => {
  for (const text of [
    'icon  here',
    'prompt  ready',
    'a `xy` span',
    'one  alone',
    ' pair',
    '',
    'all ',
  ]) assert.equal(showEscapes(hideEscapes(text)), text, JSON.stringify(text));
});

test('the hover preview and notification keep a reply\'s own private-use characters', () => {
  const cases = [
    ['icon  here', 'icon  here'],
    ['run `ls ` now', 'run ls  now'],
    ['**Status**  ok', 'Status  ok'],
    ['\\*kept\\* ', '*kept* '],
  ];
  for (const [reply, want] of cases) {
    assert.equal(plainText(reply), want, JSON.stringify(reply));
    assert.equal(plainLine(reply), want, JSON.stringify(reply));
  }
});

test('voice chat keeps a reply\'s own private-use characters', () => {
  const cases = [
    ['icon  here', 'icon  here'],
    ['run `ls ` now', 'run ls  now'],
    ['\\*kept\\* ', '*kept* '],
  ];
  for (const [reply, want] of cases) assert.equal(plainWords(reply), want, JSON.stringify(reply));
});

test('an escaped mark still reads as the mark alone (the control)', () => {
  assert.equal(plainText('\\*not italic\\*'), '*not italic*');
  assert.equal(plainWords('\\_\\_init\\_\\_'), '__init__');
  assert.equal(showEscapes(hideEscapes('\\\\ and \\`')), '\\ and `');
});
