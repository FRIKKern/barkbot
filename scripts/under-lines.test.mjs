// What the lines over the message box hide is not pressed (app/src/components/underLines.ts), a long name in "Removed <name>" is cut so
// that Undo is whole (shortName.ts), and only the keyboard, Find and Show in conversation mark a message as reached (oneMessage.ts).
// Node only, with stand-ins for the page: how it looks and what a real press does is scripts/lib/line-hides.mjs's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pressGuard, underLines } from '../app/src/components/underLines.ts';
import { linesRoom } from '../app/src/components/linesRoom.ts';
import { onlyRemoved } from '../app/src/components/onlyRemoved.ts';
import { putName, rowsFor, saidOf, shortName } from '../app/src/components/shortName.ts';

const read = (name) => readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8');

/** A page 390 wide: the lines from 500 to 560, the box at 608. `ground`: what the browser says of the colour behind them. */
function page(t, ground = { content: '""', top: '-20px', bottom: '-48px', left: '-28px', right: '-20px' }) {
  const was = { Element: globalThis.Element, getComputedStyle: globalThis.getComputedStyle, MouseEvent: globalThis.MouseEvent };
  class El extends EventTarget { constructor(inside) { super(); this.inside = inside; } closest(q) { return q === '.transcript' ? (this.inside ?? null) : null; } under = false; setAttribute(name) { assert.equal(name, 'data-under'); this.under = true; } removeAttribute(name) { assert.equal(name, 'data-under'); this.under = false; } }
  class Mouse extends Event { constructor(type, { detail = 1, clientX = 0, clientY = 0, ...init } = {}) { super(type, { cancelable: true, ...init }); Object.assign(this, { clientX, clientY }); Object.defineProperty(this, 'detail', { value: detail }); } }
  const lines = { getBoundingClientRect: () => ({ top: 500, bottom: 560, left: 28, right: 362 }) };
  Object.assign(globalThis, { Element: El, MouseEvent: Mouse, getComputedStyle: (el, part) => (assert.deepEqual([el, part], [lines, '::before']), ground) });
  t.after(() => Object.assign(globalThis, was));
  // The lines are looked for from the message box, never through the conversation.
  // Node's removeEventListener does not take a plain `true` for { capture: true }, as every browser does: without this nothing is let go of.
  class Convo extends EventTarget { removeEventListener(type, heard, how) { super.removeEventListener(type, heard, typeof how === 'boolean' ? { capture: how } : how); } }
  const convo = Object.assign(new Convo(), { querySelector: () => assert.fail('looked through the whole conversation') });
  const composer = { moves: [], getAnimations: () => composer.moves };
  const wrap = { querySelector: (q) => ({ ':scope > .composer-lines': lines, ':scope > .composer': composer })[q] ?? assert.fail(q) };
  const box = new El(); box.inside = box;
  const link = new El(box), jump = new El();
  /** One press as a browser gives it, heard by the conversation on its way down: whether each part was stopped. */
  const press = (on, x, y, { detail = 1, first = 'mousedown', last = 'click' } = {}) => {
    const said = [];
    for (const type of [first, last].filter(Boolean)) {
      const e = new Mouse(type, { detail, clientX: x, clientY: y });
      let on_ = true;
      Object.defineProperty(e, 'target', { value: on });
      e.stopPropagation = () => { on_ = false; };
      convo.dispatchEvent(e);
      said.push(type === 'mousedown' ? !e.defaultPrevented : on_ && !e.defaultPrevented);
    }
    return said;
  };
  /** Any events, one after the other at one place: whether the browser goes on to do what is its own at each. */
  const says = (on, x, y, types) => types.map((type) => { const e = new Mouse(type, { clientX: x, clientY: y }); Object.defineProperty(e, 'target', { value: on }); convo.dispatchEvent(e); return !e.defaultPrevented; });
  return { lines, convo, wrap, composer, box, link, jump, press, says };
}

