// Two edge cases in words the page cuts or reads from a reply or a tool call. Before:
// - The hover preview and desktop notification (app/src/chat/previews.ts plainText) turned a table's
//   pipes into spaces, but took any ``` or ~~~ line as a fence's end, whatever fence was open. So a ```
//   line inside a ~~~ fence "closed" it: the code after it lost its pipes, and a table after the
//   fence kept its | marks and its |---| rule. The transcript and voice chat (speak.ts, #1071) close a
//   fence only on a line of its own with at least as many of the same mark.
// - An ask from a tool with no words of its own (useConversation.ts inputOf: an app's tool) showed its
//   input cut at 2000 UTF-16 units, so an emoji across the 2000th left half its pair, a replacement
//   box. It is now cut by graphemes, as the tool label is (chat/cut.ts).
// Node only: React, Barkpark and Start are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  react: 'export const useCallback = (f) => f, useEffect = () => {}, useRef = (v) => ({current: v}), useState = (v) => [v, () => {}];',
  './api': 'export const answerApproval = () => {}, answerQuestion = () => {}, sendMessage = () => {}, uploadAttachment = () => {};',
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
const { askOf } = await import('../app/src/chat/useConversation.ts');

const ROCKET = '\u{1F680}'; // one code point, two UTF-16 units
const NO = '\u{1F1F3}\u{1F1F4}'; // the Norwegian flag: two regional indicators, one character to a reader
const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

test('a ``` line inside a ~~~ fence does not end it: the table after the fence reads as its words', () => {
  const reply = 'To open a code block, type:\n~~~\n```\n~~~\nSizes:\n| Name | Size |\n|---|---|\n| a | 1 |';
  const text = plainText(reply);
  assert.doesNotMatch(text, /\|/, 'no table pipe or rule is left');
  assert.match(plainLine(reply), /Sizes: Name Size a 1$/);
});

test('a ~~~ line inside a ~~~~ fence is code: a table in the code keeps its pipes', () => {
  const reply = 'Paste this:\n~~~~md\n~~~\n| a | b |\n|---|---|\n~~~~';
  // The ~~~ line is code too, so it stays (scripts/preview-fence-code-lines.test.mjs).
  assert.equal(plainLine(reply), 'Paste this: ~~~ | a | b | |---|---|');
});

test('control: tables, and tables inside a plain ``` or ~~~ fence, read as before', () => {
  assert.equal(plainLine('| Name | Size |\n|---|---|\n| a | 1 |'), 'Name Size a 1');
  assert.equal(plainLine('```\n| a | b |\n|---|---|\n```\n| c | d |\n|---|---|'), '| a | b | |---|---| c d');
  assert.equal(plainLine('~~~\n| a | b |\n|---|---|\n~~~\n| c | d |\n|---|---|'), '| a | b | |---|---| c d');
  // A fence the reply never closes keeps its code to the end.
  assert.equal(plainLine('```\n| a | b |\n|---|---|'), '| a | b | |---|---|');
  // Longer closing marks, and spaces around them, close it too; a \r\n line end does as \n does.
  assert.equal(plainLine('~~~\nx\n  ~~~~~  \n| c | d |\n|---|---|'), 'x c d');
  assert.equal(plainLine('```\r\nx\r\n```\r\n| c | d |\r\n|---|---|'), 'x c d');
});

test('an app tool ask cut at 2000 keeps an emoji whole, never half a pair', () => {
  // "text: \"" is 7 units, so the rocket sits across the 2000th unit.
  const detail = askOf('a1', 'mcp__slack__send_message', { text: `${'a'.repeat(1992)}${ROCKET} and more` }).detail;
  assert.doesNotMatch(detail, lone);
  assert.equal(detail, `text: "${'a'.repeat(1992)}${ROCKET}`);
  const flag = askOf('a2', 'mcp__slack__send_message', { text: `${'b'.repeat(1992)}${NO} and more` }).detail;
  assert.equal(flag, `text: "${'b'.repeat(1992)}${NO}`, 'a flag across the 2000th stays a flag');
});

test('control: a short or plain long app tool input reads as before', () => {
  assert.equal(askOf('a3', 'mcp__slack__send_message', { channel: 'ops', text: `hi ${ROCKET}` }).detail, `channel: "ops"\ntext: "hi ${ROCKET}"`);
  const long = askOf('a4', 'mcp__slack__send_message', { text: 'x'.repeat(3000) }).detail;
  assert.equal(long, `text: "${'x'.repeat(1993)}`);
  assert.equal(long.length, 2000);
  assert.equal(askOf('a5', 'mcp__slack__send_message', {}).detail, null);
});
