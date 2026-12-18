// Two lines the page cuts at 60 characters left part of an emoji at the cut. Before:
// - The working line's tool label (chat/useConversation.ts toolLabel) cut at 60 UTF-16 units, so a Bash
//   description with an emoji across the 60th kept the first half of its surrogate pair: a lone
//   surrogate, drawn as a replacement box.
// - Activity's Turns row (chat/turns.ts) cut a long message at 60 code points, so a flag across the
//   60th kept one regional indicator (a lone letter box) and a thumbs-up lost its skin tone.
// Both now cut by graphemes (chat/cut.ts), as a hover preview's line already does (chat/previews.ts).
// Node only: React and the server calls are stand-ins, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  react: 'export const useCallback = (f) => f, useEffect = () => {}, useRef = (v) => ({current: v}), useState = (v) => [v, () => {}];',
  './api': 'export const answerApproval = () => {}, answerQuestion = () => {}, sendMessage = () => {}, uploadAttachment = () => {};',
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return next(stub(STUBS[specifier]), context);
    // The app's own imports leave out .ts, as vite reads them.
    if (specifier.startsWith('./') && !/\.[a-z]+$/.test(specifier) && context.parentURL?.includes('/app/src/')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const { toolLabel } = await import('../app/src/chat/useConversation.ts');
const { turns } = await import('../app/src/chat/turns.ts');

const NO = '\u{1F1F3}\u{1F1F4}'; // the Norwegian flag: two regional indicators, one character to a reader
const THUMB = '\u{1F44D}\u{1F3FD}'; // thumbs up, medium skin tone
const ROCKET = '\u{1F680}'; // one code point, two UTF-16 units
const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const graphemes = (s) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);
const NOW = new Date('2026-12-18T12:00:00Z');
const words = (text) => turns([{ key: 'u1', role: 'user', text, at: '2026-12-18T09:00:00Z' }], [], NOW).shown[0].words;

test('a tool label with an emoji across the 60th unit keeps the emoji whole, never half a pair', () => {
  const label = toolLabel('Bash', { description: `${'a'.repeat(59)}${ROCKET} deploying the site` });
  assert.doesNotMatch(label, lone);
  assert.equal(label, `${'a'.repeat(59)}${ROCKET}`);
  const flag = toolLabel('Bash', { description: `${'b'.repeat(59)}${NO} and more` });
  assert.equal(flag, `${'b'.repeat(59)}${NO}`, 'a flag across the 60th stays a flag');
});

test('a Turns row cut at 60 keeps a flag and a skin tone whole', () => {
  const flag = words(`${'a'.repeat(59)}${NO} and more words here`);
  assert.equal(flag, `${'a'.repeat(59)}${NO}…`);
  assert.equal(graphemes(flag).at(-2), NO, 'not a lone regional indicator');
  const thumb = words(`${'b'.repeat(59)}${THUMB}xxxxx`);
  assert.equal(thumb, `${'b'.repeat(59)}${THUMB}…`, 'the skin tone stays on the thumb');
});

test('control: short lines come back whole, long plain lines cut at 60 as before', () => {
  assert.equal(toolLabel('Bash', { description: `ship it ${ROCKET}` }), `ship it ${ROCKET}`);
  assert.equal(toolLabel('Bash', { description: 'x'.repeat(80) }), 'x'.repeat(60));
  assert.equal(toolLabel('Read', { file_path: 'src/a.ts' }), 'Reading a.ts');
  assert.equal(words(`hello ${NO}`), `hello ${NO}`);
  assert.equal(words(`${'word '.repeat(20)}`), `${'word '.repeat(12).trimEnd()}…`);
  assert.equal(words('y'.repeat(60)), 'y'.repeat(60), 'exactly 60 is not cut');
});
