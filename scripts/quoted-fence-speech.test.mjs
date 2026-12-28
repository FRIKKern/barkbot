// Voice chat (app/src/chat/speak.ts plainWords) reads a code fence inside a quote as the code block it is.
// The transcript reads a quote's lines as a reply of their own (components/blocks.ts QUOTE), so "> ```python"
// opens a code block there. Before, plainWords took a fence only at a line's start: a quoted ```python block
// was read aloud as "python print(1)" and a quoted ~~~sh one mark by mark ("~sh npm test ~").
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

const { plainWords } = await import('../app/src/chat/speak.ts');
const lines = (...l) => l.join('\n');

test('a quoted ``` fence is said as its language code block, as an unquoted one is', () => {
  assert.equal(plainWords(lines('```python', 'print(1)', '```')), 'Python code block.');
  assert.equal(plainWords(lines('> ```python', '> print(1)', '> ```', 'Done.')), 'Python code block.\nDone.');
  assert.equal(plainWords(lines('See:', '> ```js', '> const a = *b* * c', '> ```', 'after')), 'See:\nJavaScript code block.\nafter');
});

test('a quoted ~~~ fence is said as a code block, not mark by mark', () => {
  assert.equal(plainWords(lines('> ~~~sh', '> npm test', '> ~~~')), 'Shell code block.');
  assert.equal(plainWords('> ~~~sh\r\n> npm test\r\n> ~~~\r\nDone.'), 'Shell code block.\nDone.');
});

test('a nested quote fence, and one the quote ends before it closes, are code blocks too', () => {
  assert.equal(plainWords(lines('> > ```', '> > x = 1', '> > ```')), 'code block.');
  assert.equal(plainWords(lines('> ```', '> x = 1', 'after')), 'code block.\nafter');
});

// Code in a list. Before, a fence on the item's own line ("- ```sh") was read as words and all after its closing line was left
// out, and one four or more spaces in was read as words ("sh npm i"), where the transcript draws both as code blocks.
const flat = (...l) => plainWords(lines(...l)).replace(/\s+/g, ' ');

test('a fence on a list item\'s own line is said as a code block, and the words after it are read', () => {
  assert.equal(plainWords(lines('- ```sh', '  npm i', '  ```', 'Then **wait**.')), 'Shell code block.\n\nThen wait.');
  assert.equal(plainWords('- ```sh\r\n  npm i\r\n  ```\r\nThen wait.'), 'Shell code block.\n\nThen wait.');
  assert.equal(flat('1. ```sh', '   npm i', '   ```', '2. Run it.'), 'Shell code block. Run it.');
  assert.equal(plainWords(lines('> - ```js', '>   x()', '>   ```', '> after')), 'JavaScript code block.\nafter');
  // In a fence that shows markdown it is code.
  assert.equal(plainWords(lines('````md', '- ```sh', '  x', '  ```', '````', 'Done.')), 'Markdown code block.\n\nDone.');
});

test('a fence four or more spaces in is a code block, as the transcript draws it', () => {
  assert.equal(flat('1. Install:', '', '    ```sh', '    npm i', '    ```', '2. Run it.'), 'Install: Shell code block. Run it.');
  assert.equal(flat('- a', '  - b', '      ~~~', '      x = 1', '      ~~~', 'Done.'), 'a b code block. Done.');
});

test('control: a quote without a fence, and inline triple backticks in a quote, read as words', () => {
  assert.equal(plainWords('> **Note:** keep it'), 'Note: keep it');
  assert.equal(plainWords('> ```npm test``` runs the tests.'), 'npm test runs the tests.');
});
