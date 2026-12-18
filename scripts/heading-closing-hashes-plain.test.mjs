// A heading's closing run of # in the hover preview and notification (app/src/chat/previews.ts plainLine)
// and voice chat (app/src/chat/speak.ts plainWords). CommonMark, as the transcript reads it since
// blocks.ts CLOSING: "## Setup ##" is a level-2 heading reading "Setup", and "### ###" is an empty one.
// Before, both plain words kept the run: a reply opening "## Setup ##" previewed, and was said, as
// "Setup ##". A # with no space before it ("# C#"), an escaped "\###" and a # mid-heading stay words.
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

test('a closing run of # after a space or tab is not the heading\'s words', () => {
  both('## Setup ##', 'Setup');
  both('# foo #', 'foo');
  both('### foo ###   ', 'foo');
  both('## foo #####', 'foo');
  both('#### Setup steps \t##', 'Setup steps');
  both('# foo # bar #', 'foo # bar');
});

test('a heading of only a closing run is empty', () => {
  both('### ###', '');
  both('## #\nRun it.', 'Run it.');
});

test('a # with no space before it, an escaped one, or one mid-heading stays words', () => {
  both('# C#', 'C#');
  both('# foo#', 'foo#');
  both('### foo \\###', 'foo ###');
  both('## Issue #42', 'Issue #42');
  both('# #tag', '#tag');
  both('# foo # bar', 'foo # bar');
});

test('in a reply, each heading loses its closing run, \\r\\n line ends too, and other lines keep theirs', () => {
  both(['## Setup ##', '', 'Run it.', '', '### Then ###', 'Ship it #'].join('\n'), 'Setup Run it. Then Ship it #');
  both(['## Setup ##', 'Run it.'].join('\r\n'), 'Setup Run it.');
  // A heading line in a code block is code: the preview keeps it as written, voice chat says "code block".
  assert.equal(plainLine(['```sh', 'echo hi ##', '```'].join('\n')), 'echo hi ##');
  assert.equal(plainWords(['```md', '## Setup ##', '```'].join('\n')), 'Markdown code block.');
});
