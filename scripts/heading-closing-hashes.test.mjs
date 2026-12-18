// A heading's closing run of # (app/src/components/blocks.ts, used by Transcript.tsx and Share's formatted copy).
// CommonMark: "## Title ##" is a level-2 heading reading "Title"; the closing run, after a space or tab, is
// not part of its words, and "### ###" is an empty heading. Before, blocks() kept the run, so a reply's
// "## Setup ##" drew as "Setup ##". A # with no space before it ("# C#", "# foo#"), an escaped "\###" and
// a # mid-heading ("## Issue #42") stay words.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');
const heading = (line) => {
  const [b, ...rest] = blocks(line);
  assert.equal(rest.length, 0, `${JSON.stringify(line)} is one block`);
  assert.equal(b.kind, 'h', `${JSON.stringify(line)} is a heading`);
  return { level: b.level, text: b.text };
};

test('a closing run of # after a space is not the heading\'s words', () => {
  assert.deepEqual(heading('## Title ##'), { level: 2, text: 'Title' });
  assert.deepEqual(heading('# foo #'), { level: 1, text: 'foo' });
  assert.deepEqual(heading('### foo ###   '), { level: 3, text: 'foo' });
  // The closing run need not match the opening one's length.
  assert.deepEqual(heading('## foo #####'), { level: 2, text: 'foo' });
  assert.deepEqual(heading('# foo ##################################'), { level: 1, text: 'foo' });
  assert.deepEqual(heading('#### Setup steps \t##'), { level: 4, text: 'Setup steps' });
});

test('a heading of only a closing run is empty', () => {
  assert.deepEqual(heading('### ###'), { level: 3, text: '' });
  assert.deepEqual(heading('## #'), { level: 2, text: '' });
});

test('a # with no space before it, an escaped one, or one mid-heading stays words', () => {
  assert.deepEqual(heading('# C#'), { level: 1, text: 'C#' });
  assert.deepEqual(heading('# foo#'), { level: 1, text: 'foo#' });
  assert.deepEqual(heading('### foo \\###'), { level: 3, text: 'foo \\###' });
  assert.deepEqual(heading('## Issue #42'), { level: 2, text: 'Issue #42' });
  assert.deepEqual(heading('# #tag'), { level: 1, text: '#tag' });
  assert.deepEqual(heading('# foo # bar'), { level: 1, text: 'foo # bar' });
  // Only the run at the end goes: the one before stays.
  assert.deepEqual(heading('# foo # bar #'), { level: 1, text: 'foo # bar' });
});

test('in a reply, the heading loses its closing run and the blocks around it are as before', () => {
  assert.deepEqual(blocks(['## Setup ##', '', 'Run it.', '', '- one', '- two'].join('\n')), [
    { kind: 'h', level: 2, text: 'Setup' },
    { kind: 'p', text: 'Run it.' },
    { kind: 'ul', start: 1, items: [{ text: 'one', lists: [] }, { text: 'two', lists: [] }] },
  ]);
  // A heading line inside a code block is code, its # run and all.
  assert.deepEqual(blocks(['```md', '## Setup ##', '```'].join('\n')), [{ kind: 'pre', text: '## Setup ##', lang: 'md' }]);
});
