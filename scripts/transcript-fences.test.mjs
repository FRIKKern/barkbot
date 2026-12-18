// Code fences in a reply as the transcript draws it (app/src/components/blocks.ts, used by Transcript.tsx
// and Share's formatted copy). Before:
// - A ``` fence ended at the first line of exactly ```, so a ```` fence that shows a ``` block ended inside
//   it: the rest of the block was drawn as words, and the ```` line after it opened a new code block that
//   took the reply's words after it.
// - A longer closing line (`````) did not end a ``` fence, so everything after it was drawn as code.
// - A ~~~ fence was not a code block at all: its lines were drawn as words, a table inside it as a table.
// Voice chat (chat/speak.ts) and the hover preview (chat/previews.ts) already close a fence only on a line
// of its own with at least as many of the same mark; the transcript now does too.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

test('a ``` block inside a ```` fence is code, and the words after the fence are a paragraph', () => {
  assert.deepEqual(blocks('Here:\n````md\n```js\nx = 1\n```\n````\nDone.'), [
    { kind: 'p', text: 'Here:' },
    { kind: 'pre', text: '```js\nx = 1\n```', lang: 'md' },
    { kind: 'p', text: 'Done.' },
  ]);
});

test('a longer closing line, with spaces around it, ends a ``` fence', () => {
  assert.deepEqual(blocks('```sh\necho hi\n  `````  \nok'), [
    { kind: 'pre', text: 'echo hi', lang: 'sh' },
    { kind: 'p', text: 'ok' },
  ]);
  // A ~~~ line does not end a ``` fence: it is code.
  assert.deepEqual(blocks('```\na\n~~~\nb\n```\nok'), [
    { kind: 'pre', text: 'a\n~~~\nb' },
    { kind: 'p', text: 'ok' },
  ]);
});

test('a ~~~ fence is a code block with its language; a ``` or shorter ~~~ line inside it is code', () => {
  assert.deepEqual(blocks('~~~python\nprint(1)\n~~~\nDone.'), [
    { kind: 'pre', text: 'print(1)', lang: 'python' },
    { kind: 'p', text: 'Done.' },
  ]);
  assert.deepEqual(blocks('~~~\n| a | b |\n|---|---|\n```\n~~~\nafter'), [
    { kind: 'pre', text: '| a | b |\n|---|---|\n```' },
    { kind: 'p', text: 'after' },
  ]);
  assert.deepEqual(blocks('~~~~\n~~~\ninner\n~~~\n~~~~~\nend'), [
    { kind: 'pre', text: '~~~\ninner\n~~~' },
    { kind: 'p', text: 'end' },
  ]);
});

test('control: plain fences, an unclosed one, one under a list item and struck words read as before', () => {
  assert.deepEqual(blocks('```ts\nconst a = 1\n```\nok'), [
    { kind: 'pre', text: 'const a = 1', lang: 'ts' },
    { kind: 'p', text: 'ok' },
  ]);
  assert.deepEqual(blocks('Run:\n```py\nprint(1)'), [
    { kind: 'p', text: 'Run:' },
    { kind: 'pre', text: 'print(1)', lang: 'py' },
  ]);
  assert.deepEqual(blocks('1. Install:\n   ```sh\n   npm i\n   ```\n2. Run'), [
    { kind: 'ol', start: 1, items: [{ text: 'Install:', lists: [{ kind: 'pre', text: 'npm i', lang: 'sh' }] }, { text: 'Run', lists: [] }] },
  ]);
  assert.deepEqual(blocks('~~struck~~ words'), [{ kind: 'p', text: '~~struck~~ words' }]);
  // Windows line ends close a fence as before, and the code keeps no \r (scripts/crlf-reply-blocks.test.mjs).
  assert.deepEqual(blocks('```\r\nx\r\n```\r\nok'), [
    { kind: 'pre', text: 'x' },
    { kind: 'p', text: 'ok' },
  ]);
});
