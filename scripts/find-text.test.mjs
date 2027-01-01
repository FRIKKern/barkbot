// Exercise the real matcher through its Range endpoints. This also runs against the
// original FindBar, where matching lived entirely inside findRanges.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const here = new URL('../app/src/components/', import.meta.url);
const source = readFileSync(new URL('FindBar.tsx', here), 'utf8');
const body = source.match(/^const AREAS = [^]*?^function findRanges\([^]*?^}/m)[0];
const imports = source.match(/^import .* from '\.\/findText'$/m)?.[0] ?? '';
const js = stripTypeScriptTypes(imports.replace('./findText', new URL('findText.ts', here).href) + '\n' + body);
const { findRanges, nodes } = await import('data:text/javascript,' + encodeURIComponent(js + `
  export {findRanges}
  class Text { constructor(data) { this.data = data; this.length = data.length; this.parentElement = area } }
  class HTMLElement {}
  const NodeFilter = {SHOW_TEXT: 4}, area = {childNodes: [], closest: () => null}
  export function nodes(parts) { area.childNodes = parts.map(s => new Text(s)) }
  const document = {
    querySelectorAll: () => [area],
    createTreeWalker: () => { let i = 0; return {nextNode: () => area.childNodes[i++]} },
    createRange: () => ({
      setStart(n, offset) { this.start = [area.childNodes.indexOf(n), offset] },
      setEnd(n, offset) { this.end = [area.childNodes.indexOf(n), offset] },
    }),
  }
`));

for (const [parts, query, expected] of [
  [['İx'], 'x', [[0, 1, 0, 2]]],
  [['😀İx'], 'x', [[0, 3, 0, 4]]],
  [['😀Cafe', '\u0301 and Café'], 'cafe', [[0, 2, 1, 1], [1, 6, 1, 10]]],
  [['ΟΔΟΣ.txt οδοσ'], 'οδος', [[0, 0, 0, 4], [0, 9, 0, 13]]],
  [['각가'], 'ᄀ', [[0, 0, 0, 1], [0, 1, 0, 2]]],
  [['“Don’t”'], '"don\'t"', [[0, 0, 0, 7]]],
  [['"don\'t"'], '“don’t”', [[0, 0, 0, 7]]],
  [['12\u00a0000'], '12 000', [[0, 0, 0, 6]]],
  [['Wi-Fi Wi\u2010Fi Wi', '\u2011Fi'], 'wi-fi', [[0, 0, 0, 5], [0, 6, 0, 11], [0, 12, 1, 3]]],
  [['e-post'], 'e\u2011post', [[0, 0, 0, 6]]],
  [['2−1 2–1 2—1 2-1'], '2-1', [[0, 12, 0, 15]]],
  [['oak \t', '\r\n  floor!'], 'oak floor', [[0, 0, 1, 9]]],
  [['får'], 'far', [[0, 0, 0, 3]]],
  [['far'], 'får', [[0, 0, 0, 3]]],
  [['é e\u0301'], 'e\u0301', [[0, 0, 0, 1], [0, 2, 0, 4]]],
  [['a\u0338😀'], 'a', [[0, 0, 0, 2]]],
  [['😀=', '\u0338😀'], '😀', [[0, 0, 0, 2], [1, 1, 1, 3]]],
  [['x = y x ≠ y'], 'x ≠ y', [[0, 6, 0, 11]]],
  [['x = y x ≠ y'], 'x =\u0338 y', [[0, 6, 0, 11]]],
  [['x = y x ≠ y'], 'x = y', [[0, 0, 0, 5]]],
  [['😀=', '\u0338 = ≠'], '≠', [[0, 2, 1, 1], [1, 4, 1, 5]]],
  [['😀=', '\u0338 = ≠'], '=', [[1, 2, 1, 3]]],
  [['∈ ∉ ∈\u0338'], '∉', [[0, 2, 0, 3], [0, 4, 0, 6]]],
  [['⇐ ⇍ ⇐\u0338'], '⇍', [[0, 2, 0, 3], [0, 4, 0, 6]]],
  [['+ +\u0337'], '+\u0337', [[0, 2, 0, 4]]],
  [['+ +\u0337'], '+', [[0, 0, 0, 1]]],
  [['+\u0337++\u0337++'], '+\u0337++', [[0, 3, 0, 7]]],
  [['æ AÉ'], 'ae', [[0, 2, 0, 4]]], [['ø Ó'], 'o', [[0, 2, 0, 3]]],
  [['oak\r\n \t\r\nfloor ', 'oak\nfloor'], 'oak floor', [[1, 0, 1, 9]]],
  [['åaaaa'], 'aa', [[0, 0, 0, 2], [0, 2, 0, 4]]],
  [['\u0301😀'], '\u0301', []], [['\u0301😀'], '\ud83d', []],
]) test(`Find ${JSON.stringify(query)} in ${JSON.stringify(parts)} at the original UTF-16 offsets`, () => {
  try {
    nodes(parts);
    const search = (q) => findRanges(q, new Map()).map((r) => [...r.start, ...r.end]);
    if (!expected.length) {
      assert.deepEqual(search(''), []);
      assert.deepEqual(search('😀'), [[0, 1, 0, 3]], 'the same page can return a match');
    }
    assert.deepEqual(search(query), expected);
  } finally { nodes([]); }
});
