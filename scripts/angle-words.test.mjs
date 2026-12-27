// Two edge cases in the plain words made from a reply, both around < and >. Before:
// - Voice chat (app/src/chat/speak.ts plainWords) took anything from a < to the next > as an HTML tag and
//   dropped it, so "Keep n <= 5 and m >= 10 always." was read aloud as "Keep n = 10 always.", and
//   "If a < b and c > d, swap them." as "If a d, swap them.": words gone, the meaning changed. Only a
//   tag's shape (a < then a letter, / or !) is a tag now. A <br> also joined the words on each side
//   ("one<br>two" was read "onetwo"); it now parts them.
// - The hover preview and desktop notification (app/src/chat/previews.ts plainText) showed a table
//   cell's <br> as the text "<br>" ("a<br>b c"), where the transcript draws it as a line break
//   (components/Transcript.tsx BR). It is a space now, except inside a `code` span, as in the transcript.
// Node only: Barkpark and Start are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  '@tanstack/react-start': 'export const createServerFn = () => ({ validator() { return this; }, handler(f) { return f; } });',
  '../server/barkpark': 'export const bp = () => { throw new Error("no Barkpark here"); };',
  '../server/own-session': 'export const requireOwnSessionFn = () => {};',
};
const source = new URL('../app/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return next(stub(STUBS[specifier]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { plainLine } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');

test('voice chat keeps the words of a comparison: a < or > that is not a tag drops nothing', () => {
  const cases = [
    ['Keep n <= 5 and m >= 10 always.', 'Keep n <= 5 and m >= 10 always.'],
    ['If a < b and c > d, swap them.', 'If a < b and c > d, swap them.'],
    ['It runs when 3 < x < 7 or y > 2.', 'It runs when 3 < x < 7 or y > 2.'],
    ['a <-> b > c', 'a <-> b > c'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

test('voice chat reads a <br> as a break between words, not as nothing', () => {
  assert.equal(plainWords('Line one<br>line two'), 'Line one line two');
  assert.equal(plainWords('| h1 | h2 |\n|---|---|\n| one<br>two | x<br/>y |\n| p<br />q | z |'), 'h1, h2.\n\none two, x y.\np q, z.');
});

// Before, a `code` span lost its ticks first and then every tag's shape in it: "Use a `<button>` instead of a `<div>`." was
// said "Use a instead of a .", where the transcript shows both.
test('voice chat says the words in angle brackets inside a `code` span, without the brackets', () => {
  const cases = [
    ['Use a `<button>` instead of a `<div>`.', 'Use a button instead of a div.'],
    ['Run `git checkout <branch>` first.', 'Run git checkout branch first.'],
    ['It is a `Promise<Array<string>>`.', 'It is a Promise Array string.'],
    ['`<br>` breaks, `</li>` ends `<li>`', 'br breaks, li ends li'],
    ['| Tag | For |\n|---|---|\n| `<nav>` | links |', 'Tag, For.\n\nnav, links.'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

test('a comparison inside a `code` span keeps every word and mark, as outside one', () => {
  const cases = [
    ['Write `if (a<b && c>d)` here.', 'Write if (a<b && c>d) here.'],
    ['Keep `n <= 5` and `m >= 10`.', 'Keep n <= 5 and m >= 10.'],
    ['`a<b` then <b>bold</b>, or `c>d`', 'a<b then bold, or c>d'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

test('control: voice chat still drops HTML tags and comments', () => {
  assert.equal(plainWords('Some <b>bold</b> and <details><summary>more</summary></details> <!-- a note --> here.'), 'Some bold and more here.');
  assert.equal(plainWords('<kbd>Ctrl</kbd> + <kbd>C</kbd> copies.'), 'Ctrl + C copies.');
});

test('the hover preview reads a table cell\'s <br> as a space, not as "<br>"', () => {
  assert.equal(plainLine('| a<br>b | c |\n|---|---|\n| 1<br/>2 | 3<BR />4 |'), 'a b c 1 2 3 4');
  assert.equal(plainLine('| a<br>b | c |\r\n|---|---|\r\n| 1 | 2 |'), 'a b c 1 2');
});

test('the preview keeps a <br> inside a `code` span in a cell as written, and parts words at one outside it', () => {
  assert.equal(plainLine('| `a<br>b` | c<br>d |\n|---|---|'), 'a<br>b c d');
});
