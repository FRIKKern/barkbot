// A quote's own marks in the hover preview and notification (app/src/chat/previews.ts plainLine) and
// voice chat (app/src/chat/speak.ts plainWords). The transcript reads a quote's lines as a reply of their
// own (components/blocks.ts QUOTE, Transcript.tsx Rich), so a list, a heading, a task or a quote inside a
// quote draws formatted. Before, both plain words took only the first ">" off a line and left the marks
// under it: "> - high tide" previewed, and was said, as "- high tide", "> ## Setup ##" as "## Setup ##",
// and "> > nested" or ">> nested" as "> nested". A ">" mid-line, an escaped "\>" and a "- >" item stay.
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
  assert.equal(plainWords(markdown).replace(/\s+/g, ' ').trim(), words, `voice of ${JSON.stringify(markdown)}`);
};

test('a list in a quote reads as its items, without the list marks', () => {
  both('> - high tide\n> - low tide', 'high tide low tide');
  both('> * one\n> + two', 'one two');
  both('> 1. Install\n> 2) Run', 'Install Run');
  both('>- tight', 'tight');
  both('>  - two spaces in', 'two spaces in');
});

test('a task, a heading and a heading\'s closing run in a quote read as words', () => {
  both('> - [ ] write the test\n> - [x] fix it', 'write the test fix it');
  both('> ## Setup', 'Setup');
  both('> ## Setup ##', 'Setup');
});

test('a quote in a quote reads as its words, at any depth', () => {
  both('> > nested', 'nested');
  both('>> nested', 'nested');
  both('> > > three deep', 'three deep');
  both('>>> three deep', 'three deep');
  both('> outer\n> > inner\n> - item', 'outer inner item');
  both('  > indented quote', 'indented quote');
});

test('a > that opens no quote stays words', () => {
  both('5 > 3, so it runs.', '5 > 3, so it runs.');
  both('\\> not a quote', '> not a quote');
  both('- > in a list item', '> in a list item');
  both('> keep **bold** and > this', 'keep bold and > this');
  // A quote line in a code block is code: the preview keeps it as written, voice chat says "code block".
  assert.equal(plainLine(['```', '> > reply', '- item', '```'].join('\n')), '> > reply - item');
  assert.equal(plainWords(['```md', '> - item', '```'].join('\n')), 'Markdown code block.');
});
