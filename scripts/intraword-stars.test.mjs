// A single * or a ~~ with a letter or digit against its outer side is not emphasis in the transcript
// (Transcript.tsx MARK: (?<![\w*])\*...\*(?![\w*]), and the same for ~~), so the reply shows
// "2*3 = 6 and 4*5 = 20" as typed. The hover preview and desktop notification (app/src/chat/previews.ts
// plainText) and voice chat (app/src/chat/speak.ts plainWords) took any * pair as italic and dropped
// both: the numbers read "23 = 6 and 45 = 20", a*b and c*d "ab and cd". Now they read the marks as the
// transcript does (link-address.ts emphasis); ** and real emphasis still come off.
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

const KEPT = [
  '2*3 = 6 and 4*5 = 20',
  'use a*b and c*d',
  'f(x)*g(x) and h*2',
  'a~~b~~c',
  'v1~~v2~~v3',
];

test('a * or ~~ inside a word keeps its marks in the preview and in voice chat, as the transcript shows it', () => {
  for (const text of KEPT) {
    assert.equal(plainLine(text), text, `preview of ${JSON.stringify(text)}`);
    assert.equal(plainWords(text), text, `voice of ${JSON.stringify(text)}`);
  }
  // Across lines in voice chat, whose words may span them: 5*3 on one line and 2*4 on the next stay.
  assert.equal(plainWords('Price 5*3\nTotal 2*4'), 'Price 5*3\nTotal 2*4');
});

test('emphasis against spaces and punctuation still comes off', () => {
  const CASES = [
    ['say *hi*!', 'say hi!'],
    ['(*x*) and ~~gone~~.', '(x) and gone.'],
    ['**bold** and *it* and ~~old~~', 'bold and it and old'],
    ['***bold italic***', 'bold italic'],
    ['~~***all three***~~', 'all three'],
    ['*__both__*', 'both'],
    ['x**2 + y**2', 'x2 + y2'], // ** is bold wherever it closes, in the transcript too
  ];
  for (const [text, want] of CASES) {
    assert.equal(plainLine(text), want, `preview of ${JSON.stringify(text)}`);
    assert.equal(plainWords(text), want, `voice of ${JSON.stringify(text)}`);
  }
});

test('a long run of * still reads in good time', () => {
  for (const text of ['*'.repeat(20000), 'a*'.repeat(10000), '*a'.repeat(10000)]) {
    const t = performance.now();
    plainLine(text);
    plainWords(text);
    assert.ok(performance.now() - t < 5000, `${text.slice(0, 4)}… of ${text.length} takes under 5 s`);
  }
});
