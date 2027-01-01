// The mark splitter used by Inline in Transcript.tsx. Odd entries become markup,
// so an underscore pair inside a file name must stay in an even entry.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inlineSpans } from '../app/src/chat/inline-spans.ts';

const source = readFileSync(new URL('../app/src/components/Transcript.tsx', import.meta.url), 'utf8');
const pattern = source.match(/^export const MARK = (.+)$/m);
assert.ok(pattern, 'the transcript exports its mark pattern');
const MARK = new Function(`return ${pattern[1]}`)();

test('a file name keeps its underscores between letters in every script', () => {
  for (const name of ['销售_2026_汇总.csv', 'итог_за_май.csv', 'a\u030a_og_ø.txt', 'sales_by_month.csv']) {
    assert.deepEqual(inlineSpans(name, MARK), [name]);
    assert.deepEqual(inlineSpans(`**File** ${name}`, MARK), ['', '**File**', ` ${name}`]);
  }
});

test('either word edge blocks italics, but punctuation still allows them', () => {
  assert.deepEqual(inlineSpans('å_del_ / _del_ø', MARK), ['å_del_ / _del_ø']);
  assert.deepEqual(inlineSpans('(_汇总_)', MARK), ['(', '_汇总_', ')']);
  assert.deepEqual(inlineSpans('**File** (_汇总_)', MARK), ['', '**File**', ' (', '_汇总_', ')']);
});
