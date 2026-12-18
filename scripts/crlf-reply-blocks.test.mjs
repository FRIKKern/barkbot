// A reply whose lines end in \r\n (a Windows line end) as the transcript draws it (app/src/components/blocks.ts,
// used by Transcript.tsx and Share's formatted copy). Before: blocks() split on \n alone, so every line kept a
// \r. No line was blank, so paragraphs did not part; no "- item", "1. item" or "> quote" line matched, since
// their patterns end at the line's end and "." does not take a \r. The whole reply above a table drew as one
// paragraph with its marks showing, and a code block's Copy gave each line a \r. Voice chat (chat/speak.ts)
// and the hover preview (chat/previews.ts) already read \r\n as a line end; the transcript now does too.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

const REPLY = [
  'Steps:',
  '',
  '- one',
  '- [x] two',
  '',
  '> quoted',
  '> more',
  '',
  '1. first',
  '2. second',
  '',
  '## Done',
  '',
  '```ts',
  'let x = 1',
  '```',
  'Bye.',
];

test('a \\r\\n-ended reply draws the same blocks as its \\n-ended twin', () => {
  const lf = blocks(REPLY.join('\n'));
  assert.deepEqual(blocks(REPLY.join('\r\n')), lf);
  assert.deepEqual(blocks(REPLY.join('\r\n') + '\r\n'), blocks(REPLY.join('\n') + '\n'));
  // And those blocks are the reply's parts, not one paragraph.
  assert.deepEqual(lf, [
    { kind: 'p', text: 'Steps:' },
    { kind: 'ul', start: 1, items: [{ text: 'one', lists: [] }, { text: 'two', lists: [], done: true }] },
    { kind: 'quote', text: 'quoted\nmore' },
    { kind: 'ol', start: 1, items: [{ text: 'first', lists: [] }, { text: 'second', lists: [] }] },
    { kind: 'h', level: 2, text: 'Done' },
    { kind: 'pre', text: 'let x = 1', lang: 'ts' },
    { kind: 'p', text: 'Bye.' },
  ]);
});

test('a code block in a \\r\\n-ended reply copies with no \\r', () => {
  const [pre] = blocks('```sh\r\nnpm i\r\nnpm test\r\n```');
  assert.deepEqual(pre, { kind: 'pre', text: 'npm i\nnpm test', lang: 'sh' });
});

test('a paragraph in a \\r\\n-ended reply keeps its line break and no \\r', () => {
  assert.deepEqual(blocks('one\r\ntwo\r\n\r\nthree'), [
    { kind: 'p', text: 'one\ntwo' },
    { kind: 'p', text: 'three' },
  ]);
});

test('a lone \\r line end (an old Mac file) is a line end too', () => {
  assert.deepEqual(blocks('- a\r- b\r\rafter'), [
    { kind: 'ul', start: 1, items: [{ text: 'a', lists: [] }, { text: 'b', lists: [] }] },
    { kind: 'p', text: 'after' },
  ]);
});
