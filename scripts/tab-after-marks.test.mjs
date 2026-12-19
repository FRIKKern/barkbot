// A tab after a heading's # or a list item's marker (app/src/components/blocks.ts, used by Transcript.tsx and
// Share's formatted copy). CommonMark lets spaces or tabs follow the opening # run of a heading and the -, *, +,
// "1." or "1)" of a list item, and the hover preview (chat/previews.ts) and voice chat (chat/speak.ts) already
// take those marks off after any white space. Before, blocks() read a heading or an item only when a space
// followed its mark: a reply's "##\tSetup", "-\tmilk" or "1.\tInstall" drew as a paragraph with its # or
// marker still in it, while the preview showed the same reply as a heading or a list.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

test('a tab after the # run opens a heading, as a space does', () => {
  assert.deepEqual(blocks('##\tSetup'), [{ kind: 'h', level: 2, text: 'Setup' }]);
  assert.deepEqual(blocks('#\t \tTitle ##'), [{ kind: 'h', level: 1, text: 'Title' }]);
  assert.deepEqual(blocks('## Setup'), blocks('##\tSetup'));
});

test('a tab after a bullet or a number opens a list item, as a space does', () => {
  assert.deepEqual(blocks('-\tmilk\n-\teggs'), [
    { kind: 'ul', start: 1, items: [{ text: 'milk', lists: [] }, { text: 'eggs', lists: [] }] },
  ]);
  assert.deepEqual(blocks('1.\tInstall\n2)\tRun'), [
    { kind: 'ol', start: 1, items: [{ text: 'Install', lists: [] }, { text: 'Run', lists: [] }] },
  ]);
  // Nested under a tab-marked item, as under a space-marked one.
  assert.deepEqual(blocks('-\tfruit\n  -\tapple'), blocks('- fruit\n  - apple'));
});

test('a mark with no white space after it stays words', () => {
  assert.deepEqual(blocks('#hashtag'), [{ kind: 'p', text: '#hashtag' }]);
  assert.deepEqual(blocks('-5 degrees'), [{ kind: 'p', text: '-5 degrees' }]);
  assert.deepEqual(blocks('3.14 is pi'), [{ kind: 'p', text: '3.14 is pi' }]);
  assert.deepEqual(blocks('####### seven'), [{ kind: 'p', text: '####### seven' }]);
});
