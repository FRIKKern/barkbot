// Two edge cases in the plain words made from a reply, for the hover preview and desktop notification
// (app/src/chat/previews.ts plainText) and for voice chat (app/src/chat/speak.ts plainWords). Before:
// - A [words](address) or ![words](address) whose address holds a balanced (...), as Wikipedia's do,
//   ended at the address's first ), so "See [the page](https://en.wikipedia.org/wiki/Foo_(bar)) now."
//   previewed and was spoken as "See the page) now." The transcript already reads the whole address
//   (components/Transcript.tsx MD_LINK); both now share chat/link-address.ts.
// - Voice chat took only ``` as a code fence, so a ~~~python block was read aloud mark by mark
//   ("~python print(1) ~") where the same ```python block says "Python code block". The transcript and
//   the hover preview already take ~~~ as a fence.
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

const { plainLine, plainText } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');

test('a link or picture whose address holds a balanced (...) leaves no ")" in the preview or in speech', () => {
  const cases = [
    ['See [the page](https://en.wikipedia.org/wiki/Foo_(bar)) now.', 'See the page now.'],
    ['Read [it](https://en.wikipedia.org/wiki/Foo_(bar) "Foo (bar)") first.', 'Read it first.'],
    ['![a cat](https://example.com/cat_(1).png) here', 'a cat here'],
    ['[one](https://x.com/A_(b)) and [two](https://x.com/C_(d)).', 'one and two.'],
  ];
  for (const [reply, words] of cases) {
    assert.equal(plainLine(reply), words, `preview of ${reply}`);
    assert.equal(plainText(reply), words, `notification words of ${reply}`);
    assert.equal(plainWords(reply), words, `speech of ${reply}`);
  }
});

test('control: a plain link, a picture and an address with an unbalanced ( read as before', () => {
  assert.equal(plainLine('Read [the notes](https://example.com/notes).'), 'Read the notes.');
  assert.equal(plainWords('Read [the notes](https://example.com/notes).'), 'Read the notes.');
  assert.equal(plainLine('![chart](https://example.com/c.png) above'), 'chart above');
  assert.equal(plainWords('![chart](https://example.com/c.png) above'), 'chart above');
  // An unbalanced ( keeps the old reading: the link ends at its first ).
  assert.equal(plainLine('[a](https://x.com/a(b) c'), 'a c');
  assert.equal(plainWords('[a](https://x.com/a(b) c'), 'a c');
  // Words in brackets with no address stay as they are.
  assert.equal(plainLine('[draft] (see below)'), '[draft] (see below)');
});

test('voice chat reads a ~~~ fence as a code block, by its language, as it reads a ``` one', () => {
  const ticks = plainWords('Run this:\n\n```python\nprint(1)\n```\n\nDone.');
  const tildes = plainWords('Run this:\n\n~~~python\nprint(1)\n~~~\n\nDone.');
  assert.equal(tildes, ticks);
  assert.match(tildes, /Python code block\./);
  assert.doesNotMatch(tildes, /~|print\(1\)/);
  // A bare ~~~ fence, and one the reply never closes.
  assert.equal(plainWords('~~~\nrm -rf build\n~~~'), 'code block.');
  assert.equal(plainWords('Here:\n~~~sh\necho hi'), plainWords('Here:\n```sh\necho hi'));
  assert.match(plainWords('Here:\n~~~sh\necho hi'), /Shell code block\.$/);
  // An indented fence (up to three spaces) is a fence too.
  assert.doesNotMatch(plainWords('Steps:\n   ~~~js\nlet a = 1\n   ~~~\nend'), /~|let a/);
});

test('control: ~~strikethrough~~ and a ~~~ inside a line are not fences', () => {
  assert.equal(plainWords('That is ~~wrong~~ right.'), 'That is wrong right.');
  assert.equal(plainWords('a ~~~ b'), 'a ~~~ b');
  assert.equal(plainWords('```js\nconst a = "~~~"\n```\nok'), 'JavaScript code block.\n\nok');
});
