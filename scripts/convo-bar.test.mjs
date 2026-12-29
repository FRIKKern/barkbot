// The conversation's scroll bar (app/src/components/convoBar.ts, transcript.css .convo-bar): its size and colour read off the stylesheet,
// its place and length reckoned as the real app's stand in its pictures, and what a pointer does to it.
// Node only, with stand-ins for the page: how it looks and what a real mouse does is scripts/lib/convo-bar.mjs's.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const app = new URL('../app/src/', import.meta.url), read = (name) => readFileSync(new URL(name, app), 'utf8');
const css = (name) => read(`styles/${name}`).replace(/\/\*[\s\S]*?\*\//g, '');
const sheet = css('transcript.css');
const body = (selector, text = sheet) => { const at = text.indexOf(`\n${selector} {`); assert.ok(at >= 0, `no rule ${selector}`); return text.slice(text.indexOf('{', at) + 1, text.indexOf('}', at)); };
const says = (rule, prop) => new RegExp(`(?:^|;)\\s*${prop}:\\s*([^;]+)`).exec(rule)?.[1].trim();
const bar = existsSync(new URL('components/convoBar.ts', app)) ? await import(new URL('components/convoBar.ts', app).href) : {};

test('the bar is 6 wide, 1 in from the edge, round, in the faintest wash, and hidden at rest', () => {
  const rule = body('.convo-bar');
  assert.deepEqual(['position', 'right', 'width', 'border-radius', 'background', 'visibility'].map((p) => says(rule, p)), ['absolute', '1px', '6px', '3px', 'var(--wash-04)', 'hidden']);
  assert.equal(says(rule, 'pointer-events'), 'none', 'it takes no press');
  // 4% of the ink on the page: 27 on 18, and in light the same share of its own ink.
  const token = (text, name) => new RegExp(`${name}:\\s*rgb\\((\\d+) \\d+ \\d+(?: / ([\\d.]+))?\\)`).exec(text);
  const [, ink, share] = token(css('base.css'), '--wash-04'), [, page] = token(css('base.css'), '--bg');
  assert.equal(Math.round(ink * share + page * (1 - share)), 27); assert.equal(+page, 18);
  assert.equal(token(css('light.css'), '--wash-04')[2], share);
});

test('it is seen only for a mouse over the conversation, Jump to latest or Quote, and while it is held', () => {
  const shows = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, s, d]) => s.includes('.convo-bar') && /visibility:\s*visible/.test(d)).map(([, s]) => s.trim());
  assert.deepEqual(shows, ['.transcript:hover ~ .convo-bar[data-mouse], .convo:has(> :is(.jump-dock, .quote-selection):hover) > .convo-bar[data-mouse], .convo-bar[data-held]']);
});

test('messages keep 16 on each side and older Safari with touch keeps its native bar', () => {
  const rule = body('.transcript');
  assert.equal(says(rule, 'padding'), '76px 16px 52px'); assert.equal(says(rule, 'scrollbar-width'), 'none');
  // An iPad can have a mouse as well as a touch screen.
  const mouse = '(hover: hover) and (pointer: fine) and (not (any-pointer: coarse))';
  const old = `@supports not (scrollbar-width: none) {\n  @media ${mouse} { .transcript::-webkit-scrollbar { display: none; } }\n}`;
  assert.equal(sheet.split(old).length, 2, 'older Safari hides its bar only without touch');
  assert.equal(/::-webkit-scrollbar|scrollbar-gutter/.test(sheet.replace(old, '')), false);
});

