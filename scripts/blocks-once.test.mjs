// A reply's words are read into blocks once in the browser (app/src/components/blocks.ts), however often its conversation is
// drawn: a press on another bot draws it twice. On the server nothing is kept.
// Node only: blocks.ts has no imports. A page is told from a server by its window.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');
const words = 'First.\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |';

test('on the server each reading is its own', () => {
  assert.equal(typeof window, 'undefined');
  assert.notEqual(blocks(words), blocks(words));
});

test('in the browser the same words are read once, and read the same', () => {
  const apart = blocks(words);
  globalThis.window = {};
  try {
    const first = blocks(words);
    assert.deepEqual(first, apart);
    assert.equal(blocks(words), first);
    assert.notEqual(blocks(`${words} `), first);
    // No more than a thousand are kept: the oldest goes.
    for (let i = 0; i < 1000; i++) blocks(`Another reply ${i}.`);
    assert.notEqual(blocks(words), first);
    assert.deepEqual(blocks(words), apart);
  } finally {
    delete globalThis.window;
  }
});
