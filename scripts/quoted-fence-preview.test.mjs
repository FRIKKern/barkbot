// A fenced code block inside a quote, in the hover preview and notification (app/src/chat/previews.ts plainLine).
// The transcript reads a quote's lines as a reply of their own (components/blocks.ts QUOTE), so "> ```js" opens
// a code block there, and Library's links leave a quoted fence out as code (links.ts unfenced). The preview took
// a fence only at a line's start: "> ```js" previewed its language word ("js const a = 1"), a quoted ~~~ fence
// its marks ("~~~sh npm test ~~~"), and the code's own marks were read as emphasis.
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
const lines = (...l) => l.join('\n');

test('a quoted ``` fence previews its code, not its language word', () => {
  assert.equal(plainLine(lines('> ```js', '> const a = 1', '> ```')), 'const a = 1');
  // The same as the fence outside a quote.
  assert.equal(plainLine(lines('```js', 'const a = 1', '```')), 'const a = 1');
});

test('a quoted ~~~ fence previews its code, not its marks', () => {
  assert.equal(plainLine(lines('> ~~~sh', '> npm `test`', '> ~~~')), 'npm `test`');
});

test("a quoted fence's code keeps its own marks, as an unquoted fence's does", () => {
  assert.equal(plainLine(lines('Try:', '> ```', '> x *y* z', '> ```', 'after')), 'Try: x *y* z after');
  assert.equal(plainLine(lines('```', 'x *y* z', '```')), 'x *y* z');
});

test('a fence in a quote in a quote loses both levels of > marks, and a deeper > stays code', () => {
  assert.equal(plainLine(lines('> > ```', '> > > kept', '> > ```')), '> kept');
  assert.equal(plainLine(lines('>> ```py', '>> print(1)', '>> ```')), 'print(1)');
});

test('a quoted fence with no closing line ends with the quote', () => {
  assert.equal(plainLine(lines('> ```', '> code *here*', 'Then **bold** words')), 'code *here* Then bold words');
});

test('a fence outside a quote keeps the > lines inside it as code', () => {
  assert.equal(plainLine(lines('```', '> > reply', '- item', '```')), '> > reply - item');
  assert.equal(plainLine(lines('```md', '> ```', '> x', '```')), '> ``` > x');
});

test('a quote with no fence in it reads as before', () => {
  assert.equal(plainLine(lines('> **note** this', '> > nested')), 'note this nested');
  assert.equal(plainLine('> use ```npm test``` here'), 'use npm test here');
});
