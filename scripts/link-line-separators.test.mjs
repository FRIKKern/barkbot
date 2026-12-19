// Library's name for a web link with no words (app/src/chat/links.ts) keeps a path's escapes when they
// decode to a hidden character. Before, that meant only controls and format characters (\p{Cc}\p{Cf}),
// so %E2%80%A8 and %E2%80%A9 decoded to U+2028 LINE SEPARATOR and U+2029 PARAGRAPH SEPARATOR: a line
// break in the middle of the name, which the Library row shows as a gap or a broken line. They are
// \p{Zl} and \p{Zp}, not \p{Cc}, so the check missed them. Now they keep their escapes too.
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
const only = (text) => {
  const links = linksIn(text);
  assert.equal(links.length, 1, `one link in ${JSON.stringify(text)}`);
  return links[0];
};

test('a path that decodes to a line or paragraph separator keeps its escapes', () => {
  assert.equal(only('https://example.com/a%E2%80%A8b').name, 'example.com/a%E2%80%A8b');
  assert.equal(only('https://example.com/a%E2%80%A9b').name, 'example.com/a%E2%80%A9b');
  assert.equal(only('<https://example.com/x%E2%80%A8y/z>').name, 'example.com/x%E2%80%A8y/z');
});

test('no name has a line break in it', () => {
  for (const text of ['https://example.com/a%E2%80%A8b', 'https://example.com/a%E2%80%A9b', 'https://example.com/a%0Ab']) {
    assert.doesNotMatch(only(text).name, /[\n\r\u2028\u2029]/u, text);
  }
});

test('control: a plain space and letters outside ASCII still read as written', () => {
  assert.equal(only('https://example.com/a%20b').name, 'example.com/a b');
  assert.equal(only('https://example.com/a%C2%A0b').name, 'example.com/a\u00a0b');
  assert.equal(only('https://no.wikipedia.org/wiki/Blåbær').name, 'no.wikipedia.org/wiki/Blåbær');
});
