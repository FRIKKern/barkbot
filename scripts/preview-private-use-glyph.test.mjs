// The hover preview and desktop notification (app/src/chat/previews.ts plainText) keep a private-use
// character a message holds, such as U+F8F0 (an icon font's glyph, as a terminal prompt carries). plainText
// stands each fenced code line in as a private-use mark while it takes the marks off the words around it,
// and gives the code back at its end. Before, that mark was U+F8F0 alone, and every U+F8F0 took the next
// code line in turn: "icon  here" previewed "icon undefined here", and one before a fence took that
// fence's code, which then showed in the wrong place and left "undefined" where it stood.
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

const GLYPH = '';

test('a U+F8F0 in a message with no code stays itself, never "undefined"', () => {
  assert.equal(plainLine(`icon ${GLYPH} here`), `icon ${GLYPH} here`);
  assert.equal(plainLine(`**${GLYPH} main**`), `${GLYPH} main`);
});

test('a U+F8F0 before a fence keeps its place, and the fence keeps its code', () => {
  const reply = `Prompt ${GLYPH} ready\n\`\`\`\nnpm test\n\`\`\``;
  assert.equal(plainText(reply), `Prompt ${GLYPH} ready\n\nnpm test\n`);
  assert.equal(plainLine(reply), `Prompt ${GLYPH} ready npm test`);
});

test('U+F8F0 in a table cell, a quote and a code line: each where it was written', () => {
  const reply = `| a | b |\n|---|---|\n| ${GLYPH} | x |\n> quoted ${GLYPH}\n~~~\n${GLYPH} code\n~~~`;
  assert.equal(plainLine(reply), `a b ${GLYPH} x quoted ${GLYPH} ${GLYPH} code`);
});

test('text that looks like the stand-in itself is read as written, and code around it is not moved', () => {
  const lookalike = `${GLYPH}0`;
  const reply = `${lookalike} first\n\`\`\`\nsecond\n\`\`\``;
  assert.equal(plainLine(reply), `${lookalike} first second`);
});

test('a U+F8F0 inside a link\'s address leaves with the address, and the code after it stays its own', () => {
  const reply = `[docs](https://example.com/${GLYPH}) here\n\`\`\`\none\ntwo\n\`\`\``;
  assert.equal(plainLine(reply), 'docs here one two');
});
