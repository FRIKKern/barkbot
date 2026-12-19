// Voice chat says a bare address as "a link to <site>" (app/src/chat/speak.ts plainWords). The site was cut at
// the first : / ? # after the scheme, so three kinds of address were said wrong:
// - an IPv6 host, http://[::1]:3000/app, was "a link to [";
// - a sign-in before the host, https://bob:pw@example.com/x, was "a link to bob" (the user name, not the site),
//   and https://bob@example.com/x was "a link to bob@example.com";
// - a backslash after the host, https://example.com\docs, was kept: "a link to example.com\docs", though a
//   browser reads it as / and opens example.com.
// Now the site is the host a browser opens, without its sign-in, port or brackets.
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

const { plainWords } = await import('../app/src/chat/speak.ts');

test('an IPv6 host is said as its address, not as "["', () => {
  assert.equal(plainWords('See http://[::1]:3000/app for it.'), 'See a link to ::1 for it.');
  assert.equal(plainWords('Open https://[2001:db8::7]/status now'), 'Open a link to 2001:db8::7 now');
});

test('a sign-in before the host is left out: the site is said, never the user name', () => {
  assert.equal(plainWords('Open https://bob:pw@example.com/x now'), 'Open a link to example.com now');
  assert.equal(plainWords('Open https://bob@www.Example.com/x now'), 'Open a link to example.com now');
  assert.equal(plainWords('Open <https://bob@example.org:8443/x>'), 'Open a link to example.org');
});

test('a backslash ends the host, as a browser reads it', () => {
  assert.equal(plainWords('Visit https://example.com\\docs today'), 'Visit a link to example.com today');
});

test('the sites said before stay as they were', () => {
  const cases = [
    ['Go to HTTPS://WWW.Example.COM.', 'Go to a link to example.com.'],
    ['Try http://192.168.1.4:8080/ now', 'Try a link to 192.168.1.4 now'],
    ['Go www.example.com/a.', 'Go a link to example.com.'],
    ['Go https://example.com?q=1', 'Go a link to example.com'],
    ['Go <https://example.com/x#top>', 'Go a link to example.com'],
    ['Read https://github.com/a/b/pull/1 first', 'Read a link to github.com first'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});
