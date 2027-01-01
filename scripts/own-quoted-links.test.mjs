// A bot address pasted in a quoted field opens in its own tab (OwnText.tsx).
// The surrounding quotes and separators stay visible in the message.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownSpans } from '../app/src/components/ownParts.ts';

const ada = 'https://example.test/?bot=ada', bo = 'https://example.test/?bot=bo';

function check(text, expected) {
  const spans = ownSpans(text);
  assert.equal(spans.map((s) => s.text).join(''), text);
  assert.deepEqual(spans.filter((s) => s.kind === 'link').map((s) => s.text), expected);
}

test('two quoted bot addresses in one CSV row have separate destinations', () => {
  check(`"${ada}","${bo}"`, [ada, bo]);
});

test('a bot address at the end of a JSON object leaves the closing quote and brace outside the link', () => {
  check(JSON.stringify({url: bo}), [bo]);
});

test('commas, apostrophes, balanced brackets and encoded quotes stay in the address', () => {
  const url = "https://example.test/O'Brien_(author)?a[]=1,2&q=%22hi%22";
  check(`**"${url}."**`, [url]);
});
