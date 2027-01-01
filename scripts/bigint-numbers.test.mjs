// A reply's TypeScript or JavaScript code block colours a BigInt literal as a number whatever its base
// (components/highlight.ts). Before, only a decimal one did: 255n was coloured, but 0xFFn, 0b1010n and
// 0o17n were left plain, since the hex, binary and octal branch took no n before its word boundary.
// Node only: React is a stand-in, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const react = 'export const createElement = (type, props, text) => ({type, className: props.className, text})';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'react') return next(`data:text/javascript,${encodeURIComponent(react)}`, context);
    return next(specifier, context);
  },
});

const { highlight } = await import('../app/src/components/highlight.ts');

const numbers = (text, lang) => {
  const out = highlight(text, lang);
  return Array.isArray(out) ? out.filter((p) => typeof p !== 'string' && p.className === 'tok-num').map((p) => p.text) : [];
};

test('a hex, binary or octal BigInt is coloured as a number, as a decimal one is', () => {
  for (const lang of ['ts', 'js', 'tsx']) {
    assert.deepEqual(numbers('const mask = 0xFFn', lang), ['0xFFn']);
    assert.deepEqual(numbers('const bits = 0b1010n', lang), ['0b1010n']);
    assert.deepEqual(numbers('const mode = 0o17n', lang), ['0o17n']);
    assert.deepEqual(numbers('const big = 0XDEAD_BEEFn', lang), ['0XDEAD_BEEFn']);
  }
  assert.deepEqual(highlight('x = 0xffn;', 'ts'), ['x = ', { type: 'span', className: 'tok-num', text: '0xffn' }, ';']);
});

test('control: decimal BigInts and plain hex numbers stay as they were', () => {
  assert.deepEqual(numbers('const a = 255n, b = 0xFF, c = 1e5', 'ts'), ['255n', '0xFF', '1e5']);
  // A hex number glued to a word is not a number: it stays plain, n or not.
  assert.deepEqual(numbers('const d = 0xFFnope', 'ts'), []);
  // Python has no BigInt suffix: its hex number is coloured, and an n after it is no part of it.
  assert.deepEqual(numbers('x = 0xFF', 'py'), ['0xFF']);
  assert.deepEqual(numbers('x = 0xFFn', 'py'), []);
});

test('control: the text is kept as written', () => {
  const text = 'const big = 0xFFn + 0b1n + 0o7n + 12n';
  const out = highlight(text, 'ts');
  assert.equal(out.map((p) => (typeof p === 'string' ? p : p.text)).join(''), text);
});

test('an escaped slash in a JS or TS pattern does not turn the following code into a comment', () => {
  for (const lang of ['js', 'ts']) {
    for (const [pattern, comment] of [[String.raw`/^https?:\/\//`, '// web'], [String.raw`/^\/*home/`, '/* home */']]) {
      const text = `if (${pattern}.test(url)) return 1n ${comment}`;
      const out = highlight(text, lang);
      assert.equal(out.map((p) => typeof p === 'string' ? p : p.text).join(''), text);
      assert.deepEqual(out.filter((p) => typeof p !== 'string').map((p) => [p.className, p.text]),
        [['tok-kw', 'if'], ['tok-kw', 'return'], ['tok-num', '1n'], ['tok-com', comment]]);
    }
  }
});
