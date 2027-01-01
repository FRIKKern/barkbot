// Library's name for a web link with no words of its own (app/src/chat/links.ts): its host and path.
// Before, the path was the URL parser's, every letter outside ASCII percent-escaped, so a reply linking
// https://no.wikipedia.org/wiki/Blåbær listed "no.wikipedia.org/wiki/Bl%C3%A5b%C3%A6r", and Library's
// search (Details.tsx, matchWords over the name and the address) found nothing for "blåbær".
// Now the name reads the path as written. The link itself still opens the escaped address.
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
const { matchWords } = await import('../app/src/components/overlays/data.ts');
const only = (text) => {
  const links = linksIn(text);
  assert.equal(links.length, 1, `one link in ${JSON.stringify(text)}`);
  return links[0];
};

test('a bare link to a path with letters outside ASCII is named by those letters', () => {
  const link = only('See https://no.wikipedia.org/wiki/Blåbær for more.');
  assert.equal(link.name, 'no.wikipedia.org/wiki/Blåbær');
  assert.equal(link.href, 'https://no.wikipedia.org/wiki/Bl%C3%A5b%C3%A6r');
  assert.equal(only('<https://example.com/café/menü>').name, 'example.com/café/menü');
  assert.equal(only('Read https://ja.wikipedia.org/wiki/東京').name, 'ja.wikipedia.org/wiki/東京');
});

test('a path the bot wrote already escaped reads the same as one written plain', () => {
  assert.equal(only('https://no.wikipedia.org/wiki/Bl%C3%A5b%C3%A6r').name, 'no.wikipedia.org/wiki/Blåbær');
  assert.equal(only('https://example.com/a%20b').name, 'example.com/a b');
});

test('Library search finds the link by the words of its path', () => {
  const link = only('See https://no.wikipedia.org/wiki/Blåbær');
  assert.ok(matchWords('blåbær')([link.name, link.href]));
  assert.ok(matchWords('Blåbær wikipedia')([link.name, link.href]));
});

test('an escaped / ? or # in the path stays escaped, so the name shows one path', () => {
  assert.equal(only('https://example.com/a%2Fb').name, 'example.com/a%2Fb');
  assert.equal(only('https://example.com/what%3F').name, 'example.com/what%3F');
  assert.equal(only('https://example.com/c%23').name, 'example.com/c%23');
});

test('a path that does not decode, or decodes to a hidden character, keeps its escapes', () => {
  assert.equal(only('https://example.com/100%').name, 'example.com/100%');
  assert.equal(only('https://example.com/a%E2%82').name, 'example.com/a%E2%82');
  assert.equal(only('https://example.com/a%0Ab').name, 'example.com/a%0Ab');
  assert.equal(only('https://example.com/x%E2%80%AEtxt.exe').name, 'example.com/x%E2%80%AEtxt.exe');
});

test('control: an ASCII path, a trailing slash and a link with words are named as before', () => {
  assert.equal(only('https://www.example.org/a/b/').name, 'example.org/a/b');
  assert.equal(only('https://example.org').name, 'example.org');
  assert.equal(only('[Blåbær](https://no.wikipedia.org/wiki/Bl%C3%A5b%C3%A6r)').name, 'Blåbær');
});

test('Library keeps an underscore inside a linked filename, even inside emphasis', () => {
  const a = 'https://example.org/d/1', b = 'https://example.org/d/2';
  assert.deepEqual(named(`[sales_q1.csv](${a}) [salesq1.csv](${b})`), [
    ['sales_q1.csv', a], ['salesq1.csv', b],
  ]);
  assert.equal(only(`[**sales_q1_final.csv**](${a})`).name, 'sales_q1_final.csv');
  assert.equal(only(`[_blå_1.csv_](${a})`).name, 'blå_1.csv');
  assert.equal(only(`[__Report__ and _notes_](${a})`).name, 'Report and notes');
});

