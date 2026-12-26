// What the lines over the message box hide is not pressed (app/src/components/underLines.ts), a long name in "Removed <name>" is cut so
// that Undo is whole (shortName.ts), and only the keyboard, Find and Show in conversation mark a message as reached (oneMessage.ts).
// Node only, with stand-ins for the page: how it looks and what a real press does is scripts/lib/line-hides.mjs's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pressGuard, underLines } from '../app/src/components/underLines.ts';
import { putName, rowsFor, shortName } from '../app/src/components/shortName.ts';

const read = (name) => readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8');

/** A page 390 wide: the lines from 500 to 560, the box at 608. `ground`: what the browser says of the colour behind them. */
function page(t, ground = { content: '""', top: '-20px', bottom: '-48px', left: '-28px', right: '-28px' }) {
  const was = { Element: globalThis.Element, getComputedStyle: globalThis.getComputedStyle, MouseEvent: globalThis.MouseEvent };
  class El extends EventTarget { constructor(inside) { super(); this.inside = inside; } closest(q) { return q === '.transcript' ? (this.inside ?? null) : null; } }
  class Mouse extends Event { constructor(type, { detail = 1, clientX = 0, clientY = 0, ...init } = {}) { super(type, { cancelable: true, ...init }); Object.assign(this, { clientX, clientY }); Object.defineProperty(this, 'detail', { value: detail }); } }
  const lines = { getBoundingClientRect: () => ({ top: 500, bottom: 560, left: 28, right: 362 }) };
  Object.assign(globalThis, { Element: El, MouseEvent: Mouse, getComputedStyle: (el, part) => (assert.deepEqual([el, part], [lines, '::before']), ground) });
  t.after(() => Object.assign(globalThis, was));
  const convo = Object.assign(new EventTarget(), { querySelector: (q) => (assert.equal(q, ':scope > .composer-wrap > .composer-lines'), lines) });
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
  return { lines, convo, box, link, jump, press };
}

test('under the lines, beside them and in the 48 below them the conversation is hidden; over them, in the soft edge, and with no line it is not', (t) => {
  const { lines } = page(t), at = (x, y) => underLines(lines, x, y);
  assert.deepEqual([at(200, 530), at(5, 530), at(385, 530), at(60, 600)], [true, true, true, true]);
  assert.deepEqual([at(200, 499), at(200, 485), at(200, 609)], [false, false, false]);
});
test('with no line over the box nothing is hidden', (t) => { const { lines } = page(t, { content: 'none', top: 'auto', bottom: 'auto', left: 'auto', right: 'auto' }); assert.equal(underLines(lines, 200, 530), false); });
test('with the keyboard on something in the conversation, what is between the lines and the box is seen, and can be pressed', (t) => {
  const { lines } = page(t, { content: '""', top: '-4px', bottom: '0px', left: '-28px', right: '-28px' });
  assert.deepEqual([underLines(lines, 200, 530), underLines(lines, 200, 580)], [true, false]);
});

test('a press on a link the lines hide does nothing, gives no focus, and is a press on the conversation to the rest of the page; one in sight works', (t) => {
  const { convo, link, jump, press } = page(t), off = pressGuard(convo);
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
  const { convo, link, press } = page(t); pressGuard(convo);
  assert.deepEqual(press(link, 60, 530, { detail: 0, first: null }), [true]);
  press(link, 60, 400, { last: null });
  assert.deepEqual(press(link, 60, 530, { first: null }), [true], 'what the focus moves under the pointer meanwhile');
});
test('the scroll bar under the lines still takes a press', (t) => { const { convo, box, press } = page(t); pressGuard(convo); assert.deepEqual(press(box, 388, 530), [true, true]); });
test('only the page\'s own message box stops presses, not the picture viewer\'s, and it never stops the wheel', () => {
  assert.match(read('components/Composer.tsx'), /const convo = wordsOnly \? null : wrap\.current\?\.closest<HTMLElement>\('main\.convo'\)\s+return convo \? pressGuard\(convo\) : undefined/);
  assert.deepEqual([...read('components/underLines.ts').matchAll(/addEventListener\('(\w+)'/g)].map((m) => m[1]), ['mousedown', 'click', 'auxclick']);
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
  const el = { textContent: '' }, row = { getBoundingClientRect: () => ({ height: 10 + 18 * Math.ceil((el.textContent.length + 13) / 40) }) }, name = 'n'.repeat(200);
  putName(el, row, name, 2); assert.equal(el.textContent, `${'n'.repeat(66)}…`);
  putName(el, row, name, 1); assert.equal(el.textContent, `${'n'.repeat(26)}…`);
  putName(el, row, 'the lake.png', 1); assert.equal(el.textContent, 'the lake.png');
});

test('a message Find or Show in conversation brings the focus to says so till the focus leaves it; one with no focus says nothing', async (t) => {
  const was = { Element: globalThis.Element, HTMLElement: globalThis.HTMLElement, document: globalThis.document };
  class El extends EventTarget { dataset = { key: 'k' }; closest(q) { return q === '.turn' ? this : null; } }
  Object.assign(globalThis, { Element: El, HTMLElement: El, document: { activeElement: null } }); t.after(() => Object.assign(globalThis, was));
  const { standOn } = await import('../app/src/components/oneMessage.ts'), row = new El();
  standOn(row); assert.equal('landed' in row.dataset, false);
  document.activeElement = row; standOn(row); assert.equal(row.dataset.landed, '');
  row.dispatchEvent(new Event('blur')); assert.equal('landed' in row.dataset, false);
});
