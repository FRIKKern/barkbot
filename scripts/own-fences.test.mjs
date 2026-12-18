// Code fences in your own message as the transcript draws it (app/src/components/ownParts.ts, used by
// OwnText.tsx). Before, a fence closed at the first later line that began with ```:
// - A ```` fence showing a ``` block ended at that block's ```js line: the code after it was drawn as words,
//   and the inner ``` line opened a second box that took the closing ```` line and what followed.
// - A ```js line closed an open ``` fence, though a line with words after its backticks is no closing line.
// - A ```` fence's language word was lost ("````md" named none).
// A reply's fences (components/blocks.ts) already close only on a line of its own with at least as many
// backticks; your own message now does too. Node only: ownParts.ts has no imports.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { ownParts } = await import('../app/src/components/ownParts.ts');

test('a ``` block inside a ```` fence stays code, and the words after the fence are words', () => {
  assert.deepEqual(ownParts('Here:\n````md\n```js\nx = 1\n```\n````\nDone.'), [
    { kind: 'p', text: 'Here:' },
    { kind: 'pre', text: '```js\nx = 1\n```', lang: 'md' },
    { kind: 'p', text: 'Done.' },
  ]);
});

test('a line with words after its backticks does not close a fence; a longer bare line does', () => {
  assert.deepEqual(ownParts('```\na\n```js\nb\n  `````  \nok'), [
    { kind: 'pre', text: 'a\n```js\nb' },
    { kind: 'p', text: 'ok' },
  ]);
});

test('a shorter closing line leaves a ```` fence unclosed, so it stays words', () => {
  assert.deepEqual(ownParts('````\na\n```'), [{ kind: 'p', text: '````\na\n```' }]);
});

test('controls: a plain ``` fence, an unclosed one, and words alone are as before', () => {
  assert.deepEqual(ownParts('try this\n```ts\nconst a = 1\n```\n**words**'), [
    { kind: 'p', text: 'try this' },
    { kind: 'pre', text: 'const a = 1', lang: 'ts' },
    { kind: 'p', text: '**words**' },
  ]);
  assert.deepEqual(ownParts('```\nno end'), [{ kind: 'p', text: '```\nno end' }]);
  assert.deepEqual(ownParts('just words\nhttps://example.com'), [{ kind: 'p', text: 'just words\nhttps://example.com' }]);
});