test('under the lines, beside them and in the 48 below them the conversation is hidden; over them, in the soft edge, and with no line it is not', (t) => {
  const { lines } = page(t), at = (x, y) => underLines(lines, x, y);
  assert.deepEqual([at(200, 530), at(5, 530), at(381, 530), at(60, 600)], [true, true, true, true]);
  assert.deepEqual([at(382, 530), at(385, 530)], [false, false], 'the last eight pixels are clear');
  assert.deepEqual([at(200, 499), at(200, 485), at(200, 609)], [false, false, false]);
});
test('with no line over the box nothing is hidden', (t) => { const { lines } = page(t, { content: 'none', top: 'auto', bottom: 'auto', left: 'auto', right: 'auto' }); assert.equal(underLines(lines, 200, 530), false); });
test('with the keyboard on something in the conversation, what is between the lines and the box is seen, and can be pressed', (t) => {
  const { lines } = page(t, { content: '""', top: '-4px', bottom: '0px', left: '-28px', right: '-20px' });
  assert.deepEqual([underLines(lines, 200, 530), underLines(lines, 200, 580)], [true, false]);
});

test('a press on a link the lines hide does nothing, gives no focus, and is a press on the conversation to the rest of the page; one in sight works', (t) => {
  const { convo, wrap, link, jump, press } = page(t), off = pressGuard(convo, wrap);
  let heard = 0;
  convo.addEventListener('click', (e) => { if (e.target === convo) heard++; });
  assert.deepEqual(press(link, 60, 530), [false, false]); assert.equal(heard, 1, 'an open menu hears of it');
  assert.deepEqual(press(link, 60, 600), [false, false], 'in the 48 below them');
  assert.deepEqual(press(link, 5, 530), [false, false], 'at their side');
  assert.deepEqual(press(link, 60, 530, { last: 'auxclick' }), [false, false], 'nor a new tab by the middle button');
  assert.deepEqual(press(link, 60, 400), [true, true], 'over them');
  assert.deepEqual(press(jump, 195, 584), [true, true], 'Jump to latest is not in the conversation');
  off(); assert.deepEqual(press(link, 60, 530), [true, true], 'control: without it the press goes through');
});
test('a key on a link there, and a screen reader, press it as before; so does a press begun in sight', (t) => {
  const { convo, wrap, link, press } = page(t); pressGuard(convo, wrap);
  assert.deepEqual(press(link, 60, 530, { detail: 0, first: null }), [true]);
  press(link, 60, 400, { last: null });
  assert.deepEqual(press(link, 60, 530, { first: null }), [true], 'what the focus moves under the pointer meanwhile');
});
test('the scroll bar under the lines still takes a press', (t) => { const { convo, wrap, box, press } = page(t); pressGuard(convo, wrap); assert.deepEqual(press(box, 388, 530), [true, true]); });
test('only the page\'s own message box stops presses, not the picture viewer\'s, and it never stops the wheel', () => {
  assert.match(read('components/Composer.tsx'), /const its = wordsOnly \? null : wrap\.current, convo = its\?\.closest<HTMLElement>\('main\.convo'\)\s+return its && convo \? pressGuard\(convo, its\) : undefined/);
  assert.deepEqual([...read('components/underLines.ts').matchAll(/addEventListener\('(\w+)'/g)].map((m) => m[1]), ['mousedown', 'click', 'auxclick', 'pointerdown', 'keydown', 'contextmenu', 'mousemove', 'mouseover']);
});
test('a right click or a long press on what the lines hide opens no menu, whichever way the browser orders them; in sight, by a key and in the message box it does', (t) => {
  const { convo, wrap, link, jump, says } = page(t), off = pressGuard(convo, wrap);
  assert.deepEqual(says(link, 60, 530, ['pointerdown', 'mousedown', 'contextmenu']).at(-1), false, 'a right click on a Mac and on Linux');
  assert.deepEqual(says(link, 60, 530, ['pointerdown', 'mousedown', 'auxclick', 'contextmenu']).at(-1), false, 'and on Windows, where the menu comes last');
  assert.deepEqual(says(link, 60, 600, ['pointerdown', 'contextmenu']), [true, false], 'a finger: its touch is not stopped, only the menu');
  assert.deepEqual(says(link, 60, 400, ['pointerdown', 'mousedown', 'contextmenu']), [true, true, true], 'a link in sight');
  assert.deepEqual(says(jump, 195, 620, ['pointerdown', 'mousedown', 'contextmenu']), [true, true, true], 'what is not in the conversation');
  says(link, 60, 530, ['pointerdown', 'mousedown', 'click']);
  assert.deepEqual(says(link, 60, 530, ['contextmenu']), [true], "a screen reader's, after a press there");
  says(link, 60, 530, ['pointerdown']);
  assert.deepEqual(says(link, 60, 530, ['keydown', 'contextmenu']), [true, true], "the keyboard's");
  off(); assert.deepEqual(says(link, 60, 530, ['pointerdown', 'mousedown', 'contextmenu']), [true, true, true], 'control: without it the menu opens');
});
test('what the pointer is on wears the plain arrow while the lines hide it, and only then', (t) => {
  const { convo, wrap, box, link, jump, says } = page(t), off = pressGuard(convo, wrap), after = (...a) => { says(...a); return link.under; };
  assert.equal(after(link, 60, 400, ['mousemove']), false, 'in sight');
  assert.equal(after(link, 60, 530, ['mousemove']), true, 'under the red line');
  assert.equal(after(link, 60, 480, ['mousemove']), false, 'up again, on the same link');
  assert.equal(after(link, 60, 600, ['mouseover']), true, 'a scroll brought it there: no move of the pointer');
  assert.equal(after(jump, 195, 584, ['mouseover']), false);
  assert.equal(jump.under, false, 'Jump to latest keeps its hand');
  assert.equal(after(link, 60, 530, ['mousemove']) && after(box, 60, 530, ['mouseover']), false);
  says(link, 60, 530, ['mousemove']); off(); assert.equal(link.under, false, 'nothing is left behind');
  assert.match(read('styles/composer.css'), /^\[data-under\] \{ cursor: default !important;/m);
});

test('a line that comes or goes under a pointer that stands still puts the arrow or the hand right at once, and once more where a box on its way stops', async (t) => {
  const ground = { content: 'none', top: 'auto', bottom: 'auto', left: 'auto', right: 'auto' }, { lines, convo, wrap, composer, link, jump, says } = page(t, ground);
  const was = { ResizeObserver: globalThis.ResizeObserver, document: globalThis.document }; t.after(() => Object.assign(globalThis, was));
  const watched = [], asked = []; let look, on = link, watching = true;
  Object.assign(globalThis, { ResizeObserver: class { constructor(f) { look = f; } observe(el) { watched.push(el); } disconnect() { watching = false; } }, document: { elementFromPoint: (...at) => (asked.push(at), on) } });
  const off = pressGuard(convo, wrap), line = (is) => { Object.assign(ground, is ? { content: '""', top: '-20px', bottom: '-48px', left: '-28px', right: '-20px' } : { content: 'none' }); look(); };
  assert.equal(watched.length, 1); assert.equal(watched[0], lines, 'the lines alone, not the box, which has another size in every frame of its way');
  line(true); assert.deepEqual([link.under, asked.length], [false, 0], 'no pointer yet');
  line(false); says(link, 60, 530, ['mousemove']); assert.equal(link.under, false);
  line(true); assert.deepEqual([link.under, asked], [true, [[60, 530]]], 'a line has come: asked for once, where the pointer is');
  line(false); assert.equal(link.under, false, 'and gone');
  line(true); on = jump; line(true); assert.deepEqual([link.under, jump.under], [false, false], 'Undo or Jump to latest has come under it');
  on = link; line(false);
  // The box grows with a file that waits and carries the lines up over the pointer; the page draws it again on its way.
  const move = () => { let done, stop; const finished = new Promise((ok, no) => { done = ok; stop = no; }); return { finished, done, stop }; }, first = move(), second = move();
  lines.getBoundingClientRect = () => ({ top: 540, bottom: 568, left: 28, right: 362 }); composer.moves = [first];
  line(true); assert.equal(link.under, false, 'not there yet');
  composer.moves = [second]; first.stop(new Error('begun anew')); await new Promise((ok) => setImmediate(ok)); assert.equal(link.under, false);
  lines.getBoundingClientRect = () => ({ top: 500, bottom: 528, left: 28, right: 362 }); composer.moves = [];
  second.done(); await new Promise((ok) => setImmediate(ok)); assert.equal(link.under, true, 'where it stops');
  off(); const before = asked.length; look(); assert.deepEqual([link.under, watching, asked.length], [false, false, before], 'nothing is left behind');
});

test('where the red line and "Removed" have no room for both, "Removed" is seen alone, and the red line again as soon as there is room, or "Removed" has gone', (t) => {
  const was = { ResizeObserver: globalThis.ResizeObserver, MutationObserver: globalThis.MutationObserver, window: globalThis.window }; t.after(() => Object.assign(globalThis, was));
  const looks = {}, seen = (name) => class { constructor(f) { this.f = f; } observe(el, how) { looks[name] = { f: this.f, el, how }; } disconnect() { delete looks[name]; } };
  Object.assign(globalThis, { ResizeObserver: seen('size'), MutationObserver: seen('beside'), window: new EventTarget() });
  // Two lines of 28 on a foot at 142, in `room`. The upper one goes out over the edge if the lower one takes its place.
  let room = 28;
  const names = new Set(), lines = { setAttribute: (n) => names.add(n), removeAttribute: (n) => names.delete(n), getBoundingClientRect: () => ({ top: 142 - Math.min(room, names.has('data-one') ? 28 : 56) }) };
  const row = { parentElement: lines, getBoundingClientRect: () => ({ top: 142 - (names.has('data-one') ? 28 : 56) }) }, convo = {}, wrap = { parentElement: convo }, one = () => names.has('data-one');
  const off = onlyRemoved(row, wrap); assert.equal(one(), true);
  assert.equal(looks.size.el, wrap); assert.equal(looks.beside.el, convo); assert.deepEqual(looks.beside.how, { childList: true }, 'what comes beside the box, not every word of an answer');
  room = 55; looks.size.f(); assert.equal(one(), true, 'nearly room');
  room = 56; looks.size.f(); assert.equal(one(), false, 'room for both: as before');
  room = 30; looks.beside.f(); assert.equal(one(), true, "Find's bar has come");
  room = 200; window.dispatchEvent(new Event('resize')); assert.equal(one(), false, 'a higher window');
  room = 28; window.dispatchEvent(new Event('resize')); assert.equal(one(), true);
  off(); assert.deepEqual([one(), Object.keys(looks)], [false, []], '"Removed" has gone: the red line is seen');
  window.dispatchEvent(new Event('resize')); assert.equal(one(), false);
  // Out of sight only: a screen reader does not have what is not displayed.
  const [, css] = /^\.composer-lines\[data-one\] > \.composer-refused \{([^}]*)\}/m.exec(read('styles/composer.css'));
  assert.match(css, /position: absolute;.*clip-path: inset\(50%\)/); assert.doesNotMatch(css, /display|visibility/);
  assert.match(read('components/Composer.tsx'), /removed && \(shown \|\| quiet\?\.line\) && row && its \? onlyRemoved\(row, its\) : undefined\s+\}, \[removed, shown, quiet\?\.line\]\)/);
});

