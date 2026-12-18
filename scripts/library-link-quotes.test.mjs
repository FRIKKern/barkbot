// Library's web links (app/src/chat/links.ts) and a quote. Before, a bare address ended at the first
// ' or ", so a reply linking https://en.wikipedia.org/wiki/Murphy's_law listed
// "en.wikipedia.org/wiki/Murphy" in Library, opening another page than the one the transcript links
// (components/Transcript.tsx MARK keeps a quote inside an address and leaves out only a closing one).
// Now a quote inside an address stays, and quotes around it (with sentence marks and emphasis) do not.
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
const hrefs = (text) => linksIn(text).map((l) => l.href);

test("an apostrophe inside a bare address stays part of it, as the transcript links it", () => {
  assert.deepEqual(linksIn("Read https://en.wikipedia.org/wiki/Murphy's_law today."), [
    { key: "https://en.wikipedia.org/wiki/Murphy's_law", name: "en.wikipedia.org/wiki/Murphy's_law", href: "https://en.wikipedia.org/wiki/Murphy's_law" },
  ]);
  assert.deepEqual(hrefs('Search https://example.com/s?q="x"y now'), ['https://example.com/s?q=%22x%22y']);
});

test('quotes around a bare address are not part of it, with or without sentence marks', () => {
  assert.deepEqual(hrefs('See "https://example.com/a" and \'https://example.org/b\'.'), ['https://example.com/a', 'https://example.org/b']);
  assert.deepEqual(hrefs('It said "https://example.com/a".'), ['https://example.com/a']);
  assert.deepEqual(hrefs("Open 'https://example.com/a'!"), ['https://example.com/a']);
});

test('emphasis around a quoted bare address comes off too', () => {
  assert.deepEqual(hrefs('**"https://example.com/a"**'), ['https://example.com/a']);
  assert.deepEqual(hrefs('"**https://example.com/a**"'), ['https://example.com/a']);
  assert.deepEqual(hrefs('_\'https://example.org/b\'_.'), ['https://example.org/b']);
});

test('control: links without quotes read as before', () => {
  assert.deepEqual(hrefs('**https://example.com/a**, _https://example.org/b_ and https://example.net/snake_case_path.'), [
    'https://example.com/a', 'https://example.org/b', 'https://example.net/snake_case_path',
  ]);
  assert.deepEqual(hrefs('(see https://example.com/a) and https://x.com/wiki/Foo_(bar).'), ['https://example.com/a', 'https://x.com/wiki/Foo_(bar)']);
  assert.deepEqual(hrefs('[Docs](https://example.com/docs "Docs") and <https://example.org/c>'), ['https://example.com/docs', 'https://example.org/c']);
});
