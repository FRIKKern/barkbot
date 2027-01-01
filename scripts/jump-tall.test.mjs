// Where Show in conversation and a Turns row bring a message (app/src/components/reveal.ts): to the middle, and one higher than its
// room to its start, right under the header (60), or under Find's bar (100) while that is open, as far as the scroll allows. Sent with
// pictures or files its words have a row of their own under them (Transcript.tsx), and the two rows count as one. The page's own reveal.ts and
// oneMessage.ts on a conversation of numbers: no browser. In one, on the live page: scripts/lib/far-transcript-jump.mjs.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';

// What node has of these three (nothing, today) is put back after the last test: reveal.ts asks for them for as long as one runs.
const had = ['Element', 'HTMLElement', 'Range'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
after(() => { for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
globalThis.Element ??= class {};
globalThis.HTMLElement ??= class extends globalThis.Element {};
globalThis.Range ??= class {};
const hooks = registerHooks({ resolve: (name, context, next) => next(name === './oneMessage' ? './oneMessage.ts' : name, context) });
const { centerInTranscript, inSight, showRow } = await import('../app/src/components/reveal.ts').finally(() => hooks.deregister());

// The conversation has 76 of its own above the first message and 52 below the last.
const HIGH = 700, ABOVE = 76, BELOW = 52;
// The rows as Transcript.tsx draws them: only the first row of a message has its key.
const ROWS = {
  message: ['.turn', '[data-key]'], pictures: ['.turn', '.turn-attached', '[data-key]'], words: ['.turn'], question: ['.turn', '.turn-card', '.turn-ask'],
};
class Row extends globalThis.HTMLElement {
  dataset = {}; focused = 0;
  constructor(kind = 'message', key = 'seq-0') { super(); this.has = ROWS[kind]; if (this.has.includes('[data-key]')) this.dataset.key = key; }
  matches(q) {
    const parts = q.match(/\.[\w-]+|\[data-key\]/g) ?? [];
    assert.equal(parts.join(''), q, 'a selector the rows here can answer');
    return parts.every((part) => this.has.includes(part));
  }
  hasAttribute() { return true; }
  focus() { this.focused++; }
  closest(q) { return q === '.turn' ? this : null; }
}

/** A conversation `high` high of messages this tall, `at` scrolled. `lines`: where the lines over the message box begin, when any lie
 *  there; `find`: its bar is open; `still`: reduced motion; `drawn`: the heights once the conversation has moved, when the first are guesses;
 *  `as`: which rows are not a message of words alone. */
function conversation(t, { heights, at, high = HIGH, lines, find = false, still = true, drawn, as = {} }) {
  let now = performance.now(), queue = [], tall = [...heights];
  const was = Object.fromEntries(['document', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  t.after(() => { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
  t.mock.timers.enable({ apis: ['setTimeout'] }); // the outline's 1.5 s
  Object.assign(globalThis, {
    document: { activeElement: null }, matchMedia: () => ({ matches: still }),
    requestAnimationFrame: (f) => queue.push(f), cancelAnimationFrame: (id) => { queue[id - 1] = null; },
  });
  const whole = () => ABOVE + tall.reduce((a, b) => a + b, 0) + BELOW, startOf = (row) => ABOVE + tall.slice(0, row).reduce((a, b) => a + b, 0);
  let top = at === 'end' ? whole() - high : at;
  const made = [], over = { getBoundingClientRect: () => ({ top: lines, height: high - lines }), parentElement: { previousElementSibling: { matches: () => true } } };
  const box = Object.assign(new EventTarget(), {
    isConnected: true, clientHeight: high, clientWidth: 632, contains: () => true, getBoundingClientRect: () => ({ top: 0, bottom: high }),
    parentElement: { children: find ? [{ matches: (q) => q === '.find-bar' }] : [] },
    closest: () => ({ querySelector: () => (lines === undefined ? null : over) }),
    scrollTo(to) { made.push(to.behavior); top = Math.max(0, Math.min(to.top, whole() - high)); if (drawn) tall = [...drawn]; },
  });
  Object.defineProperties(box, { scrollTop: { get: () => top }, scrollHeight: { get: whole } });
  const rect = (from, height) => ({ top: from - top, bottom: from - top + height, height });
  const rows = heights.map((_, i) => Object.assign(new Row(as[i], `seq-${i}`), { getBoundingClientRect: () => rect(startOf(i), tall[i]) }));
  rows.forEach((row, i) => Object.assign(row, { previousElementSibling: rows[i - 1] ?? null, nextElementSibling: rows[i + 1] ?? null }));
  const row = (i) => rows[i];
  // Something of Find's, 20 high and `into` down in message i: a Range, or the mark it puts there where the browser has no highlights.
  const match = (i, into, mark) => Object.assign(mark ? Object.assign(new Row(), { matches: (q) => q === 'mark' }) : new globalThis.Range(), { commonAncestorContainer: {}, getBoundingClientRect: () => rect(startOf(i) + into, 20) });
  /** Begins a jump, and goes on a frame at a time till reveal.ts says it is over: one that never is, is a red. */
  const go = (begin) => {
    let ended = 0;
    begin(() => ended++);
    now = performance.now(); // the frames come after the press, however long the machine took to get to it
    for (let n = 0; n < 200 && !ended; n++) { now += 16; for (const f of queue.splice(0)) f?.(now); }
    assert.equal(ended, 1, 'the jump came to its end');
    assert.ok(made.length > 0, 'and it moved the conversation');
  };
  return { box, row, match, go, made };
}

/** Shows message `i`, which must not stand at `want` from before, and answers where its top is then. */
function shown(t, i, want, given) {
  const c = conversation(t, given), row = c.row(i);
  assert.ok(Math.abs(row.getBoundingClientRect().top - want) > 1, 'control: it does not stand there already');
  c.go((over) => showRow(c.box, row, over));
  assert.equal(row.focused, 1, 'it has the focus');
  assert.equal(c.made[0], given.still === false ? 'smooth' : 'instant');
  return row.getBoundingClientRect().top;
}

for (const [what, i, want, given] of [
  ['one from above', 1, 60, { heights: [900, 1500, 900], at: 0 }],
  ['one from below', 1, 60, { heights: [900, 1500, 900], at: 'end' }],
  ['one with a smooth scroll', 1, 60, { heights: [900, 1500, 900], at: 'end', still: false }],
  ['the first of all', 0, 60, { heights: [1500, 900], at: 'end' }],
  ['the newest, from its own end', 1, 60, { heights: [900, 1500], at: 'end' }],
  ['one a single pixel higher than the room', 1, 60, { heights: [900, 637, 900], at: 0 }],
  ['one that fits the window, but not over the lines on the message box', 1, 60, { heights: [900, 620, 900], at: 0, lines: 500 }],
  ['one with Find open, under its bar', 1, 100, { heights: [900, 1500, 900], at: 0, find: true }],
  ['one whose height was a guess till it was drawn, and the one above it too', 1, 60, { heights: [36, 36, 36, 2000], at: 'end', drawn: [600, 1500, 36, 2000] }],
]) test(`a message higher than its room shows its start: ${what}`, (t) => { assert.equal(shown(t, i, want, given), want); });

for (const [what, want, given] of [
  ['a short one goes to the middle', 300, { heights: [900, 100, 900], at: 0 }],
  ['… also with a smooth scroll', 300, { heights: [900, 100, 900], at: 'end', still: false }],
  ['the highest that fits stands where the middle puts it', 32, { heights: [900, 636, 900], at: 0 }],
  ['… and with Find open', 52, { heights: [900, 596, 900], at: 0, find: true }],
  ['with lines that reach the middle a short one stands 4 over them', 196, { heights: [900, 100, 900], at: 0, lines: 300 }],
]) test(`control, as before: a message with room for it. ${what}`, (t) => { assert.equal(shown(t, 1, want, given), want); });

test('showing a second message moves the outline and gives it the full time', (t) => {
  const c = conversation(t, { heights: [900, 40, 40, 900], at: 'end', still: false });
  const marked = () => [1, 2].filter((i) => 'revealed' in c.row(i).dataset);
  c.go((over) => showRow(c.box, c.row(1), over));
  assert.deepEqual(marked(), [1]);
  t.mock.timers.tick(500);
  c.go((over) => showRow(c.box, c.row(2), over));
  assert.deepEqual(marked(), [2]);
  t.mock.timers.tick(1000);
  assert.deepEqual(marked(), [2], 'the first deadline does not clear the new outline');
  t.mock.timers.tick(500);
  assert.deepEqual(marked(), []);
});

// Row 1 is a picture 182 high with 2 above and below it, and row 2 its words. Alone it has room in each of these.
const SENT = { 1: 'pictures', 2: 'words' };
for (const [what, want, given] of [
  ['a long text in a low conversation', 60, { heights: [900, 186, 400, 900], at: 0, high: 250 }],
  ['… from below', 60, { heights: [900, 186, 400, 900], at: 'end', high: 250 }],
  ['… with a smooth scroll', 60, { heights: [900, 186, 400, 900], at: 'end', high: 250, still: false }],
  ['… the newest, from its own end', 60, { heights: [900, 186, 400], at: 'end', high: 250 }],
  ['a text that makes the two a single pixel higher than the room', 60, { heights: [900, 186, 37, 900], at: 0, high: 286 }],
  ['a long text in a high conversation', 60, { heights: [900, 186, 1500, 900], at: 0 }],
  ['a text that fits the window, but not over the lines on the message box', 60, { heights: [900, 186, 400, 900], at: 0, lines: 300 }],
  ['a long text with Find open, under its bar', 100, { heights: [900, 186, 400, 900], at: 0, high: 290, find: true }],
  ['a text whose height was a guess till it was drawn', 60, { heights: [900, 186, 36, 900], at: 0, high: 330, drawn: [900, 186, 400, 900] }],
]) test(`a picture and its words, together higher than their room, show the picture's top: ${what}`, (t) => { assert.equal(shown(t, 1, want, { ...given, as: SENT }), want); });

for (const [what, want, given] of [
  ['with a short text, and just room for the two', 50, { heights: [900, 186, 36, 900], at: 0, high: 286, as: SENT }],
  ['with a short text in a high conversation', 257, { heights: [900, 186, 36, 900], at: 0, as: SENT }],
  ['with a short text, and lines that reach the middle: the picture stands 4 over them', 110, { heights: [900, 186, 40, 900], at: 0, lines: 300, as: SENT }],
  ['without words, with just room for it', 32, { heights: [900, 186, 900], at: 0, high: 250, as: { 1: 'pictures' } }],
  ['without words: a long message under it is another one', 257, { heights: [900, 186, 1500], at: 0, as: { 1: 'pictures' } }],
  ['without words: a high question that waits under it is no part of it', 257, { heights: [900, 186, 1500], at: 0, as: { 1: 'pictures', 2: 'question' } }],
]) test(`control, as before: a picture ${what}`, (t) => { assert.equal(shown(t, 1, want, given), want); });

for (const mark of [false, true]) for (const [what, want, given] of [
  ['far down in a message higher than the window goes to the middle', 340, { heights: [900, 1500, 900], at: 0, find: true }],
  ['in a window with less room than a line under the bar goes to the middle too', 50, { heights: [900, 1500, 900], at: 0, find: true, high: 120 }],
]) test(`control, as before: Find's match (${mark ? 'a mark' : 'a Range'}) ${what}`, (t) => {
  const c = conversation(t, given), match = c.match(1, 1200, mark);
  assert.ok(Math.abs(match.getBoundingClientRect().top - want) > 1, 'control: it does not stand there already');
  c.go((over) => centerInTranscript(c.box, match, false, undefined, over));
  assert.equal(match.getBoundingClientRect().top, want);
});

for (const mark of [false, true]) test(`Find keeps the only match (${mark ? 'mark' : 'Range'}) clear of the remaining away card`, (t) => {
  const c = conversation(t, { heights: [1500], at: 0, high: 380, find: true });
  const card = { left: 104, right: 504, top: 104, bottom: 238 };
  c.box.ownerDocument = { querySelector: (q) => q === '.away' ? { getBoundingClientRect: () => card } : null };
  const hit = c.match(0, 900, mark), rect = hit.getBoundingClientRect;
  hit.getBoundingClientRect = () => ({ ...rect(), left: 116, right: 208 });
  assert.equal(inSight(c.box, hit), false, 'far below the window');
  c.go((over) => centerInTranscript(c.box, hit, false, undefined, over));
  const shown = hit.getBoundingClientRect();
  assert.ok(shown.top >= card.bottom && shown.bottom <= c.box.clientHeight, 'the card covers the middle of the window');
  assert.equal(inSight(c.box, hit), true);
  c.box.scrollTo({ top: c.box.scrollTop + shown.top - 180 });
  assert.equal(inSight(c.box, hit), false, 'Enter must bring the match back after a scroll under the card');
  hit.getBoundingClientRect = () => ({ ...rect(), left: 510, right: 600 });
  assert.equal(inSight(c.box, hit), true, 'a match beside the card can stay');
});