test('the quiet line steps aside for "Removed" as the red one does; of all three the red one first, and the quiet one only where there is still no room', (t) => {
  const was = { ResizeObserver: globalThis.ResizeObserver, MutationObserver: globalThis.MutationObserver, window: globalThis.window }; t.after(() => Object.assign(globalThis, was));
  const idle = class { observe() {} disconnect() {} };
  Object.assign(globalThis, { ResizeObserver: idle, MutationObserver: idle, window: new EventTarget() });
  // Lines of 28 on a foot at 142, in `room`. As the stylesheet has it: '' hides the red one, 'all' the quiet one too.
  let room = 28, one = null, red = false, quiet = true;
  const high = () => 28 + (red && one === null ? 28 : 0) + (quiet && one !== 'all' ? 28 : 0);
  const lines = { setAttribute: (n, v) => { assert.equal(n, 'data-one'); one = v; }, removeAttribute: () => { one = null; }, getBoundingClientRect: () => ({ top: 142 - Math.min(room, high()) }) };
  const row = { parentElement: lines, getBoundingClientRect: () => ({ top: 142 - high() }) }, wrap = { parentElement: {} };
  const off = onlyRemoved(row, wrap), at = (n) => { room = n; window.dispatchEvent(new Event('resize')); return [high(), one]; };
  assert.deepEqual([high(), one], [28, 'all'], 'the quiet line alone with "Removed"');
  assert.deepEqual(at(56), [56, null], 'room for both');
  red = true;
  assert.deepEqual(at(84), [84, null], 'room for all three');
  assert.deepEqual(at(56), [56, ''], 'the red one steps aside, as before, and the quiet one is seen');
  assert.deepEqual(at(28), [28, 'all'], '"Removed" alone');
  off(); assert.equal(one, null, '"Removed" has gone: both are seen');
  const css = read('styles/composer.css'), [, aside] = /^\.composer-lines\[data-one='all'\] > \.composer-quiet,\n\.composer-lines\[data-one\] > \.composer-refused \{([^}]*)\}/m.exec(css);
  assert.match(aside, /clip-path: inset\(50%\)/); assert.doesNotMatch(aside, /display|visibility/, 'a screen reader still has it');
});
test('the room at the conversation\'s end follows a line that goes while the lines are as high as before', (t) => {
  const was = { ResizeObserver: globalThis.ResizeObserver, MutationObserver: globalThis.MutationObserver }; t.after(() => Object.assign(globalThis, was));
  const looks = {}, seen = (name) => class { constructor(f) { this.f = f; } observe(el, how) { looks[name] = { f: this.f, els: [...(looks[name]?.els ?? []), el], how }; } disconnect() { delete looks[name]; } };
  Object.assign(globalThis, { ResizeObserver: seen('size'), MutationObserver: seen('words') });
  const style = new Map(), el = { clientHeight: 148, style: { setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k) } };
  const red = { scrollHeight: 46 }, removed = { scrollHeight: 28 }, lines = { children: [red, { scrollHeight: 0 }, removed] };
  let moved = 0;
  const off = linesRoom(el, lines, () => { moved++; });
  assert.deepEqual([style.get('--over'), moved], ['28px', 1]);
  assert.ok(looks.size.els.includes(lines)); assert.deepEqual(looks.words.els, [lines]);
  assert.deepEqual(looks.words.how, { childList: true, characterData: true, subtree: true });
  lines.children = [red, { scrollHeight: 0 }]; looks.words.f(); // "Removed" has gone; nothing has another size
  assert.deepEqual([style.get('--over'), moved], ['0px', 2]);
  looks.words.f(); looks.size.f(); assert.equal(moved, 2, 'the same room again moves nothing');
  lines.children = [red, { scrollHeight: 28 }, removed]; looks.size.f(); assert.equal(style.get('--over'), '36px', 'no more than leaves 60 at the top');
  // The window a little higher and lower: the lines keep their size, and only the conversation has another.
  assert.ok(looks.size.els.includes(el), 'the conversation\'s own height is watched');
  const before = moved;
  el.clientHeight = 168; looks.size.f(); assert.deepEqual([style.get('--over'), moved], ['56px', before + 1]);
  el.clientHeight = 128; looks.size.f(); assert.deepEqual([style.get('--over'), moved], ['16px', before + 2]);
  off(); assert.deepEqual([style.size, Object.keys(looks)], [0, []], 'nothing is left behind');
  assert.match(read('components/Transcript.tsx'), /linesRoom\(el, lines, \(\) => \{\s+if \(end\.following\) end\.pin\(el, below\)/);

  el.clientHeight = 600; moved = 0; lines.children = [{ scrollHeight: 0 }];
  const working = linesRoom(el, lines, () => { moved++; }, 49);
  try {
    assert.deepEqual([style.size, moved], [0, 0], 'the working line fits alone');
    lines.children = [removed]; looks.words.f();
    assert.deepEqual([style.get('--over'), moved], ['31px', 1], '49 for work and 28 + 6 above the box share the 52');
    el.clientHeight = 128; lines.children = [red, removed]; looks.size.f();
    assert.deepEqual([style.get('--over'), moved], ['65px', 2], 'the notices stop 60 from the top and work ends above them');
    lines.children = []; looks.words.f();
    assert.deepEqual([style.get('--over'), moved], ['0px', 3], 'work alone again');
  } finally { working(); }
  assert.deepEqual([style.size, Object.keys(looks)], [0, []]);
});

test('only a working line with no row below it uses the foot, all the way through its exit', async (t) => {
  const { pages } = await import('./lib/home-page.mjs');
  let reserved;
  const p = await pages(t, { linesRoom: (_el, _lines, _moved, room = 0) => { reserved = room; } });
  const page = await p.mount('components/Transcript.tsx');
  const working = { label: 'Looking', since: 1, held: false, first: false, leaving: false };
  const props = { bot: 'Ada', of: { botId: 'ada', hostId: 'host' }, startedAt: null, bubbles: [], working, ask: null, advisory: null, error: null, lookAlert: null };
  const row = (more) => page.draw({ ...props, ...more }).all.find((x) => /^working( |$)/.test(x.props?.className));
  const css = read('styles/transcript.css'), [, high, above] = /^\.working \{ height: (\d+)px; margin-top: (\d+)px;/m.exec(css);
  const [, foot] = /^\.transcript \{[^}]*padding: 76px 16px (\d+)px;/m.exec(css), need = +high + +above;
  assert.ok(need > 0 && need <= +foot);
  assert.equal(row({ working: { ...working, held: true } }), undefined);
  assert.equal(row().props.style?.marginBottom, -need);
  assert.equal(row({ working: { ...working, leaving: true } }).props.style?.marginBottom, -need);
  for (const below of [{ ask: { id: 'q', questions: [{ question: 'Which?' }] } }, { advisory: { line: 'A note' } }, { error: 'Failed' }, { lookAlert: 'Try again' }]) {
    assert.equal(row(below).props.style?.marginBottom ?? 0, 0, JSON.stringify(below));
  }

  // Ten pixels up with a notice still there. Giving back 31 now would put the reader at the end again.
  const lines = {}, el = { scrollTop: 500, clientHeight: 500, scrollHeight: 1000, clientWidth: 390, closest: () => ({ querySelector: () => lines }) };
  const box = page.draw(props).all.find((x) => x.props?.className === 'transcript').props;
  box.ref.current = el; page.draw();
  assert.equal(reserved, need);
  box.onWheel({ deltaY: -10, deltaX: 0, currentTarget: el, target: el });
  el.scrollTop -= 10; box.onScroll({ currentTarget: el }); page.draw();
  page.draw({ working: null });
  assert.deepEqual([el.scrollTop, reserved], [490, need]);
  el.scrollTop = 500; box.onScroll({ currentTarget: el }); page.draw();
  assert.equal(reserved, 0, 'back at the end');
});

test('a name with room is as it is; a longer one is as long as there is room for, ends in three dots, and is never cut in the middle of an emoji', () => {
  const room = (n) => (s) => s.length <= n;
  assert.equal(shortName('a.png', room(5)), 'a.png');
  assert.equal(shortName('the lake in may.png', room(9)), 'the lake…', 'no space before the dots');
  for (const n of [2, 7, 12, 18]) { const s = shortName('abcdefghijklmnopqrs', room(n)); assert.deepEqual([s.length, s.endsWith('…'), 'abcdefghijklmnopqrs'.startsWith(s.slice(0, -1))], [n, true, true]); }
  assert.equal(shortName('👩‍🌾👩‍🌾👩‍🌾', room('👩‍🌾'.length + 3)), '👩‍🌾…');
  assert.equal(shortName('abc', () => false), '…', 'no room at all');
});
test('"Removed <name>" takes two rows at most, and one in a low window', (t) => {
  assert.deepEqual([800, 500, 499, 300].map(rowsFor), [2, 2, 1, 1]);
  const css = globalThis.getComputedStyle; globalThis.getComputedStyle = () => ({ paddingTop: '5px', paddingBottom: '5px', lineHeight: '18px' }); t.after(() => { globalThis.getComputedStyle = css; });
  // Forty letters to a row, eight of them "Removed " and five Undo's.
  const { el, heard } = nameIn(), row = { getBoundingClientRect: () => ({ top: 0, height: 10 + 18 * Math.ceil((el.textContent.length + 13) / 40) }) }, name = 'n'.repeat(200);
  putName(el, row, name, 2, heard); assert.equal(el.textContent, `${'n'.repeat(66)}…`);
  putName(el, row, name, 1, heard); assert.equal(el.textContent, `${'n'.repeat(26)}…`);
  putName(el, row, 'the lake.png', 1, heard); assert.equal(el.textContent, 'the lake.png');
});
/** The name in its line, on the row `at()` says it begins on (18 high, 5 down), and the words beside it for a screen reader alone. */
function nameIn(at = () => 0) {
  const attributes = {}, written = [];
  const el = { textContent: '', style: { wordBreak: '' }, attributes, setAttribute: (k, v) => { attributes[k] = v; }, removeAttribute: (k) => { delete attributes[k]; }, getClientRects: () => [{ width: 0, top: 6, bottom: 22 }, { width: 80, top: 6 + 18 * at(el), bottom: 22 + 18 * at(el) }] };
  return { el, written, heard: { get textContent() { return written.at(-1) ?? ''; }, set textContent(words) { written.push(words); } } };
}
test('a name whose first word has no room beside "Removed" breaks anywhere, so that it begins there; any other breaks as before', (t) => {
  const css = globalThis.getComputedStyle; globalThis.getComputedStyle = () => ({ paddingTop: '5px', paddingBottom: '5px', lineHeight: '18px' }); t.after(() => { globalThis.getComputedStyle = css; });
  const row = { getBoundingClientRect: () => ({ top: 0, height: 46 }) };
  const { el, heard } = nameIn(() => (el.textContent.startsWith('Walk_') && el.style.wordBreak !== 'break-all' ? 1 : 0));
  putName(el, row, 'Walk_by_the_lake_in_the_morning.png', 2, heard); assert.equal(el.style.wordBreak, 'break-all');
  putName(el, row, 'a walk by the lake.png', 2, heard); assert.equal(el.style.wordBreak, '', 'and not the next one');
});
test('a screen reader hears the whole of a name that is cut, once, and not the dots; one that is whole it reads as it stands', (t) => {
  const css = globalThis.getComputedStyle; globalThis.getComputedStyle = () => ({ paddingTop: '5px', paddingBottom: '5px', lineHeight: '18px' }); t.after(() => { globalThis.getComputedStyle = css; });
  const { el, heard, written } = nameIn(), row = { getBoundingClientRect: () => ({ top: 0, height: el.textContent.length > 20 ? 64 : 46 }) }, name = 'the harbour and the old library.png';
  putName(el, row, name, 2, heard);
  assert.ok(el.textContent.endsWith('…')); assert.deepEqual([el.attributes['aria-hidden'], heard.textContent], ['true', name]);
  putName(el, row, name, 2, heard); assert.deepEqual(written, [name], 'not said again when the window has another size');
  putName(el, row, 'the lake.png', 2, heard); assert.deepEqual([el.textContent, 'aria-hidden' in el.attributes, heard.textContent], ['the lake.png', false, '']);
  assert.match(read('components/Composer.tsx'), /<span ref=\{goneName\}>[^\n]*<\/span><span ref=\{goneWhole\} className="sr-only" \/>/, 'beside it, in the same line that is said');
});
test('a second file of the same name, removed while the line of the first stands, is said too, also a third; cut or whole', (t) => {
  const css = globalThis.getComputedStyle; globalThis.getComputedStyle = () => ({ paddingTop: '5px', paddingBottom: '5px', lineHeight: '18px' }); t.after(() => { globalThis.getComputedStyle = css; });
  for (const name of ['the harbour and the old library.png', 'the lake.png']) {
    const { el, heard } = nameIn(), row = { getBoundingClientRect: () => ({ top: 0, height: el.textContent.length > 20 ? 64 : 46 }) };
    // The words a screen reader has of the line.
    const words = () => ('aria-hidden' in el.attributes ? '' : el.textContent) + heard.textContent, all = [];
    let said = null;
    for (const remove of [{}, {}, {}]) {
      said = saidOf(said, remove, el, name); putName(el, row, name, 2, heard, said.more); all.push(words());
      said = saidOf(said, remove, el, name); putName(el, row, name, 1, heard, said.more); assert.equal(words(), all.at(-1), 'the same remove in another window is not said again');
    }
    assert.deepEqual(all.map((s) => s.trimEnd()), [name, name, name]);
    assert.ok(all[0] !== all[1] && all[1] !== all[2], `the words change each time: ${JSON.stringify(all)}`);
    assert.equal(saidOf(said, {}, el, 'the garden.png').more, '', 'another name is another word already');
    assert.equal(saidOf({ ...said, more: '' }, {}, {}, name).more, '', 'a new line is said as it is');
  }
  assert.match(read('components/Composer.tsx'), /const \{more\} = \(goneSaid\.current = saidOf\(goneSaid\.current, removed, el, name\)\)/);
  assert.match(read('components/Composer.tsx'), /putName\(el, row, name, rows, heard, more\)/);
});

test('a message Find, Show in conversation or Alt+Up brings the focus to says so till the focus leaves it, also while the whole window is away; one with no focus says nothing', async (t) => {
  const was = { Element: globalThis.Element, HTMLElement: globalThis.HTMLElement, document: globalThis.document, window: globalThis.window };
  class El extends EventTarget { dataset = { key: 'k' }; closest(q) { return q === '.turn' ? this : null; } }
  Object.assign(globalThis, { Element: El, HTMLElement: El, document: { activeElement: null }, window: new EventTarget() }); t.after(() => Object.assign(globalThis, was));
  const { markTillLeft, standOn } = await import('../app/src/components/oneMessage.ts'), row = new El(), blur = () => row.dispatchEvent(new Event('blur')), back = () => window.dispatchEvent(new Event('focus'));
  // As a browser does it: the page's active element is another one, or none, by the time a row hears that the focus went elsewhere in the page.
  // When the window goes it is still the row.
  const elsewhere = () => { document.activeElement = null; blur(); };
  standOn(row); assert.equal('landed' in row.dataset, false);
  for (const [mark, bring] of [['landed', () => standOn(row)], ['reached', () => markTillLeft(row, 'reached')]]) {
    document.activeElement = row; bring(); assert.equal(row.dataset[mark], '');
    elsewhere(); assert.equal(mark in row.dataset, false, 'the focus went elsewhere in the page');
    document.activeElement = row; bring(); blur(); assert.equal(row.dataset[mark], '', 'the window is away');
    back(); assert.equal(row.dataset[mark], '', 'and back');
    elsewhere(); assert.equal(mark in row.dataset, false, 'a press elsewhere after that');
    document.activeElement = row; bring(); blur(); document.activeElement = null; back(); assert.equal(mark in row.dataset, false, 'the focus was moved while the window was away');
  }
  assert.match(read('components/Transcript.tsx'), /row\.focus\(\{preventScroll: true\}\)[^{}]*markTillLeft\(row, 'reached'\)/, 'Alt+Up and Alt+Down');
});
