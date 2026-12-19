// Library's name for a web link with no words of its own (app/src/chat/links.ts): its host and path.
// Before, the host was the URL parser's, a host outside ASCII in its xn-- form, so a reply linking
// https://blåbær.no/oppskrift listed "xn--blbr-roah.no/oppskrift", and Library's search (Details.tsx,
// matchWords over the name and the address) found nothing for "blåbær". The path was read as written
// already (library-link-names.test.mjs); now the host is too. The link itself still opens the xn-- address.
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

test('a bare link to a host with letters outside ASCII is named by those letters', () => {
  const link = only('See https://blåbær.no/oppskrift for more.');
  assert.equal(link.name, 'blåbær.no/oppskrift');
  assert.equal(link.href, 'https://xn--blbr-roah.no/oppskrift');
  assert.equal(only('<https://www.münchen.de/rathaus>').name, 'münchen.de/rathaus');
  assert.equal(only('[](https://例え.jp/)').name, '例え.jp');
});

test('Library search finds the link by the words of its host', () => {
  const link = only('See https://blåbær.no/oppskrift');
  assert.ok(matchWords('blåbær')([link.name, link.href]));
});

test('the host reads in lower case and composed, its port and sign-in as the parser keeps them', () => {
  assert.equal(only('https://ÆØÅ.no/x').name, 'æøå.no/x');
  assert.equal(only('https://blåbær.no/a').name, 'blåbær.no/a');
  assert.equal(only('https://user:pw@blåbær.no:8080/a').name, 'blåbær.no:8080/a');
  assert.equal(only('https://blåbær.no:443/a').name, 'blåbær.no/a');
});

test('a host written as xn--, or one that hides a character, keeps the parser form', () => {
  assert.equal(only('https://xn--blbr-roah.no/a').name, 'xn--blbr-roah.no/a');
  // A soft hyphen is dropped by the parser, so the written host would show a hidden character.
  assert.equal(only('https://blå­bær.no/a').name, 'xn--blbr-roah.no/a');
});

test('control: an ASCII host is named as before', () => {
  assert.equal(only('https://www.example.org/a/b/').name, 'example.org/a/b');
  assert.equal(only('https://Example.COM:8443/x').name, 'example.com:8443/x');
  assert.equal(only('[docs](https://blåbær.no/a)').name, 'docs');
});
