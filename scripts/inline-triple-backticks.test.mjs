// A reply line that starts with ```code``` (app/src/components/blocks.ts, used by Transcript.tsx and Share's
// formatted copy) is words with code in them, not a code fence: CommonMark lets no backtick follow a ``` fence's
// mark on its line. Before, such a line opened a fence:
// - "```npm test``` runs the tests." lost its own words, and the rest of the reply drew as one code block.
// - with a real ``` block later, it took that block's opening line as its close, so the real block broke.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

test('a line starting with ```code``` stays words, and the reply after it is not code', () => {
  assert.deepEqual(blocks('```npm test``` runs the tests.\n\nThen read the output.\n\n- a\n- b'), [
    { kind: 'p', text: '```npm test``` runs the tests.' },
    { kind: 'p', text: 'Then read the output.' },
    { kind: 'ul', start: 1, items: [{ text: 'a', lists: [] }, { text: 'b', lists: [] }] },
  ]);
  assert.deepEqual(blocks('````x```` and more'), [{ kind: 'p', text: '````x```` and more' }]);
});

test('a real code block after a ```code``` line keeps its own fences', () => {
  assert.deepEqual(blocks('```npm i``` first, then:\n\n```sh\nnpm test\n```\nDone.'), [
    { kind: 'p', text: '```npm i``` first, then:' },
    { kind: 'pre', text: 'npm test', lang: 'sh' },
    { kind: 'p', text: 'Done.' },
  ]);
});

test('fences without a backtick after their mark open as before', () => {
  assert.deepEqual(blocks('```ts\nconst a = 1\n```'), [{ kind: 'pre', text: 'const a = 1', lang: 'ts' }]);
  assert.deepEqual(blocks('````md\n```js\nx\n```\n````'), [{ kind: 'pre', text: '```js\nx\n```', lang: 'md' }]);
  // A ~~~ fence may hold a backtick after its mark.
  assert.deepEqual(blocks('~~~ `x`\ny\n~~~'), [{ kind: 'pre', text: 'y' }]);
  // Unclosed, a fence still runs to the reply's end.
  assert.deepEqual(blocks('```\nlast'), [{ kind: 'pre', text: 'last' }]);
});