// ── Long replies ──
// The most milliseconds one reading of a long reply may take, with room for a slow machine.
const LIMIT = 2000;
const named = (text) => linksIn(text).map((l) => [l.name, l.href]);
const atOnce = (text, want) => {
  const from = performance.now(), got = named(text), took = performance.now() - from;
  assert.deepEqual(got, want);
  assert.ok(took < LIMIT, `${text.length} characters took ${Math.round(took)} ms`);
};

test('a long row of < with the beginning of an address after each is read at once, and the link after it is listed', () => {
  atOnce(`${'<https://('.repeat(30_000)} https://e.org`, [['e.org', 'https://e.org/']]);
});

test('a long row of addresses with an open < before each is listed at once', () => {
  atOnce('<https://a'.repeat(20_000), Array(20_000).fill(['a', 'https://a/']));
});

test('a long run of stars some words before an address is read at once', () => {
  atOnce(`${'*'.repeat(60_000)}x https://e.org/a`, [['e.org/a', 'https://e.org/a']]);
});

test('a long run of slashes inside an address is read at once and stays in its name; at its end it does not', () => {
  const slashes = '/'.repeat(100_000);
  atOnce(`https://e.org${slashes}`, [['e.org', `https://e.org${slashes}`]]);
  atOnce(`https://e.org${slashes}x`, [[`e.org${slashes}x`, `https://e.org${slashes}x`]]);
});

test('a long run of full stops inside an address is read at once and stays in it; at its end it does not', () => {
  const stops = '.'.repeat(100_000);
  atOnce(`https://e.org/a${stops}`, [['e.org/a', 'https://e.org/a']]);
  atOnce(`https://e.org/a${stops}x`, [[`e.org/a${stops}x`, `https://e.org/a${stops}x`]]);
});

test('control: a link whose words hold a long row of open marks is listed at once', () => {
  // Its name is the words without their marks and code; two rows of `` close each other over two pieces.
  for (const [piece, name, times] of [
    ['**a _\\`x`_ ', `a \\${' '.repeat(4)}`, 20_000],
    ['**a \\`` ', `a \\${' '.repeat(11)}`, 10_000],
  ]) {
    const from = performance.now(), links = linksIn(`[${piece.repeat(20_000)}](https://e.org)`), took = performance.now() - from;
    assert.deepEqual(links.map((l) => l.href), ['https://e.org/']);
    assert.ok(links[0].name === name.repeat(times).trimEnd(), `${piece}: named by its words`);
    assert.ok(took < LIMIT, `${piece}: took ${Math.round(took)} ms`);
  }
});

test('control: links in angle brackets, bare ones and those with words are read as before, with a < that opens none beside them', () => {
  for (const [text, ...want] of [
    ['See <https://a.org/x. and <https://b.org/y.>', ['a.org/x', 'https://a.org/x'], ['b.org/y.', 'https://b.org/y.']],
    ['<https://a.org/x<y>', ['a.org/x<y', 'https://a.org/x%3Cy']],
    ['<https://a.org/<https://b.org>', ['a.org/<https://b.org', 'https://a.org/%3Chttps://b.org']],
    ['[see <https://a.org now](https://e.org/?u=<https://b.org)', ['see <https://a.org now', 'https://e.org/?u=%3Chttps://b.org']],
    ['![a <b](https://e.org/p.png)', ['a <b', 'https://e.org/p.png']],
    ['[docs](https://e.org/a_(b) "Docs") (see https://e.org/c). `https://e.org/d`', ['docs', 'https://e.org/a_(b)'], ['e.org/c', 'https://e.org/c']],
    ['**"https://a.org/b."**', ['a.org/b', 'https://a.org/b']],
    ['*_~https://a.org/b~_*', ['a.org/b', 'https://a.org/b']],
    ['_https://a.org/b_c_', ['a.org/b_c', 'https://a.org/b_c']],
    ['https://a.org/x// https://a.org//x/ https://a.org/', ['a.org/x', 'https://a.org/x//'], ['a.org//x', 'https://a.org//x/'], ['a.org', 'https://a.org/']],
  ]) assert.deepEqual(named(text), want, text);
});
