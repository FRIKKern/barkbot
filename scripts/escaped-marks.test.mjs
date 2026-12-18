// A backslash before a punctuation mark shows the mark alone in the transcript (Transcript.tsx MARK and
// Inline): \*not italic\* reads "*not italic*" and \_\_init\_\_ reads "__init__". The hover preview and
// desktop notification (app/src/chat/previews.ts plainText) and voice chat (app/src/chat/speak.ts
// plainWords) did not read the backslash. They took the escaped stars and underscores as emphasis,
// dropped them and kept the backslashes, so a reply read "\not italic\" and "Call \_\init\\_ first".
// Now they read an escape as the transcript does. A `code span` or a code fence keeps its backslashes.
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

// A reply as written, and the words the transcript shows for it.
const ESCAPED = [
  ['\\*not italic\\*', '*not italic*'],
  ['Call \\_\\_init\\_\\_ first', 'Call __init__ first'],
  ['5 \\* 3 = 15', '5 * 3 = 15'],
  ['\\*\\*not bold\\*\\*', '**not bold**'],
  ['\\[not a link\\]', '[not a link]'],
  ['A path: C:\\\\Users', 'A path: C:\\Users'],
  ['\\# not a heading', '# not a heading'],
  ['1\\. not a list', '1. not a list'],
];

test('an escaped mark reads as the mark alone in the preview, as the transcript shows it', () => {
  for (const [reply, shown] of ESCAPED) assert.equal(plainLine(reply), shown, JSON.stringify(reply));
});

test('an escaped mark reads as the mark alone in voice chat', () => {
  for (const [reply, shown] of ESCAPED) assert.equal(plainWords(reply), shown, JSON.stringify(reply));
});

test('real emphasis still comes off, and code keeps its backslashes', () => {
  assert.equal(plainLine('*really* \\*not\\*'), 'really *not*');
  assert.equal(plainWords('*really* \\*not\\*'), 'really *not*');
  assert.equal(plainLine('Run `a\\*b` now'), 'Run a\\*b now');
  assert.equal(plainWords('Run `a\\*b` now'), 'Run a\\*b now');
  assert.equal(plainLine('```\nx = a\\*b\n```'), 'x = a\\*b');
  // Voice chat drops HTML tags, but an escaped < is words: \<b> reads "<b>".
  assert.equal(plainWords('Wrap it in \\<b> tags'), 'Wrap it in <b> tags');
  assert.equal(plainWords('Wrap it in <b>bold</b>'), 'Wrap it in bold');
  // An escaped pipe in a table cell is a | in the cell, as before.
  assert.equal(plainLine('| a \\| b | c |\n|---|---|\n| 1 | 2 |'), 'a | b c 1 2');
  assert.equal(plainWords('| a \\| b | c |\n|---|---|\n| 1 | 2 |'), 'a | b, c.\n\n1, 2.');
});
