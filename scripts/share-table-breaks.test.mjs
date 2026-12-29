// Share's formatted copy (app/src/chat/share.ts shareHtml) pastes a reply's table as the transcript draws
// it. A <br> in a table cell is a line break in the transcript (components/Transcript.tsx Inline, br), as
// a table cell cannot hold a newline; inside a `code` span it stays text. Before, the formatted copy
// escaped it, so "| a<br>b |" pasted into a rich editor as the words "a<br>b" in one line.
// Outside a table cell a <br> is still words, as in the transcript.
// Node only: Transcript.tsx's two patterns are read from its source and blocks.ts is the app's own, so no
// React, no browser and no installed packages.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
const tsx = readFileSync(new URL('components/Transcript.tsx', source), 'utf8');
const patterns = tsx.split('\n').filter((line) => /^export const (MD_LINK|MARK) = /.test(line));
assert.equal(patterns.length, 2, 'Transcript.tsx exports MD_LINK and MARK on a line each');
const transcript = `${patterns.join('\n')}\nexport {blocks} from ${JSON.stringify(new URL('components/blocks.ts', source).href)};`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../components/Transcript') return next(`data:text/javascript,${encodeURIComponent(transcript)}`, context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { shareHtml } = await import('../app/src/chat/share.ts');
const reply = (text) => shareHtml([{ key: 'r', role: 'assistant', text }], 'Rex').replace('<p><strong>Rex:</strong></p>', '');
const table = (head, row) => reply(`| ${head} |\n| --- |\n| ${row} |`);
const cells = (th, td) => `<table><thead><tr><th>${th}</th></tr></thead><tbody><tr><td>${td}</td></tr></tbody></table>`;

test("a <br> in a table cell pastes as a line break, in each of its spellings", () => {
  assert.equal(table('Name', 'one<br>two'), cells('Name', 'one<br>two'));
  assert.equal(table('A<br/>B', 'x<br />y<BR>z'), cells('A<br>B', 'x<br>y<br>z'));
});

test('a <br> in a cell breaks the line inside bold and link words too', () => {
  assert.equal(table('Step', '**first<br>second**'), cells('Step', '<strong>first<br>second</strong>'));
  assert.equal(table('Doc', '[read<br>me](https://example.com/r)'), cells('Doc', '<a href="https://example.com/r">read<br>me</a>'));
});

test('control: a <br> in a code span, or outside a table, stays words', () => {
  assert.equal(table('Tag', '`<br>`'), cells('Tag', '<code>&lt;br&gt;</code>'));
  assert.equal(reply('a<br>b'), '<p>a&lt;br&gt;b</p>');
  assert.equal(table('Plain', '<b>x</b>'), cells('Plain', '&lt;b&gt;x&lt;/b&gt;'));
});

test('control: a row with fewer cells than the header has an empty one under each of the others, and one with more is cut', () => {
  for (const [row, a, b, c] of [
    ['| 1 |', '1', '', ''], ['| 1 | 2 |', '1', '2', ''], ['| 1 | 2 | 3 |', '1', '2', '3'], ['| 1 | 2 | 3 | 4 |', '1', '2', '3'], ['| | | 3 |', '', '', '3'], ['||', '', '', ''],
  ]) {
    assert.equal(reply(`| A | B | C |\n|---|:---:|---:|\n${row}`), '<table><thead><tr><th>A</th><th align="center">B</th><th align="right">C</th></tr></thead>'
      + `<tbody><tr><td>${a}</td><td align="center">${b}</td><td align="right">${c}</td></tr></tbody></table>`, row);
  }
});

test('a row that lacks more than 32 cells has one trailing cell spanning up to 1,000 columns', () => {
  const row = (width, line) => /<tbody>(.*)<\/tbody>/.exec(reply(`|${' h |'.repeat(width)}\n|${'---|'.repeat(width)}\n${line}`))[1];
  assert.equal(row(33, '| x |'), `<tr><td>x</td>${'<td></td>'.repeat(32)}</tr>`, '32: each has its own');
  assert.equal(row(34, '| x | y |'), `<tr><td>x</td><td>y</td>${'<td></td>'.repeat(32)}</tr>`, 'a wider table: it is what the row lacks that counts');
  assert.equal(row(34, `|${' x |'.repeat(34)}`), `<tr>${'<td>x</td>'.repeat(34)}</tr>`, 'a row as long as the header');
  assert.equal(row(34, '| x |'), '<tr><td>x</td><td colspan="33"></td></tr>');
  assert.equal(row(2000, '| x |'), '<tr><td>x</td><td colspan="1000"></td></tr>', 'a cell goes over 1,000 columns at most');
});
