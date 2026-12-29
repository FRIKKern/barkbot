// Library's web links (app/src/chat/links.ts) and `code spans`: an address inside one is not a link the reader
// was given, and a link whose words are one whole span is named by its code. A span goes from a run of
// backticks to the next run just as long, in one paragraph. The pattern below says the same in one line, and is
// what links.ts is held against here.
// Node only: the app's own imports are read as .ts, as vite reads them. No browser.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('./') && !/\.[a-z]+$/.test(specifier) && context.parentURL?.includes('/app/src/')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { linksIn } = await import('../app/src/chat/links.ts');
const SPAN = /(?<!`)(`+)(?!`)(?:[^\n]|\n(?![ \t]*\n))*?(?<!`)\1(?!`)/g;
const outside = (text) => text.replace(SPAN, ' ').match(/https:\/\/e\.org\/\d+/g) ?? [];
const hrefs = (text) => linksIn(text).map((l) => l.href);
const named = (text) => linksIn(text).map((l) => [l.name, l.href]);

// An address stands on each side of every run, so the ones listed tell where each span begins and ends.
test('the addresses outside code spans are listed, and those inside are not', () => {
  for (const [form, ...listed] of [ // each # is an address, numbered from 1; then the numbers that are listed
    ['`#` #', 2],
    ['``#`` # ```#``` #', 2, 4],
    ['# `#`', 1], // closed at the text's end
    // Only a run just as long closes one, the nearest; runs in between are code.
    ['# ``#`#`` #', 1, 4],
    ['# `#``#` #``', 1, 4],
    ['# `#` # `#', 1, 3, 4],
    // A run with no partner is plain text, and the next run is read on its own.
    ['# `#', 1, 2],
    ['# ```#`#` #', 1, 2, 4],
    ['# `#``#`` #', 1, 2, 4],
    ['# ```#``#`#', 1, 2, 3, 4],
    // A line break is code too; a line of nothing, spaces or tabs ends the paragraph.
    ['# `#\n#` #', 1, 4],
    ['# `#\n` #', 1, 3],
    ['# `#\n  ` #', 1, 3],
    ['# `#\n\n#` #', 1, 2, 3, 4],
    ['# `#\n \t\n#` #', 1, 2, 3, 4],
    ['# `\n\n#` #', 1, 2, 3],
    ['# `#\n\n#` #`#', 1, 2, 3, 5],
    ['#\n\n`#`\n\n#', 1, 3],
    ['# `#\n  ', 1, 2],
    // A \r is no line break here, so none of these is an empty line.
    ['# `#\r#` #', 1, 4],
    ['# `#\r\n#` #', 1, 4],
    ['# `#\r\n\r\n#` #', 1, 4],
    // A backslash before a run changes nothing.
    ['# \\`#` #', 1, 3],
    ['# `#\\` #', 1, 3],
    ['# \\``#`` #', 1, 3],
  ]) {
    let n = 0;
    const text = form.replaceAll('#', () => `https://e.org/${++n}`), want = listed.map((i) => `https://e.org/${i}`);
    assert.deepEqual(outside(text), want, `the pattern: ${JSON.stringify(form)}`);
    assert.deepEqual(hrefs(text), want, JSON.stringify(form));
  }
});

test('every order of five runs and line breaks reads as the pattern reads it', () => {
  const PIECES = ['`', '``', '```', '\\`', '\n', '\n \t\n', '\r\n\r\n'];
  let inside = 0;
  for (let order = 0; order < PIECES.length ** 5; order++) {
    let text = 'https://e.org/0 ';
    for (let at = 1, left = order; at <= 5; at++, left = Math.floor(left / PIECES.length)) text += `${PIECES[left % PIECES.length]} https://e.org/${at} `;
    const want = outside(text);
    if (want.length < 6) inside++;
    assert.equal(hrefs(text).join(' '), want.join(' '), JSON.stringify(text));
  }
  assert.ok(inside > 1000, `${inside} of them hold code`);
});

test('a link is named by its code when its words are one whole span, else by its words without the code', () => {
  for (const [words, whole, name] of [
    ['`x`', true, 'x'],
    ['``a`b``', true, 'a`b'],
    ['`a\rb`', true, 'a b'],
    ['`a\\`', true, 'a\\'],
    ['`a` and `b`', false, 'and'],
    ['`a`b`', false, 'b'],
    ['`a` ', false, 'e.org/1'], // no words are left, so its address names it
    ['x `a`', false, 'x'],
    ['`` `a`', false, 'e.org/1'],
    ['`a``', false, 'a'],
    ['``a`', false, 'a'],
    ['`a', false, 'a'],
  ]) {
    assert.equal(words.match(SPAN)?.[0] === words, whole, `the pattern: ${JSON.stringify(words)}`);
    assert.deepEqual(named(`[${words}](https://e.org/1)`), [[name, 'https://e.org/1']], JSON.stringify(words));
  }
  // A span that begins in the words and ends after the address holds the link.
  assert.deepEqual(named('[`a](https://e.org/1) `'), []);
  // A line break inside a span is still one, and a link's words hold none.
  assert.deepEqual(named('[a `x\ny` b](https://e.org/1)'), [['e.org/1', 'https://e.org/1']]);
});

// ── Long lines ──
// The most milliseconds one reading of a long text may take, with room for a slow machine. Only the time this
// process itself works is counted, so what else the machine does is not.
const LIMIT = 5000;
const atOnce = (text, want) => {
  const from = process.cpuUsage(), got = named(text), { user, system } = process.cpuUsage(from), took = (user + system) / 1000;
  assert.deepEqual(got, want);
  assert.ok(took < LIMIT, `${text.length} characters took ${Math.round(took)} ms`);
};
const runs = (n) => Array.from({ length: n }, (_, i) => '`'.repeat(i + 2)).join(' '); // each one longer than the last

test('a long line of runs is read at once, and only the address in code is left out', () => {
  atOnce(`https://e.org/a ${runs(3000)} \`https://e.org/b\` https://e.org/c`, [['e.org/a', 'https://e.org/a'], ['e.org/c', 'https://e.org/c']]);
});

test('links with long rows of runs in their words are listed at once, each by its words', () => {
  const row = runs(1500), names = ['one', 'two', 'three', 'four'];
  atOnce(names.map((name) => `[${row} ${name}](https://e.org/${name})`).join('\n\n'), names.map((name) => [name, `https://e.org/${name}`]));
});
