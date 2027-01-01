// A file waiting in the message box, with a name too long for its card, has no hole between the cut name and its ending, as a sent one has
// none (app/src/components/closeCut.ts, Attachments.tsx). Node only: how wide the letters are, and that the hole is gone, is
// scripts/lib/waiting-file-open.mjs's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { numberSame } from '../app/src/components/fileNumbers.ts';
import { pages } from './lib/home-page.mjs';

const read = (name) => readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8');
const NAME = 'where every bed of beans and marigolds goes this year and the next.txt';

test('two Café.txt cards share a numbering sequence even when one accent is stored separately', () => {
  const names = ['Café.txt', 'Cafe\u0301.txt', 'Cafe.txt'];
  const files = names.map((name, id) => ({ name, id }));
  assert.deepEqual(numberSame(files).map((f) => f.name), ['Café.txt (1)', 'Cafe\u0301.txt (2)', 'Cafe.txt']);
  const taken = { name: 'Cafe\u0301.txt (1)', id: 3 };
  assert.deepEqual(numberSame([...files, taken]), [
    { name: 'Café.txt (2)', id: 0 }, { name: 'Cafe\u0301.txt (3)', id: 1 }, files[2], taken,
  ]);
  assert.deepEqual(files.map((f) => f.name), names, 'the names used to open the files stay as sent');
});

test("a waiting file's cut name is closed up to its ending, while it is read and after, and is whole for a screen reader; a gate scene's stands as captured", async (t) => {
  const p = await pages(t, { numberSame: (all) => all }), row = await p.mount('components/Attachments.tsx');
  const drawn = (props) => {
    const { all, part } = row.draw({ files: [], pictures: [], arriving: [], onRemoveFile() {}, onRemovePicture() {}, ...props });
    const says = (cls) => all.find((x) => x.props?.className === cls).props['aria-label'];
    return { name: part('FileName'), says: ['attach-file', 'attach-file-open', 'attach-file-remove'].map(says) };
  };
  const one = { id: 'a', name: NAME, size: '2KB' };
  for (const [what, props, close] of [
    ['being read', { arriving: [one] }, true],
    ['read', { files: [{ ...one, data: 'AA' }] }, true],
    ['an empty one', { files: [{ ...one, data: '' }] }, true],
    ["a gate scene's", { files: [one] }, false],
  ]) {
    const got = drawn(props);
    assert.deepEqual(got.name, { name: NAME, close }, what);
    assert.deepEqual(got.says, [NAME, `Open ${NAME}`, `Remove ${NAME}`], what);
  }
});

test('in a narrow window the card of a cut name keeps the whole row when the name is closed up, and one that fits is as wide as its name', () => {
  const narrow = /@media \(max-width: 791\.98px\) \{ \.attach-file \{([^}]*)\}[^@]*\.attach-file:has\(\.file-base\[style\*='max-width'\]\) \{([^}]*)\} \}/.exec(read('styles/composer.css'));
  assert.ok(narrow, 'both are said for the narrow window');
  assert.match(narrow[1], /width: fit-content;.*max-width: 100%/); assert.match(narrow[2], /^ width: 100%; $/);
  // What the rule looks for is what closeCut.ts writes, and takes away before it measures.
  const cut = read('components/closeCut.ts');
  assert.match(cut, /el\.style\.maxWidth = `\$\{width\}px`/); assert.match(cut, /const fit = \(\) => \{\s+el\.style\.maxWidth = ''/);
});
