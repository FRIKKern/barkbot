// Two marks the transcript shows as written, which the plain words of a reply read as a link: the hover
// preview and desktop notification (app/src/chat/previews.ts plainText) and voice chat
// (app/src/chat/speak.ts plainWords), both through app/src/chat/link-address.ts linkWords. Before:
// - A link with no address, "See [the docs]() first.", previewed and was spoken as "See the docs first."
//   The transcript (components/Transcript.tsx MARK and MD_LINK) takes an address of one character or
//   more, so it shows "[the docs]()" as typed.
// - Link words across a line break, "[read\nmore](https://example.com/page)", previewed and were spoken
//   as "read more", the address gone. The transcript's link words hold no line break, so it shows the
//   brackets and the address as a link of its own: voice chat now says "a link to example.com" for it.
// A plain link, a picture and a link on the line after another read as before (the controls).
// Node only: Barkpark and Start are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  '@tanstack/react-start': 'export const createServerFn = () => ({ validator() { return this; }, handler(f) { return f; } });',
  '../server/barkpark': 'export const bp = () => { throw new Error("no Barkpark here"); };',
  '../server/own-session': 'export const requireOwnSessionFn = () => {};',
};
const source = new URL('../app/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return next(stub(STUBS[specifier]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { linkWords } = await import('../app/src/chat/link-address.ts');
const { plainLine, plainText } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');

test('a link or picture with no address keeps its brackets, as the transcript shows it', () => {
  const cases = [
    ['See [the docs]() first.', 'See [the docs]() first.'],
    ['![chart]() above', '![chart]() above'],
    ['[one]() and [two](https://example.com/two).', '[one]() and two.'],
  ];
  for (const [reply, words] of cases) {
    assert.equal(linkWords(reply), words, `link words of ${reply}`);
    assert.equal(plainLine(reply), words, `preview of ${reply}`);
    assert.equal(plainText(reply), words, `notification words of ${reply}`);
    assert.equal(plainWords(reply), words, `speech of ${reply}`);
  }
});

test('link words across a line break are no link: the address stays, as the transcript shows it', () => {
  const reply = 'Then [read\nmore](https://example.com/page) here.';
  assert.equal(linkWords(reply), reply);
  assert.equal(plainText(reply), reply);
  assert.equal(plainLine(reply), 'Then [read more](https://example.com/page) here.');
  assert.match(plainWords(reply), /a link to example\.com/);
  // A picture's words too.
  assert.equal(linkWords('![a\ncat](https://example.com/cat.png)'), '![a\ncat](https://example.com/cat.png)');
});

test('control: a plain link, a picture and a link on the next line read as their words', () => {
  assert.equal(linkWords('Read [the notes](https://example.com/notes).'), 'Read the notes.');
  assert.equal(plainLine('Read [the notes](https://example.com/notes).'), 'Read the notes.');
  assert.equal(plainWords('Read [the notes](https://example.com/notes).'), 'Read the notes.');
  assert.equal(linkWords('![chart](https://example.com/c.png) above'), 'chart above');
  assert.equal(linkWords('first line\n[the notes](https://example.com/n) after'), 'first line\nthe notes after');
  assert.equal(plainText('first line\n[the notes](https://example.com/n) after'), 'first line\nthe notes after');
  // An address of () alone is one the transcript takes, so it stays a link.
  assert.equal(linkWords('[a](()) b'), 'a b');
  // Words that end at a line break, then a link on the next line: only the link is read as words.
  assert.equal(linkWords('[draft\n[the notes](https://example.com/n)'), '[draft\nthe notes');
});
