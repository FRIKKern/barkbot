// Two edge cases in the plain words made from a reply. Before:
// - The hover preview and desktop notification (app/src/chat/previews.ts plainText) did not see a table
//   whose lines end in \r\n (a Windows line end): the split on \n left a \r on the separator line, and
//   its rule matched only | - : and spaces up to the line's end. So "| a | b |\r\n|---|---|" previewed
//   as "| a | b | |---|---|", pipes and rule kept. A \n-ended table already read as "a b".
// - Voice chat (app/src/chat/speak.ts plainWords) ended a ``` fence at the first ``` anywhere after it:
//   a ```` fence that shows a ``` block, or a "```" inside the code, closed it early, and the rest of
//   the code was read aloud. A ~~~ fence, the transcript and the hover preview close only on a line of
//   its own with at least as many of the same mark; a ``` fence now does too.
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

const { plainLine, plainText } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');

test('a table with \\r\\n line ends previews as its cells\' words, as a \\n-ended one does', () => {
  const lf = '| a | b |\n|---|---|\n| 1 | 2 |\n';
  const crlf = lf.replace(/\n/g, '\r\n');
  assert.equal(plainLine(lf), 'a b 1 2');
  assert.equal(plainLine(crlf), 'a b 1 2');
  assert.doesNotMatch(plainText(crlf), /\||---/);
  // Aligned rules, with colons and spaces, too.
  assert.equal(plainLine('Size:\r\n| name | size |\r\n| :--- | ---: |\r\n| note | 25B |\r\nDone.'), 'Size: name size note 25B Done.');
  // A line of dashes and a pipe with no row over it is still left alone.
  assert.equal(plainLine('just text\r\n|---|\r\n'), 'just text |---|');
});

test('a ``` line inside a ```` fence is code: voice chat says one code block and reads none of it', () => {
  const words = plainWords('Here:\n````md\n```js\nx = 1\n```\n````\nDone.');
  assert.match(words, /^Here:\s+Markdown code block\.\s+Done\.$/);
  assert.doesNotMatch(words, /x = 1|`/);
});

test('a "```" inside a ``` fence\'s code does not end it', () => {
  const words = plainWords('```js\nconst f = "```";\nsecret()\n```\nDone.');
  assert.match(words, /^JavaScript code block\.\s+Done\.$/);
  assert.doesNotMatch(words, /secret|"/);
  // Longer closing marks, spaces around them and \r\n line ends close it, as they close a ~~~ fence.
  assert.match(plainWords('```sh\r\necho hi\r\n  `````  \r\nok'), /^Shell code block\.\s+ok$/);
  // A fence with no closing line runs to the reply's end, as before.
  assert.match(plainWords('Run:\n```py\nprint(1)'), /^Run:\s+Python code block\.$/);
});
