// The parts of a list item in the order the bot wrote them (app/src/components/blocks.ts, as Transcript.tsx ListView draws it and
// Share's formatted copy, chat/share.ts, writes it). Before, every indented line went to the item's first words: "1. Stop it:", a code
// block, "   Then start it:", a code block drew "Stop it: / Then start it:" and the two code blocks under them.
// That it looks so: scripts/lib/reply-list-code.mjs. Node only, as share-nested-marks.test.mjs: no React, no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
const patterns = readFileSync(new URL('components/Transcript.tsx', source), 'utf8').split('\n').filter((line) => /^export const (MD_LINK|MARK) = /.test(line));
assert.equal(patterns.length, 2, 'Transcript.tsx exports MD_LINK and MARK on a line each');
const transcript = `${patterns.join('\n')}\nexport {blocks} from ${JSON.stringify(new URL('components/blocks.ts', source).href)};`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../components/Transcript') return next(`data:text/javascript,${encodeURIComponent(transcript)}`, context);
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
const { blocks } = await import('../app/src/components/blocks.ts');
const { shareHtml } = await import('../app/src/chat/share.ts');
const reply = (text) => shareHtml([{ key: 'r', role: 'assistant', text }], 'Rex').replace('<p><strong>Rex:</strong></p>', '');

/** Every part of a reply in the order it is drawn: an item's own words, then what is in it. */
const parts = (all) => all.flatMap((b) => (b.items ? b.items.flatMap((i) => [i.text, ...parts(i.lists)]) : [b.text]));

const STEPS = ['1. Stop it:', '   ```sh', '   npm stop', '   ```', '   Then start it:', '   ```sh', '   npm start', '   ```', '   It says **ready**.', '2. Look'].join('\n');

test('words between two code blocks of a step stay between them, and those after them after them', () => {
  assert.deepEqual(parts(blocks(STEPS)), ['Stop it:', 'npm stop', 'Then start it:', 'npm start', 'It says **ready**.', 'Look']);
  assert.deepEqual(blocks(STEPS), [{ kind: 'ol', start: 1, items: [
    { text: 'Stop it:', lists: [
      { kind: 'pre', text: 'npm stop', lang: 'sh' },
      { kind: 'p', text: 'Then start it:' },
      { kind: 'pre', text: 'npm start', lang: 'sh' },
      { kind: 'p', text: 'It says **ready**.' },
    ] },
    { text: 'Look', lists: [] },
  ] }]);
});

test('so do words after a list in an item, with a blank line before them or not, and with a tab for their indent', () => {
  for (const [text, want] of [
    ['- a\n  - b\n\n  after\n- c', ['a', 'b', 'after', 'c']],
    ['- a\n  - b\n  after\n- c', ['a', 'b', 'after', 'c']],
    ['1. a\n\t- b\n\n\tafter\n2. c', ['a', 'b', 'after', 'c']],
    // In the deepest item it stands further in than, as before.
    ['- a\n  - b\n    ```\n    x\n    ```\n    after b\n  after a', ['a', 'b', 'x', 'after b', 'after a']],
  ]) assert.deepEqual(parts(blocks(text)), want, JSON.stringify(text));
});

test('an item written after such words is not put into the list above them', () => {
  const [ol, ...rest] = blocks('1. a\n   - b\n\n   more\n   - c\n2. d');
  assert.deepEqual(rest, []);
  assert.deepEqual(ol.items[0].lists.map((x) => [x.kind, x.text ?? x.items.map((i) => i.text)]), [['ul', ['b']], ['p', 'more'], ['ul', ['c']]]);
  assert.deepEqual(ol.items.map((i) => i.text), ['a', 'd']);
});

test('several lines after a code block are one paragraph, a blank line between them kept', () => {
  assert.deepEqual(blocks('- a\n  ```\n  x\n  ```\n  one\n  two\n\n  three')[0].items[0].lists, [{ kind: 'pre', text: 'x' }, { kind: 'p', text: 'one\ntwo\n\nthree' }]);
});

test("Share's formatted copy has the same order, with the words' marks", () => {
  assert.equal(reply(STEPS), '<ol start="1"><li>Stop it:<pre><code>npm stop</code></pre><p>Then start it:</p><pre><code>npm start</code></pre><p>It says <strong>ready</strong>.</p></li><li>Look</li></ol>');
});

test('control: words before any code or list in an item are its own, and a line with no indent ends the list', () => {
  assert.deepEqual(blocks('1. a\n   goes on\n\n   and on\n   ```\n   x\n   ```\n2. b\n\nEnd.'), [
    { kind: 'ol', start: 1, items: [{ text: 'a\ngoes on\n\nand on', lists: [{ kind: 'pre', text: 'x' }] }, { text: 'b', lists: [] }] },
    { kind: 'p', text: 'End.' },
  ]);
});
