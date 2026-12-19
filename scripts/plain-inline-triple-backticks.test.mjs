// A reply line that starts with ```code``` is words with code in them, not a code fence: CommonMark lets no
// backtick follow a ``` fence's mark on its line, and the transcript reads it so (app/src/components/blocks.ts
// FENCE, scripts/inline-triple-backticks.test.mjs). The plain words made from a reply still took it as a fence.
// Before:
// - The hover preview and desktop notification (app/src/chat/previews.ts plainText) dropped the line, so
//   "```npm test``` runs the tests." previewed as nothing, and a table after it kept its pipes and rule.
// - Voice chat (app/src/chat/speak.ts plainWords) said "code block." for it and took the rest of the reply,
//   up to the next ``` line, as that block's code.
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
const { blocks } = await import('../app/src/components/blocks.ts');

test('the hover preview keeps a line that starts with ```code```, as the transcript shows it', () => {
  const reply = '```npm test``` runs the tests.';
  assert.deepEqual(blocks(reply), [{ kind: 'p', text: reply }]);
  assert.equal(plainLine(reply), 'npm test runs the tests.');
  assert.equal(plainLine('````x```` and more'), 'x and more');
});

test('a table after a ```code``` line previews as its cells\' words', () => {
  assert.equal(plainLine('```npm i``` first.\n| a | b |\n|---|---|\n| 1 | 2 |'), 'npm i first. a b 1 2');
});

test('voice chat says a ```code``` line\'s words, and a real block after it is still a code block', () => {
  assert.equal(plainWords('```npm test``` runs the tests.'), 'npm test runs the tests.');
  const said = plainWords('```npm i``` first, then:\n\n```sh\nnpm test\n```\nDone.');
  assert.match(said, /^npm i first, then:\s+Shell code block\.\s+Done\.$/);
  assert.doesNotMatch(said, /npm test/);
});

test('control: fences without a backtick after their mark read as before', () => {
  assert.equal(plainLine('Run:\n```sh\nls\n```\nDone.'), 'Run: ls Done.');
  assert.equal(plainLine('```\n| a | b |\n|---|---|\n```\n| c | d |\n|---|---|'), '| a | b | |---|---| c d');
  assert.equal(plainLine('~~~ `x`\n| a | b |\n|---|---|\n~~~'), '| a | b | |---|---|');
  assert.equal(plainWords('Run:\n```sh\nls\n```\nDone.'), 'Run:\n\nShell code block.\n\nDone.');
  assert.equal(plainWords('~~~py `x`\nprint(1)\n~~~\nok'), 'Python code block.\n\nok');
});
