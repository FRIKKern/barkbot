// A heading whose last words are a link with "#" for its words, in the hover preview and notification
// (app/src/chat/previews.ts plainLine) and voice chat (app/src/chat/speak.ts plainWords). The transcript
// (components/blocks.ts CLOSING) takes a heading's closing run of # off the line as written, before it reads
// any link: "## See [#](https://example.com)" ends in ")", so there is no closing run and it reads "See #".
// Before, the plain words read the link first and then took the closing run: "See #" lost its "#" and
// previewed, and was said, as "See". A real closing run after the link still goes.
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

const { plainLine } = await import('../app/src/chat/previews.ts');
const { plainWords } = await import('../app/src/chat/speak.ts');
const both = (markdown, words) => {
  assert.equal(plainLine(markdown), words, `preview of ${JSON.stringify(markdown)}`);
  assert.equal(plainWords(markdown).replace(/\s+/g, ' '), words, `voice of ${JSON.stringify(markdown)}`);
};

test('a heading ending in a link whose words end in # keeps the #', () => {
  both('## See [#](https://example.com)', 'See #');
  both('# a [b #](x)', 'a b #');
  both('### Step [##](page)', 'Step ##');
});

test('a real closing run after the link still goes', () => {
  both('## See [#](https://example.com) ##', 'See #');
  both('## See [docs](page) ##', 'See docs');
  both('# [Setup ##](page) #', 'Setup ##');
});

test('in a reply, the heading keeps its link # and the lines after it read as before', () => {
  both(['## See [#](https://example.com)', '', 'Run it.'].join('\n'), 'See # Run it.');
  both(['## See [#](page)', 'Run it.'].join('\r\n'), 'See # Run it.');
});
