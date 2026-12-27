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
const { linksIn } = await import('../app/src/chat/links.ts');

test('one bracket level is part of the label in Library, previews and speech', () => {
  const url = 'https://example.com/a';
  for (const [label, words] of [['[1]', '[1]'], ['file [id]', 'file [id]'], ['`app/[id]/page.tsx`', 'app/[id]/page.tsx'], ['a\\]b', 'a]b']]) {
    const text = `[${label}](${url} "Read")`;
    assert.equal(plainLine(text), words);
    assert.equal(plainText(text), words);
    assert.equal(plainWords(text), words);
    assert.deepEqual(linksIn(text), [{ key: url, href: url, name: words }]);
  }
  assert.deepEqual(linksIn('`[name](https://example.com/in)` [`https://example.com/label`](https://example.com/a)').map((x) => x.href), [url]);
  assert.equal(linkWords('[[1]](a)[two](b)'), '[1]two');
  assert.equal(linkWords('[![a cat](cat.png)](page)'), 'a cat');
  assert.equal(linkWords('![](cat.png)'), '');
  assert.equal(linkWords('[outer [inner](a)](b)'), '[outer inner](b)');
  for (const text of ['[](page)', '[ ](page)', '[[1]]()', '[missing [id] rest]( )', '[x]](page)', '[[[1]]](page)', '[x\n[y]](page)']) {
    assert.equal(linkWords(text), text);
  }
  const many = '['.repeat(50000);
  const broken = many + 'bad] words https://example.com/b [good](https://example.com/a)';
  assert.equal(linkWords(broken), many + 'bad] words https://example.com/b good');
  assert.deepEqual(linksIn(broken).map((x) => x.href), ['https://example.com/b', url]);
});

test('Library makes its key from the corrected path, with query and fragment left intact', () => {
  const md = String.raw`[x](https://example.com/F_\(b\))`;
  const url = 'https://example.com/F_(b)';
  assert.deepEqual(linksIn(md), [{ key: url, href: url, name: 'x' }]);
  assert.equal(new URL(linksIn(md)[0].href).pathname, '/F_(b)');
  const suffix = String.raw`?q=\(q\)#\(f\)`;
  const raw = String.raw`https://example.com/F_\(b\)`;
  assert.equal(linksIn(`[x](${raw}${suffix})`)[0].href, new URL(url + suffix).href);
  for (const text of [raw, `<${raw}>`]) assert.equal(linksIn(text)[0].href, new URL(raw).href);
  for (const dest of ['javascript:alert(1)', 'data:text/plain,x', 'mailto:a@example.com', 'file:///a', '//host', './a']) {
    assert.deepEqual(linksIn(`[[1]](${dest})`), []);
  }
});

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