test('it is drawn between the conversation and the message box, unheard, and React sets nothing on it', () => {
  const src = read('components/Transcript.tsx'), at = src.indexOf('<div className="convo-bar" aria-hidden="true" ref={bar} />');
  assert.ok(at > src.indexOf('<div className="transcript"') && at < src.indexOf('<div className="jump-dock">'), 'after the conversation and before the dock, which stands right before the message box');
  assert.match(src, /return convoBar\(el, bar\.current, /);
});

test('its length follows the visible share, with at least 24 reachable at both ends and no bar when all fits', () => {
  // The real app at its end, 1042 x 760: 676 to 754 of 760. A conversation of that length gives ours the same.
  const box = { clientHeight: 700, scrollHeight: 700 + 6455, scrollTop: 6455 }, whole = 760;
  assert.deepEqual([bar.barOf(box, whole).top, bar.barOf(box, whole).long], [676, 79]);
  assert.equal(bar.barOf({ ...box, scrollTop: 0 }, whole).top, 5);
  assert.equal(bar.barOf({ ...box, scrollTop: 6455 / 2 }, whole).top, 5 + Math.round(671 / 2));
  // Past both ends, as Safari goes.
  assert.deepEqual([-80, 6535].map((scrollTop) => bar.barOf({ ...box, scrollTop }, whole).top), [5, 676]);
  assert.deepEqual([700, 701].map((scrollHeight) => bar.barOf({ clientHeight: 700, scrollHeight, scrollTop: 0 }, whole)), [null, null]);
  // Even at the end, 24 stay over the scroll box, also when a tall draft takes 260 of the window.
  const far = bar.barOf({ clientHeight: 700, scrollHeight: 1e6, scrollTop: 1e6 - 700 }, whole);
  assert.deepEqual([far.long, far.top + far.long], [24, 700]);
  const draft = bar.barOf({ clientHeight: 500, scrollHeight: 500 + 6455, scrollTop: 6455 }, whole);
  assert.deepEqual([draft.long, draft.top, draft.way], [79, 476, 471]);
  assert.equal(bar.barOf({ clientHeight: 20, scrollHeight: 900, scrollTop: 0 }, 30), null);
});

/** The page's parts: a column 722 wide from 0, 760 high, its scroll box 700 high. */
function page(t) {
  const was = globalThis.ResizeObserver, wasToo = globalThis.MutationObserver, watched = [], looks = new Set();
  let told = () => {}, stopped = false;
  globalThis.ResizeObserver = class { constructor(f) { told = f; } observe(e) { watched.push(e); } disconnect() { stopped = true; } };
  globalThis.MutationObserver = class { constructor(f) { this.f = f; } observe(on, how) { this.on = on; this.how = how; looks.add(this); } disconnect() { looks.delete(this); } };
  /** `on` has changed: `kind` as an observer asks for it, and the attribute's name. */
  const changed = (on, kind, name) => { for (const l of [...looks]) if (l.on === on && l.how[kind] && (!name || !l.how.attributeFilter || l.how.attributeFilter.includes(name))) l.f(); };
  t.after(() => { globalThis.ResizeObserver = was; globalThis.MutationObserver = wasToo; });
  class El extends EventTarget {
    attributes = new Set(); style = {};
    toggleAttribute(name, on) { this.attributes[on ? 'add' : 'delete'](name); } removeAttribute(name) { this.attributes.delete(name); }
  }
  const convo = Object.assign(new El(), { clientHeight: 760, getBoundingClientRect: () => ({ top: 0, right: 722 }) }), column = {};
  const box = Object.assign(new El(), { scrollTop: 6455, scrollHeight: 7155, clientHeight: 700, firstElementChild: column, held: null, stops: [], closest: (q) => (q === '.convo' ? convo : null), setPointerCapture(id) { this.held = id; }, scrollTo(o) { this.stops.push(o); } });
  // --over is room after the last words (transcript.css .transcript::after): the conversation is that much longer, and no box has another size.
  const over = (px) => { box.scrollHeight += px - (box.over ?? 0); box.over = px; changed(box, 'attributes', 'style'); };
  box.style = { setProperty: (name, v) => { assert.equal(name, '--over'); over(parseFloat(v)); }, removeProperty: (name) => { assert.equal(name, '--over'); over(0); } };
  const drawn = new El(), said = { taken: 0 };
  const off = bar.convoBar(box, drawn, () => said.taken++);
  const fire = (on, type, more = {}, target = on) => { const e = Object.assign(new Event(type, { cancelable: true }), { pointerType: 'mouse', pointerId: 7, button: 0, ctrlKey: false, clientX: 718, clientY: 700, ...more }); Object.defineProperty(e, 'target', { value: target }); on.dispatchEvent(e); return !e.defaultPrevented; };
  return { box, drawn, said, off, fire, convo, column, watched, changed, looks, resized: () => told(), stopped: () => stopped, place: () => [drawn.style.transform, drawn.style.height] };
}

test('it goes with the scroll and with every change of size, and is gone when the conversation fits', (t) => {
  const p = page(t);
  assert.deepEqual(p.place(), ['translateY(676px)', '79px']); assert.deepEqual(p.watched, [p.box, p.column]);
  p.box.scrollTop = 0; p.fire(p.box, 'scroll'); assert.deepEqual(p.place(), ['translateY(5px)', '79px']);
  p.box.scrollHeight = 700; p.resized(); assert.equal(p.place()[1], '0px');
  p.off(); p.box.scrollHeight = 7155; p.fire(p.box, 'scroll'); assert.equal(p.place()[1], '0px', 'let go of'); assert.equal(p.stopped(), true);
});

test('it goes with the room after the last words, with no scroll and no pointer: as a line comes over the message box, and as it goes', async (t) => {
  const { linesRoom } = await import(new URL('components/linesRoom.ts', app).href);
  const p = page(t), lines = { children: [] }, right = () => { const at = bar.barOf(p.box, 760); return [`translateY(${at.top}px)`, `${at.long}px`]; };
  p.box.scrollTop = 3000; p.fire(p.box, 'scroll'); const before = p.place();
  const off = linesRoom(p.box, lines, () => {});
  assert.deepEqual([p.box.scrollHeight, p.place()], [7155, before], 'control: no line, no room');
  lines.children = [{ scrollHeight: 446 }]; p.changed(lines, 'childList');
  assert.equal(p.box.scrollHeight, 7555, 'control: 446 and 6 of air, less the 52 there is'); assert.notDeepEqual(right(), before, 'control: that moves it');
  assert.deepEqual(p.place(), right());
  off(); assert.deepEqual([p.box.scrollHeight, p.place()], [7155, before]);
  p.off(); assert.equal(p.looks.size, 0, 'let go of');
});

test('a mouse brings it, a finger does not, and takes it away where the mouse had been', (t) => {
  const p = page(t), there = () => p.drawn.attributes.has('data-mouse');
  assert.equal(there(), false);
  p.fire(p.convo, 'pointerover', { pointerType: 'touch' }); assert.equal(there(), false);
  p.fire(p.convo, 'pointermove'); assert.equal(there(), true);
  p.fire(p.convo, 'pointerover', { pointerType: 'touch' }); assert.equal(there(), false);
});

test('dragged, it stays under the pointer to both ends, marks no words, and is let go of with the button', (t) => {
  const p = page(t);
  p.fire(p.box, 'pointerdown', { clientY: 700 });
  assert.deepEqual([p.box.held, p.said.taken, p.drawn.attributes.has('data-held')], [7, 1, true]);
  assert.deepEqual(p.box.stops, [{ top: 6455, behavior: 'instant' }], 'a smooth scroll under way ends');
  assert.equal(p.fire(p.box, 'mousedown'), false, 'the browser marks nothing and moves no focus');
  const to = (y) => { p.fire(p.box, 'pointermove', { clientX: 300, clientY: y }); return bar.barOf(p.box, 760).top; };
  assert.equal(to(600), 576); assert.equal(to(29), 5);
  // The conversation grows on the way, as rows are drawn: it is under the pointer still.
  p.box.scrollHeight = 14000; const long = bar.barOf(p.box, 760); assert.ok(long.long < 79);
  assert.equal(to(400), 376);
  p.fire(p.box, 'lostpointercapture'); const at = p.box.scrollTop;
  to(100); assert.equal(p.box.scrollTop, at); assert.equal(p.drawn.attributes.has('data-held'), false);
  assert.equal(p.fire(p.box, 'mousedown'), true, 'the next press is the browser\'s');
});

test('a sideways drag in a long conversation keeps the exact place, then one pixel down moves it one step', (t) => {
  const p = page(t), { box, fire } = p;
  try {
    box.scrollHeight = 200700; box.scrollTop = 50000; p.resized();
    const at = bar.barOf(box, 760), clientY = at.top + 12;
    fire(box, 'pointerdown', { clientY });
    assert.equal(p.said.taken, 1);
    fire(box, 'pointermove', { clientX: 300, clientY });
    assert.ok(Math.abs(box.scrollTop - 50000) < 0.001, `sideways to ${box.scrollTop}`);
    fire(box, 'pointermove', { clientX: 300, clientY: clientY + 1 });
    assert.ok(Math.abs(box.scrollTop - 50000 - 200000 / at.way) < 0.001);
  } finally { p.off(); box.scrollHeight = 7155; box.scrollTop = 6455; }
});

test('only the pointer that took the bar moves or releases it, including on cancellation', (t) => {
  const p = page(t), { box, fire } = p, pen = { pointerId: 8, pointerType: 'pen', clientY: 690 };
  try {
    fire(box, 'pointerdown', { clientY: 688 });
    fire(box, 'pointerdown', pen); fire(box, 'pointermove', { ...pen, clientY: 300 });
    assert.deepEqual([box.held, p.said.taken, box.scrollTop], [7, 1, 6455]);
    fire(box, 'pointerdown', { pointerId: 9, pointerType: 'touch' }); fire(box, 'pointerdown', { button: 2 });
    fire(box, 'pointercancel', pen); fire(box, 'lostpointercapture', pen);
    fire(box, 'pointermove', { clientY: 588 });
    assert.deepEqual([bar.barOf(box, 760).top, p.drawn.attributes.has('data-held')], [576, true]);
    const stop = box.scrollTop;
    fire(box, 'pointercancel'); fire(box, 'pointermove', { clientY: 100 });
    assert.deepEqual([box.scrollTop, p.drawn.attributes.has('data-held'), fire(box, 'mousedown')], [stop, false, true]);
  } finally { p.off(); box.scrollTop = 6455; }
});

for (const [what, more, target] of [
  ['on a message', {}, {}], ['with a finger', { pointerType: 'touch' }], ['of the right button', { button: 2 }], ['with Control, a Mac\'s right click', { ctrlKey: true }],
  ['above it', { clientY: 400 }], ['9 in from the edge', { clientX: 713 }],
]) test(`a press ${what} is not the bar's`, (t) => {
  const p = page(t);
  p.fire(p.box, 'pointerdown', more, target ?? p.box);
  assert.deepEqual([p.box.held, p.said.taken, p.fire(p.box, 'mousedown')], [null, 0, true]);
  p.fire(p.box, 'pointermove', { clientY: 100 }); assert.equal(p.box.scrollTop, 6455);
});
