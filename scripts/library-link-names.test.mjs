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
