// Tables, headings and code blocks in a long reply (app/src/components/blocks.ts, used by Transcript.tsx and Share's formatted
// copy) are parted in one pass, and come out as those of a short one. How a row with fewer cells than the header is drawn:
// scripts/own-side.test.mjs (the conversation) and scripts/share-table-breaks.test.mjs (Share).
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks, filled } = await import('../app/src/components/blocks.ts');

// ── Tables ──
test('a table row holds the cells it has, none past the header\'s last', () => {
  for (const [line, row] of [
    ['| 1 | 2 | 3 |', ['1', '2', '3']],
    ['| 1 | | |', ['1', '', '']],
    ['| 1 | 2 | 3 | 4 | 5 |', ['1', '2', '3']],
    ['| 1 \\| 2 | `3|4` | 5 |', ['1 | 2', '`3|4`', '5']],
    ['| 1 |', ['1']],
    ['| 1 | 2 |', ['1', '2']],
    ['||', ['']],
  ]) {
    assert.deepEqual(blocks(`| a | b | c |\n|---|:---:|---:|\n${line}\nDone.`), [
      { kind: 'table', head: ['a', 'b', 'c'], rows: [row], align: [undefined, 'center', 'right'] },
      { kind: 'p', text: 'Done.' },
    ], line);
  }
});

test('a wide header over many short rows makes no more cells than the reply has', () => {
  const WIDE = 1000, ROWS = 1000;
  const got = blocks([`|${' h |'.repeat(WIDE)}`, `|${'---|'.repeat(WIDE)}`, ...Array(ROWS).fill('| x |')].join('\n'));
  assert.equal(got.length, 1);
  const [{ kind, head, rows, align }] = got;
  assert.deepEqual([kind, head.length, align.length, rows.length], ['table', WIDE, WIDE, ROWS]);
  assert.ok(rows.every((row) => row[0] === 'x'), 'each row has its cell');
  assert.equal(rows.reduce((n, row) => n + row.length, 0), ROWS, 'and no other');
  assert.equal(rows.reduce((n, row) => n + filled(row, WIDE).cells.length, 0), 2 * ROWS, 'drawn, it has one more, across the rest');
});

// ── Headings ──
const h = (level, text) => [{ kind: 'h', level, text }];
test('control: what is a heading, its level and its words are as before', () => {
  for (const [line, want] of [
    ['# a', h(1, 'a')], ['###### a  b', h(6, 'a  b')], ['##\t a', h(2, 'a')], [' \t# a', h(1, 'a')], ['\u00a0# a', h(1, 'a')],
    // No words after the marks: only spaces, tabs or a no-break space.
    ['# ', h(1, '')], ['#\t', h(1, '')], ['## \t ', h(2, '')], ['# \u00a0', h(1, '')], ['###   \u00a0\t', h(3, '')],
    // Spaces after the words go; a no-break space before them stays.
    ['# a \t ', h(1, 'a')], ['# a \u00a0\t ', h(1, 'a')], ['# \u00a0a', h(1, '\u00a0a')],
    // A # in the middle stays; a closing run goes, after a space or a tab only.
    ['# a # b', h(1, 'a # b')], ['# a # b #', h(1, 'a # b')], ['# a   ##', h(1, 'a')], ['# a\t## \u00a0', h(1, 'a')], ['# a#', h(1, 'a#')],
    ['# a\u00a0##', h(1, 'a\u00a0##')], ['## ## ##', h(2, '##')], ['### ###', h(3, '')], ['# #\u00a0', h(1, '')],
    // A line separator (U+2028, U+2029) is a space at the end of the line, and with words behind it the line is no heading.
    ['# a\u2028', h(1, 'a')], ['# a \u2029 ', h(1, 'a')], ['# a\u2028b'], ['#  \u2028b'],
    // No heading: no space after the marks, seven of them, words or a backslash before them.
    ['#'], ['######'], ['#a'], ['#\u00a0a'], ['#######'], ['####### a'], ['a # b'], ['\\# a'],
  ]) assert.deepEqual(blocks(line), want ?? [{ kind: 'p', text: line }], JSON.stringify(line));
});

// The most milliseconds one reading of a long line may take, with room for a busy machine.
const LONG = 100_000, LIMIT = 2000;
test('a long heading line is read at once', () => {
  for (const [name, words] of [
    ['a wide gap between two words', `a${' '.repeat(LONG)}b`],
    ['a long run of # before a word', `${'#'.repeat(LONG)} b`],
    ['many # with a space after each', `${'# '.repeat(LONG / 2)}b`],
  ]) {
    const line = `## ${words} ##`, from = performance.now(), got = blocks(line), took = performance.now() - from;
    assert.deepEqual([got.length, got[0].kind, got[0].level], [1, 'h', 2], name);
    assert.ok(got[0].text === words, `${name}: its words are whole, and the closing run is off`);
    assert.ok(took < LIMIT, `${name}: ${line.length} characters took ${Math.round(took)} ms`);
  }
});

// ── Code blocks ──
const code = (text) => ({ kind: 'pre', text }), p = (text) => ({ kind: 'p', text });
test('control: a code block ends at the first closing line after its own, or with the reply', () => {
  for (const [text, want] of [
    ['```\na\n```\nb\n```\nc\n```', [code('a'), p('b'), code('c')]],
    ['```\na\n```\nb\n```\nc', [code('a'), p('b'), code('c')]], // the closing line above the second one is not its own
    ['```\n```\na', [code(''), p('a')]],
    ['a\n```', [p('a'), code('')]],
    ['```\na\n\n', [code('a\n\n')]],
    ['````\na\n```\nb\n`````\nc', [code('a\n```\nb'), p('c')]],
    ['~~~\na\n```\nb\n~~~\nc', [code('a\n```\nb'), p('c')]],
    ['```\na\n    ```\nb', [code('a\n    ```\nb')]],
    ['```\n~~~\n```` js\n~~~ py', [code('~~~\n```` js\n~~~ py')]], // none of them closes: all is the first one's
    ['- a\n  ```\n  b\n  ```\n- c', [{ kind: 'ul', start: 1, items: [{ text: 'a', lists: [code('b')] }, { text: 'c', lists: [] }] }]],
    ['> ```\n> a\nb', [{ kind: 'quote', text: '```\na' }, p('b')]],
  ]) assert.deepEqual(blocks(text), want, JSON.stringify(text));
});

/** A reply whose lines count how often one of them is read: blocks() takes it apart as it does any other. */
function counted(lines) {
  let reads = 0;
  const watched = new Proxy(lines, { get: (all, at, me) => { if (typeof at === 'string' && /^\d+$/.test(at)) reads++; return Reflect.get(all, at, me); } });
  return { reply: { replace: () => ({ split: () => watched }) }, reads: () => reads };
}
test('many code blocks in one reply: each line is read a few times, however many come before it', () => {
  const MANY = 1000;
  for (const [name, lines, count, text] of [
    ['each with its closing line', Array(MANY).fill(['```js', 'x', '```']).flat(), MANY, 'x'],
    ['opening lines alone', Array(3 * MANY).fill('```js'), 1, Array(3 * MANY - 1).fill('```js').join('\n')],
  ]) {
    const { reply, reads } = counted(lines), got = blocks(reply);
    assert.equal(got.length, count, name);
    assert.ok(got.every((b) => b.kind === 'pre' && b.lang === 'js' && b.text === text), `${name}: the code is whole`);
    assert.ok(reads() >= lines.length, `${name}: the reads are counted (${reads()})`);
    assert.ok(reads() <= 10 * lines.length, `${name}: ${lines.length} lines were read ${reads()} times`);
  }
});
