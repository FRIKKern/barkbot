// A reply's line of only spaces or tabs is a blank line (app/src/components/blocks.ts, used by Transcript.tsx
// and Share's formatted copy), as CommonMark reads it. Before, only an empty line was blank:
// - "First.\n  \nSecond." drew as one paragraph with a line of spaces in it, and Share pasted one <p>.
// - "- a\n  \n- b" left item a with an empty line under its words.
// A model's reply, or words pasted into one, often carries such a line. A code block keeps it as it is.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

test('a line of only spaces or tabs parts two paragraphs, as an empty line does', () => {
  const empty = blocks('First paragraph.\n\nSecond paragraph.');
  assert.deepEqual(empty, [{ kind: 'p', text: 'First paragraph.' }, { kind: 'p', text: 'Second paragraph.' }]);
  for (const spaces of ['  ', '\t', ' \t ']) {
    assert.deepEqual(blocks(`First paragraph.\n${spaces}\nSecond paragraph.`), empty, JSON.stringify(spaces));
    assert.deepEqual(blocks(`First paragraph.\r\n${spaces}\r\nSecond paragraph.`), empty, JSON.stringify(spaces));
  }
});

test('a line of spaces between list items leaves no empty line in the item above', () => {
  assert.deepEqual(blocks('- a\n   \n- b'), blocks('- a\n\n- b'));
  assert.deepEqual(blocks('- a\n   \n- b'), [{ kind: 'ul', start: 1, items: [{ text: 'a', lists: [] }, { text: 'b', lists: [] }] }]);
  // An indented paragraph after it still belongs to the item, a blank line before it.
  assert.deepEqual(blocks('1. Step\n   \n   More words'), blocks('1. Step\n\n   More words'));
  assert.deepEqual(blocks('1. Step\n   \n   More words')[0].items[0].text, 'Step\n\nMore words');
});

test('a code block keeps a line of spaces as it is', () => {
  assert.deepEqual(blocks('```\nx\n  \ny\n```'), [{ kind: 'pre', text: 'x\n  \ny' }]);
});
