// Done in the picture viewer's mark-up (app/src/components/MarkUp.tsx) when no marked copy comes of it: the line says why, the drawing
// stays, and Done can be pressed again. And what is drawn: each finger, the pen and the mouse a line of their own, one taken away or copied while
// it is drawn grows no more. Node only: the real component with a stand-in React and canvas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url), asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const JSX = 'export const jsx = (type, props, key) => ({type, props, key}); export const jsxs = jsx; export const Fragment = "fragment"';
const FULL = 'The message holds four pictures and files already: remove one to add this copy', NOT_MADE = 'The marked copy could not be made';

/** Mark-up of a picture with one stroke on it. `make`: the canvas the copy is made on; `takes`: whether the message has room. */
async function drawn(t, make, takes = () => true) {
  const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const { code } = await transformWithOxc(readFileSync(new URL('src/components/MarkUp.tsx', app), 'utf8'), 'MarkUp.tsx', { jsx: { runtime: 'automatic' } });
  const react = asData(`${REACT}\n// ${Math.random()}`);
  const said = [], ready = [];
  globalThis.__said = { say: async (words) => void said.push(words), sayReady: () => void ready.push(1) };
  const { MarkUp } = await import(asData(code.replace(/from "react"/, `from "${react}"`).replace(/from "react\/jsx-runtime"/, `from "${asData(JSX)}"`).replace(/from ["']\.\/said["']/, `from "${asData('export const {say, sayReady} = globalThis.__said // ' + Math.random())}"`)));
  const { render, reset } = await import(react);
  Object.assign(globalThis, { window: new EventTarget(), document: { createElement: () => make() } });
  t.after(() => { reset(); delete globalThis.__said; delete globalThis.window; delete globalThis.document; });
  const given = [], flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
  const draw = () => flat(render(() => MarkUp({ img: { naturalWidth: 40, naturalHeight: 30 }, src: 'a', name: 'oak.png', onDone: (f) => takes() ? (given.push(f.name), 'taken') : 'full' })));
  const find = (cls, words) => draw().find((x) => x.props?.className === cls && (!words || x.props.children === words)).props;
  // What stands on the canvas: the lines of the last drawing, each as the places it goes through.
  let lines = [];
  const ink = { clearRect() { lines = []; }, beginPath() { lines.push([]); }, moveTo: (x, y) => lines.at(-1).push(`${x},${y}`), lineTo: (x, y) => lines.at(-1).at(-1) === `${x},${y}` || lines.at(-1).push(`${x},${y}`), stroke() {} };
  const canvas = find('markup-canvas'), at = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 40, height: 30 }), getContext: () => ink };
  canvas.ref.current = at;
  // A pointer as the canvas hears it: what it does, which one, of what kind, and where.
  const point = (what, pointerId, pointerType, clientX, clientY) => find('markup-canvas')[`onPointer${what}`]({ button: 0, preventDefault() {}, currentTarget: at, pointerId, pointerType, clientX, clientY });
  const stroke = () => find('markup-canvas').onPointerDown({ button: 0, preventDefault() {}, currentTarget: at, clientX: 1, clientY: 1 });
  // Whether a word can be pressed. One that cannot says so and keeps the focus: it is never `disabled`.
  const on = (word) => { const b = find('markup-word', word); assert.ok(!('disabled' in b), `${word} would drop the focus`); return b['aria-disabled'] !== true; };
  stroke();
  assert.equal(ready.length, 1, 'the region is there before its first words');
  return { given, said, point, lines: () => lines.map((l) => l.join(' ')), press: (word) => find('markup-word', word).onClick(), role: () => find('markup-said').role, stroke, done: () => find('markup-word', 'Done').onClick(), key: (e) => find('markup-word', 'Done').onKeyDown?.(e), on, state: () => ({ said: find('markup-said').children, done: on('Done'), undo: on('Undo') }) };
}
const canvas = (more) => () => ({ getContext: () => ({ drawImage() {} }), toBlob: (f) => f(new Blob(['x'])), ...more });

for (const [what, make] of [
  ['the browser hands over no copy', canvas({ toBlob: (f) => f(null) })],
  ['the browser refuses to read the picture', canvas({ toBlob() { throw new Error('SecurityError'); } })],
  ['the browser has no canvas to give', canvas({ getContext: () => null })],
]) test(`${what}: the line says that the copy could not be made, the drawing stays, and Done is there again`, async (t) => {
  const p = await drawn(t, make);
  assert.deepEqual(p.state(), { said: '', done: true, undo: true });
  for (const time of ['once', 'and again']) { p.done(); assert.deepEqual([p.state(), p.given], [{ said: NOT_MADE, done: true, undo: true }, []], time); }
  assert.deepEqual([p.said, p.role()], [[NOT_MADE, NOT_MADE], undefined], 'a screen reader is told each time, and by nothing else');
  p.stroke(); assert.equal(p.state().said, '', 'a new stroke takes the line away');
});
test('while the copy is made Done is off and no old line stands; a message with no room says so; a copy that is taken says nothing', async (t) => {
  let hand, room = false;
  const p = await drawn(t, canvas({ toBlob: (f) => (hand = f) }), () => room);
  p.done(); hand(new Blob(['x'])); assert.deepEqual(p.state(), { said: FULL, done: true, undo: true });
  p.done(); assert.deepEqual(p.state(), { said: '', done: false, undo: true });
  hand(new Blob(['x'])); assert.deepEqual(p.said, [FULL, FULL]);
  p.done();
  room = true; hand(new Blob(['x'])); assert.deepEqual([p.state().said, p.given, p.said], ['', ['oak marked.png'], [FULL, FULL]]);
});
test('Undo, Redo and Done that are off say so, and a press on them does nothing', async (t) => {
  let made = 0;
  const p = await drawn(t, canvas({ toBlob: () => void made++ })), words = () => ['Undo', 'Redo', 'Done'].map(p.on);
  assert.deepEqual(words(), [true, false, true]);
  p.press('Redo'); assert.deepEqual([p.lines(), words()], [['1,1'], [true, false, true]]);
  p.press('Undo'); assert.deepEqual([p.lines(), words()], [[], [false, true, false]]);
  p.press('Undo'); p.press('Done'); assert.deepEqual([p.lines(), words(), made], [[], [false, true, false], 0]);
  p.press('Redo'); assert.deepEqual([p.lines(), words()], [['1,1'], [true, false, true]]);
  p.press('Done'); p.press('Done'); p.press('Undo'); assert.deepEqual([p.lines(), p.on('Done'), made], [['1,1'], false, 1], 'one copy at a time');
});
test('Enter held on Done with a full message makes one copy and says the line once; let go and pressed again, one more', async (t) => {
  const p = await drawn(t, canvas(), () => false);
  // A button as a browser has it: each keydown of Enter presses it, unless the page takes the key.
  const enter = (repeat) => { let taken = false; p.key({ key: 'Enter', repeat, preventDefault: () => (taken = true) }); if (!taken) p.done(); };
  for (const repeat of [false, true, true, true]) enter(repeat);
  assert.deepEqual([p.said, p.state()], [[FULL], { said: FULL, done: true, undo: true }]);
  enter(false);
  assert.deepEqual(p.said, [FULL, FULL]);
  let taken = false;
  p.key({ key: 'Tab', repeat: true, preventDefault: () => (taken = true) });
  assert.equal(taken, false, 'no other held key is taken');
});
// Every drawing starts with the stroke `drawn` put there, a dot at 1,1.
test('two fingers at once draw two lines, nothing goes between them, and one lifted leaves the other drawing; a third, later, draws too', async (t) => {
  const p = await drawn(t, canvas());
  p.point('Down', 1, 'touch', 2, 5); p.point('Down', 2, 'touch', 2, 25);
  for (const x of [10, 20]) { p.point('Move', 1, 'touch', x, 5); p.point('Move', 2, 'touch', x, 25); }
  assert.deepEqual(p.lines(), ['1,1', '2,5 10,5 20,5', '2,25 10,25 20,25']);
  p.point('Up', 2, 'touch', 20, 25); p.point('Move', 1, 'touch', 30, 5); p.point('Move', 2, 'touch', 30, 25);
  p.point('Cancel', 1, 'touch', 30, 5); p.point('Move', 1, 'touch', 35, 5);
  p.point('Down', 3, 'touch', 2, 15); p.point('Move', 3, 'touch', 9, 15);
  assert.deepEqual(p.lines(), ['1,1', '2,5 10,5 20,5 30,5', '2,25 10,25 20,25', '2,15 9,15'], 'none grows once its finger is gone');
});
test('the hand that rests while a pen draws: a touch after the pen draws nothing, one from before it keeps its mark and draws no more; the pen lifted, a finger draws', async (t) => {
  const p = await drawn(t, canvas());
  p.point('Down', 1, 'touch', 30, 25); p.point('Down', 7, 'pen', 2, 5); p.point('Down', 2, 'touch', 35, 20);
  p.point('Move', 1, 'touch', 31, 26); p.point('Move', 2, 'touch', 36, 21); p.point('Move', 7, 'pen', 12, 5);
  assert.deepEqual(p.lines(), ['1,1', '30,25', '2,5 12,5']);
  p.point('Up', 7, 'pen', 12, 5); p.point('Down', 3, 'touch', 2, 15); p.point('Move', 3, 'touch', 9, 15);
  assert.deepEqual(p.lines(), ['1,1', '30,25', '2,5 12,5', '2,15 9,15']);
});
test('a line taken away while the button is still down: the rest of that move is drawn nowhere, not on the line before; Redo gives it back as it was', async (t) => {
  const p = await drawn(t, canvas());
  p.point('Down', 1, 'mouse', 2, 5); p.point('Move', 1, 'mouse', 10, 5); p.point('Up', 1, 'mouse', 10, 5);
  p.point('Down', 1, 'mouse', 2, 15); p.point('Move', 1, 'mouse', 10, 15);
  p.press('Undo'); p.point('Move', 1, 'mouse', 30, 28);
  assert.deepEqual(p.lines(), ['1,1', '2,5 10,5']);
  p.press('Redo');
  assert.deepEqual(p.lines(), ['1,1', '2,5 10,5', '2,15 10,15']);
});
test('Done while a finger still draws: a drawing that stays, the message being full, is the one that was copied', async (t) => {
  let hand;
  const p = await drawn(t, canvas({ toBlob: (f) => (hand = f) }), () => false);
  p.point('Down', 1, 'touch', 2, 5); p.point('Move', 1, 'touch', 10, 5);
  p.done(); p.point('Move', 1, 'touch', 30, 5); hand(new Blob(['x'])); p.point('Move', 1, 'touch', 35, 5);
  assert.deepEqual([p.lines(), p.state().said], [['1,1', '2,5 10,5'], FULL]);
  p.point('Down', 2, 'touch', 2, 15); assert.equal(p.lines().length, 3, 'and it can be drawn on again');
});
