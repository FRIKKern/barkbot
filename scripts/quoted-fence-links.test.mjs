// Library's web links (app/src/chat/links.ts) and a code fence inside a quote. The transcript reads a
// quote's lines as a reply of their own (components/blocks.ts QUOTE, Transcript.tsx), so a fence in it
// is a code block, and Library leaves an address in code out. Before, Library knew a fence only at a
// line's start: a quoted ``` fence closed by as many backticks was left out only because it also reads
// as a `code span`, but a quoted ~~~ fence, or a quoted fence with no closing line (it runs to the
// quote's end), listed the curl line's address as a link the reader was given.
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
const { blocks } = await import('../app/src/components/blocks.ts');
const hrefs = (text) => linksIn(text).map((l) => l.href);

test('a ~~~ fence inside a quote is code, as the transcript draws it', () => {
  const reply = '> Try it:\n> ~~~sh\n> curl https://api.example.com/v1/items\n> ~~~\n\nDocs: https://example.com/docs';
  // The transcript: the quote holds a paragraph and a code block.
  const [quote] = blocks(reply);
  assert.equal(quote.kind, 'quote');
  assert.deepEqual(blocks(quote.text).map((b) => b.kind), ['p', 'pre']);
  assert.deepEqual(hrefs(reply), ['https://example.com/docs']);
});

test('a quoted fence with no closing line is code to the quote\'s end, not past it', () => {
  assert.deepEqual(hrefs('> ```sh\n> curl https://api.example.com/v1/items\n\nSee https://example.com/after'), ['https://example.com/after']);
  // The quote ends at the first line without a >: the line after it is prose again, a link there too.
  assert.deepEqual(hrefs('> ~~~\n> https://api.example.com/a\nhttps://example.com/after'), ['https://example.com/after']);
});

test('a fence in a quote in a quote is code too', () => {
  assert.deepEqual(hrefs('>> ~~~\n>> curl https://api.example.com/deep\n>> ~~~\n> and https://example.com/outer'), ['https://example.com/outer']);
  assert.deepEqual(hrefs('> > ~~~\n> > curl https://api.example.com/deep\n> > ~~~'), []);
});

test('control: a quote\'s words keep their links, and fences read as before', () => {
  assert.deepEqual(hrefs('> See **https://example.com/a** and [the docs](https://example.com/b).'), ['https://example.com/a', 'https://example.com/b']);
  assert.deepEqual(hrefs('> ```sh\n> curl https://api.example.com/v1/items\n> ```\n> then https://example.com/c'), ['https://example.com/c']);
  // Quote marks inside a top-level fence are code, fence lines and all.
  assert.deepEqual(hrefs('````md\n> ```\n> https://api.example.com/in\n> ```\n````\nhttps://example.com/d'), ['https://example.com/d']);
  assert.deepEqual(hrefs('~~~\ncurl https://x.example/a\n~~~\n`https://x.example/b` and https://example.com/e'), ['https://example.com/e']);
});

test('quotes nested far deeper than anyone writes are read without failing', () => {
  const deep = `${'>'.repeat(5000)} ~~~\n${'>'.repeat(5000)} https://example.com/deep`;
  assert.doesNotThrow(() => linksIn(deep));
});
