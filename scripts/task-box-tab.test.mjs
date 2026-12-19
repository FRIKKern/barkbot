// White space after a task item's box (app/src/components/blocks.ts, used by Transcript.tsx and Share's
// formatted copy). GFM lets spaces or tabs follow a task's [ ] or [x], and the hover preview (chat/previews.ts)
// and voice chat (chat/speak.ts) already take the box off after any run of them. Before, blocks() read a task
// only when exactly one space followed its box: "- [x]\tShip" drew a bullet with "[x]" in its words and no box,
// and "- [ ]  Ship" a box whose words began with a space.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

test('a tab after the box makes a task, as a space does', () => {
  assert.deepEqual(blocks('- [x]\tShip\n- [ ]\tTest'), [
    { kind: 'ul', start: 1, items: [{ text: 'Ship', lists: [], done: true }, { text: 'Test', lists: [], done: false }] },
  ]);
  assert.deepEqual(blocks('-\t[X]\tShip'), blocks('- [X] Ship'));
});

test('several spaces after the box are not part of the words', () => {
  assert.deepEqual(blocks('- [ ]  Ship'), blocks('- [ ] Ship'));
  assert.deepEqual(blocks('- [x] \t Ship'), blocks('- [x] Ship'));
});

test('a box with no white space after it, or nothing after it, stays words', () => {
  assert.deepEqual(blocks('- [x]Ship'), [{ kind: 'ul', start: 1, items: [{ text: '[x]Ship', lists: [] }] }]);
  assert.deepEqual(blocks('- [x]'), [{ kind: 'ul', start: 1, items: [{ text: '[x]', lists: [] }] }]);
  assert.deepEqual(blocks('- [y] Ship'), [{ kind: 'ul', start: 1, items: [{ text: '[y] Ship', lists: [] }] }]);
});
