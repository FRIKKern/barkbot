// Voice chat says a bare address as "a link to <site>" (app/src/chat/speak.ts plainWords). An address that ends in
// a balanced (...) is one address, as the transcript links it (Transcript.tsx MARK) and Library lists it (links.ts):
// https://en.wikipedia.org/wiki/Foo_(bar). Before, the address could not end on its ), so the ) was left in the words:
// "Read https://en.wikipedia.org/wiki/Foo_(bar)." was said "Read a link to en.wikipedia.org).", a stray ")".
// A ) with no ( of its own in the address still closes the text around it: "(see https://example.com/a)".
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

test('an address ending in a balanced (...) is said whole, with no stray ")"', () => {
  const cases = [
    ['Read https://en.wikipedia.org/wiki/Foo_(bar).', 'Read a link to en.wikipedia.org.'],
    ['See https://en.wikipedia.org/wiki/Mercury_(planet) for more', 'See a link to en.wikipedia.org for more'],
    ['Try www.example.com/a_(b), then rest.', 'Try a link to example.com, then rest.'],
    ['Open <https://example.com/x_(y)> now', 'Open a link to example.com now'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

test('a ) with no ( of its own still closes the words around the address', () => {
  const cases = [
    ['(see https://example.com/a)', '(see a link to example.com)'],
    ['(see https://en.wikipedia.org/wiki/Foo_(bar))', '(see a link to en.wikipedia.org)'],
    ['Go https://example.com/a) now', 'Go a link to example.com) now'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

// Before, the voice's address ended only at white space, < > ` or an unpaired bracket, so the words right behind it were left
// out. The transcript's (its MARK; scripts/reply-address-ends.test.mjs) ends at these marks.
test('the words behind an address with only a dash, an ellipsis or a mark of another script between are said', () => {
  const cases = [
    ['Read https://example.com/docs\u2014read it first.', 'Read a link to example.com\u2014read it first.'],
    ['See https://example.com/a\u2026then stop', 'See a link to example.com\u2026then stop'],
    ['\u8bf7\u770bhttps://example.com/docs\uff0c\u7136\u540e\u91cd\u542f\u3002', '\u8bf7\u770ba link to example.com\uff0c\u7136\u540e\u91cd\u542f\u3002'],
    ['\u0627\u0642\u0631\u0623 https://example.com/a\u060c\u062b\u0645 \u0627\u0628\u062f\u0623', '\u0627\u0642\u0631\u0623 a link to example.com\u060c\u062b\u0645 \u0627\u0628\u062f\u0623'],
    ['\u201chttps://example.com/a\u201dis it', '\u201ca link to example.com\u201dis it'],
    // In <...> the address is all of it, as in the transcript.
    ['Open <https://example.com/a\u2014b> now', 'Open a link to example.com now'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

// Before, the closing marks went with the address and the opening ones were handed to the voice: "**a link to localhost".
test('bold or italic words that end in an address leave no marks', () => {
  const cases = [
    ['Open **http://localhost:3000** now.', 'Open a link to localhost now.'],
    ['**Run `npm start`, then https://example.com/a_b.** Done', 'Run npm start, then a link to example.com. Done'],
    ['*https://example.com/a*, then _see https://example.com/b_ too', 'a link to example.com, then see a link to example.com too'],
    ['- **Site:** **www.example.com**\n- **Next**', 'Site: a link to example.com\nNext'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

test('control: a star or _ of the address\'s own takes no words with it', () => {
  const cases = [
    ['Files: https://example.com/*.js and more', 'Files: a link to example.com and more'],
    ['See https://example.com/a_b_c and snake_case', 'See a link to example.com and snake_case'],
    ['2 * 3, www.example.com and 4 * 5', '2 * 3, a link to example.com and 4 * 5'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});

test('the addresses said before stay as they were', () => {
  const cases = [
    ['Go to HTTPS://WWW.Example.COM.', 'Go to a link to example.com.'],
    ['Go https://example.com?q=1', 'Go a link to example.com'],
    ['Read https://github.com/a/b/pull/1 first', 'Read a link to github.com first'],
    ['Is it https://example.com/a?', 'Is it a link to example.com?'],
  ];
  for (const [reply, said] of cases) assert.equal(plainWords(reply), said, reply);
});
