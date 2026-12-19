// Your own message (app/src/components/ownParts.ts, drawn by OwnText.tsx): a line that starts with ```code```
// is words, not a code fence, as a reply's is (components/blocks.ts, scripts/inline-triple-backticks.test.mjs).
// Before, ownParts opened a fence on any line starting with ```, so "```npm test``` fails with:" lost its words
// (an empty box named "npm" took their place) and paired with the next ``` block's opening line: that block's
// code drew as words and its closing ``` line was left over. Node only: ownParts.ts has no imports.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { ownParts } = await import('../app/src/components/ownParts.ts');

test('a line starting with ```code``` stays words, and the ``` block after it is one code box', () => {
  assert.deepEqual(ownParts('```npm test``` fails with:\n```\nError: boom\n```'), [
    { kind: 'p', text: '```npm test``` fails with:' },
    { kind: 'pre', text: 'Error: boom' },
  ]);
});

test('a lone ```code``` line with nothing to close it is words, as before', () => {
  assert.deepEqual(ownParts('```npm test``` runs the tests.'), [{ kind: 'p', text: '```npm test``` runs the tests.' }]);
});

test('a ```` fence closed by a ```` line holding a ```code``` line inside stays code', () => {
  assert.deepEqual(ownParts('````md\n```npm test``` here\n````'), [{ kind: 'pre', text: '```npm test``` here', lang: 'md' }]);
});

test('controls: a ```ts fence and a bare fence still open', () => {
  assert.deepEqual(ownParts('```ts\nconst a = 1\n```'), [{ kind: 'pre', text: 'const a = 1', lang: 'ts' }]);
  assert.deepEqual(ownParts('see\n```\nx\n```'), [{ kind: 'p', text: 'see' }, { kind: 'pre', text: 'x' }]);
});
