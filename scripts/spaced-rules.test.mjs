// A rule (thematic break) in a reply (app/src/components/blocks.ts, used by Transcript.tsx and Share's formatted
// copy). CommonMark: three or more of one mark, -, * or _, with spaces or tabs between them or not, is a rule.
// Before, only an unbroken --- or *** was one: "* * *" and "- - -" drew a bullet with "* *" or "- -" as its words,
// and "___" or "_ _ _" a paragraph of underscores, while the hover preview (chat/previews.ts) read them all as rules.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');
const kinds = (text) => blocks(text).map((b) => b.kind);

test('a spaced or underscore rule draws a line between its paragraphs', () => {
  for (const rule of ['* * *', '- - -', '___', '_ _ _', '-\t-\t-', '*  *  *  *', '  - - -  ', '__ _', '_____']) {
    assert.deepEqual(kinds(`Above.\n\n${rule}\n\nBelow.`), ['p', 'hr', 'p'], JSON.stringify(rule));
  }
});

test('the rules that already drew still draw', () => {
  for (const rule of ['---', '***', '----------', '   ***   ']) {
    assert.deepEqual(kinds(`Above.\n\n${rule}\n\nBelow.`), ['p', 'hr', 'p'], JSON.stringify(rule));
  }
});

test('a rule between list items ends the list, it is not an item of it', () => {
  const b = blocks('- one\n- two\n\n* * *\n\n- three');
  assert.deepEqual(b.map((x) => x.kind), ['ul', 'hr', 'ul']);
  assert.deepEqual(b[0].items.map((i) => i.text), ['one', 'two']);
  assert.deepEqual(b[2].items.map((i) => i.text), ['three']);
});

test('lines that are not rules stay as they were', () => {
  // Two marks, mixed marks, or words on the line: no rule.
  assert.deepEqual(kinds('* *'), ['ul']);
  assert.deepEqual(kinds('- *'), ['ul']);
  assert.deepEqual(kinds('- - - more'), ['ul']);
  assert.deepEqual(kinds('* - *'), ['ul']);
  assert.deepEqual(kinds('__'), ['p']);
  assert.deepEqual(kinds('_*_'), ['p']);
  assert.deepEqual(kinds('__init__'), ['p']);
  assert.deepEqual(kinds('- item'), ['ul']);
  assert.equal(blocks('* * a')[0].items[0].text, '* a');
});

test('a long run of marks and spaces with words at its end reads at once', () => {
  const t = Date.now();
  assert.deepEqual(kinds(`${'- '.repeat(50_000)}x`), ['ul']);
  assert.ok(Date.now() - t < 1000, `took ${Date.now() - t} ms`);
});
