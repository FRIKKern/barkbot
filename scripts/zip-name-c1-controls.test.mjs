// Library's Download all ZIP names (app/src/chat/library-download.ts zipNames) hold no control character,
// so every entry unpacks as one plain file. Only the C0 controls (U+0000 to U+001F) and DEL were taken out:
// a name with a C1 control (U+0080 to U+009F) went into the ZIP as written. U+0085 is NEXT LINE, a line
// break, and U+009B is the one-character CSI a terminal may read as an escape when it lists the entry.
// Node only: no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zipNames } from '../app/src/chat/library-download.ts';

test('a C1 control in a name is taken out like any other control character', () => {
  assert.deepEqual(zipNames(['two\u0085lines.txt', 'escape\u009b31m.txt', 'pad\u0080.txt', 'end\u009f.txt']), [
    'two-lines.txt',
    'escape-31m.txt',
    'pad-.txt',
    'end-.txt',
  ]);
});

test('names cleaned to the same entry are still numbered apart', () => {
  assert.deepEqual(zipNames(['a\u0085b.txt', 'a\nb.txt']), ['a-b.txt', 'a-b (2).txt']);
});

test('control: C0 controls, DEL and separators still go; letters past U+009F stay', () => {
  assert.deepEqual(zipNames(['tab\there.txt', 'del\u007f.txt', 'a/b\\c.txt', 'blåbær é ÿ.txt', '狗.png', '👨‍👩‍👧.png']), [
    'tab-here.txt',
    'del-.txt',
    'a-b-c.txt',
    'blåbær é ÿ.txt',
    '狗.png',
    '👨‍👩‍👧.png',
  ]);
});
