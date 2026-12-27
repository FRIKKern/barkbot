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
const { linksIn } = await import('../app/src/chat/links.ts');

test('speech and Library skip the whole script, then read the explanation', () => {
  const lines = ['```py', 'P = """', '    ```json', '    {}', '    ```', 'https://example.com/inside', '"""', '```', 'Done. https://example.com/out'];
  for (const text of [lines.join('\n'), lines.map((s) => '> ' + s).join('\r\n')]) {
    assert.deepEqual(linksIn(text).map((l) => l.href), ['https://example.com/out']);
    assert.equal(plainWords(text).split(/\s+/).join(' '), 'Python code block. Done. a link to example.com');
  }
  for (const pad of ['    ', '\t', ' \t']) {
    const open = ['~~~py', 'x', pad + '~~~', 'https://example.com/in'].join('\n');
    assert.equal(plainWords(open), 'Python code block.');
    assert.deepEqual(linksIn(open), []);
    const closed = open + '\n   ~~~~\n~~~\ny\n~~~\nhttps://example.com/out';
    assert.deepEqual(linksIn(closed).map((l) => l.href), ['https://example.com/out']);
    assert.equal(plainWords(closed).split(/\s+/).join(' '), 'Python code block. code block. a link to example.com');
  }
  const list = '1. Install:\n    ```sh\n    npm i\n    ```\nhttps://example.com/out';
  assert.deepEqual(linksIn(list).map((l) => l.href), ['https://example.com/out']);
  assert.ok(plainWords(list).includes('Shell code block.'));
});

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

// Three more, from review. Before:
// - A ~~~ fence closed on any later ~~~, even inside a line of its code or shorter than the fence it closes,
//   so the rest of the code was read aloud.
// - An address with an unbalanced ( read to its first ) across spaces and lines, so
//   "[a](https://x.com/a(b) important)" dropped " important".
// - A reply of many "[" with no "]" took time growing with its length squared (50,000 "[" took seconds).
test('a ~~~ fence closes only on a line of its own with at least as many ~', () => {
  const inLine = plainWords('~~~sh\necho "~~~" secret\nmore code\n~~~\nDone.');
  assert.equal(inLine, 'Shell code block.\n\nDone.');
  const longer = plainWords('~~~~python\nx = 1\n~~~\nsecret = 2\n~~~~\nDone.');
  assert.equal(longer, 'Python code block.\n\nDone.');
  // Longer closing marks, spaces after them and up to three before close it too.
  assert.equal(plainWords('~~~js\nlet a = 1\n  ~~~~~  \nDone.'), 'JavaScript code block.\n\nDone.');
  // A ~~~~ fence whose only ~~~ line is too short runs to the reply's end.
  assert.equal(plainWords('Here:\n~~~~\nx\n~~~'), 'Here:\n\ncode block.');
});

// From review: a ~~~ fence whose closing line ended in \r\n (a Windows line end) never closed,
// so the words after it were dropped.
test('a ~~~ fence with \\r\\n line ends closes and keeps the words after it', () => {
  const crlf = plainWords('~~~python\r\nx = 1\r\n~~~\r\nDone.');
  assert.match(crlf, /^Python code block\.\s+Done\.$/);
  assert.doesNotMatch(crlf, /x = 1|~/);
  assert.match(plainWords('Run:\r\n~~~~sh\r\necho hi\r\n  ~~~~~  \r\nok'), /^Run:\s+Shell code block\.\s+ok$/);
});

test('an unbalanced address never reads across white space', () => {
  for (const [reply, words] of [
    ['[a](https://x.com/a(b) important)', 'a important)'],
    ['[a](https://x.com/a(b)\nimportant)', 'a\nimportant)'],
    ['![a](https://x.com/a(b) important)', 'a important)'],
  ]) {
    assert.equal(plainText(reply), words, `notification words of ${reply}`);
    assert.equal(plainWords(reply), words, `speech of ${reply}`);
  }
  // No white space: still read to its first ), as before.
  assert.equal(plainWords('[a](https://x.com/a(b) c'), 'a c');
});

test('many "[" with no "]", or many half links, take linear time', () => {
  for (const reply of ['['.repeat(50000), '!['.repeat(25000), '[a]('.repeat(12500), '[a](x'.repeat(10000), '[a](x "'.repeat(7000), '[a](x(b)'.repeat(6000)]) {
    for (const f of [plainLine, plainText, plainWords]) {
      const started = performance.now();
      f(reply);
      const took = performance.now() - started;
      assert.ok(took < 100, `${f.name} of ${JSON.stringify(reply.slice(0, 8))}… (${reply.length} characters) took ${took.toFixed(1)} ms`);
    }
  }
});
