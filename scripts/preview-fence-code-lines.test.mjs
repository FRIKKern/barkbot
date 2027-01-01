// The hover preview and desktop notification (app/src/chat/previews.ts plainText) drop a code fence's
// own opening and closing lines and keep its code. Before, plainText dropped every line that looked
// like a fence after tableWords had read the fences, so a ~~~ line inside a ``` fence, or one inside a
// ~~~~ fence, was taken out of the code it belongs to: "Type this:\n```\n~~~\n```" previewed as
// "Type this:" and a notification lost the very line the reply showed. Only the lines that open or
// close the fence (as the transcript, components/blocks.ts, reads them) are dropped now.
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
const { blocks } = await import('../app/src/components/blocks.ts');

test('a ~~~ line inside a ``` fence is code: the preview keeps it', () => {
  const reply = 'Type this:\n```\n~~~\n```';
  // The transcript draws it as the code block's one line.
  assert.deepEqual(blocks(reply), [{ kind: 'p', text: 'Type this:' }, { kind: 'pre', text: '~~~' }]);
  assert.equal(plainLine(reply), 'Type this: ~~~');
});

test('a shorter ~~~ line inside a ~~~~ fence is code: the preview keeps it, between the code around it', () => {
  const reply = 'Markdown for a fence:\n~~~~md\n~~~js\nlet a = 1\n~~~\n~~~~';
  assert.equal(blocks(reply)[1].text, '~~~js\nlet a = 1\n~~~');
  assert.equal(plainLine(reply), 'Markdown for a fence: ~~~js let a = 1 ~~~');
  // A notification takes the reply's first line with words: here the fence's first code line.
  assert.equal(plainText('~~~~\n~~~\nx\n~~~~').split('\n').find((l) => l.trim()), '~~~');
});

test('control: the fence lines themselves are still dropped, the code and the words around kept', () => {
  assert.equal(plainLine('Run:\n```sh\nnpm test\n```\nThen look.'), 'Run: npm test Then look.');
  assert.equal(plainLine('Run:\n~~~\nnpm test\n~~~\nThen look.'), 'Run: npm test Then look.');
  assert.equal(plainLine('Run:\n````\nnpm test\n`````\nThen look.'), 'Run: npm test Then look.');
  // A fence the reply never closes runs to the end; a \r\n line end reads as \n does.
  assert.equal(plainLine('Run:\n```\nnpm test'), 'Run: npm test');
  assert.equal(plainLine('Run:\r\n~~~\r\nnpm test\r\n~~~\r\nThen look.'), 'Run: npm test Then look.');
  // Lines that open no fence stay words, as before.
  assert.equal(plainLine('```npm test``` runs the tests.'), 'npm test runs the tests.');
});

// A fenced code line is kept as written: plainText's inline-code pass (`x` as x) crosses line ends,
// so it took two backticks off a ``` code line and paired the third with a backtick further down.
test('a ``` line inside a ~~~ fence is code: the inline code after it keeps its own backticks paired', () => {
  const reply = '~~~\n```\n~~~\nRun `npm test` now';
  assert.deepEqual(blocks(reply)[0], { kind: 'pre', text: '```' });
  assert.equal(plainLine(reply), '``` Run npm test now');
});

test('a ``` line inside a ~~~ fence with no backtick after it shows as ```, not as one backtick', () => {
  assert.equal(plainLine('Type this:\n~~~\n```\n~~~'), 'Type this: ```');
});

test('a ```js line inside a ```` fence is code: its backticks stay, so js does not stand alone', () => {
  const reply = '````md\n```js\nlet a = 1\n```\n````';
  assert.equal(blocks(reply)[0].text, '```js\nlet a = 1\n```');
  assert.equal(plainLine(reply), '```js let a = 1 ```');
});

test('a live notification and preview keep the filename in inline code just as in a fence', () => {
  const reply = '**Updated** `__init__.py`\n```py\n__init__.py\n```';
  assert.equal(plainText(reply).split('\n')[0], 'Updated __init__.py');
  assert.equal(plainLine(reply), 'Updated __init__.py __init__.py');
});

test('emphasis comes off the words around code only', () => {
  assert.equal(plainLine('__Run__ `**/*.ts` and `~~x~~` in **`__tests__`**'), 'Run **/*.ts and ~~x~~ in __tests__');
  assert.equal(plainLine('Use `_name_` beside _name_ and `a\\*b`'), 'Use _name_ beside name and a\\*b');
});
