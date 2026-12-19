// Your own message with \r\n (Windows) or lone \r line ends, as the transcript reads it into words and code
// boxes (app/src/components/ownParts.ts, used by OwnText.tsx). Before: ownParts() split on \n alone, so a
// \r\n-ended message kept a \r at the end of every line: the code box's text (what its Copy button copies)
// had a \r on each line, and the words before the fence ended in one. A \r-ended message was a single line,
// so its ``` fence opened no code box at all. A reply's blocks (components/blocks.ts) already read \r\n and
// \r as a line end; your own message now does too. Node only: ownParts.ts has no imports.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { ownParts } = await import('../app/src/components/ownParts.ts');

const MESSAGE = ['Run:', '```sh', 'npm test', 'npm run check', '```', 'Then go.'];
const PARTS = [
  { kind: 'p', text: 'Run:' },
  { kind: 'pre', text: 'npm test\nnpm run check', lang: 'sh' },
  { kind: 'p', text: 'Then go.' },
];

test('a \\n-ended message gives words, a code box and words', () => {
  assert.deepEqual(ownParts(MESSAGE.join('\n')), PARTS);
});

test('a \\r\\n-ended message gives the same parts, with no \\r left in them', () => {
  assert.deepEqual(ownParts(MESSAGE.join('\r\n')), PARTS);
  assert.deepEqual(ownParts(MESSAGE.join('\r\n') + '\r\n'), ownParts(MESSAGE.join('\n') + '\n'));
});

test('a lone-\\r-ended message gives the same parts: its fence opens a code box', () => {
  assert.deepEqual(ownParts(MESSAGE.join('\r')), PARTS);
});

test('mixed line ends in one message all part lines', () => {
  assert.deepEqual(ownParts('Run:\r\n```sh\nnpm test\rnpm run check\r\n```\nThen go.'), PARTS);
});
