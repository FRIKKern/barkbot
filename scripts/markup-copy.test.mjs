// Done in the picture viewer's mark-up (app/src/components/MarkUp.tsx) when no marked copy comes of it: the line says why, the drawing
// stays, and Done can be pressed again. Node only: the real component with a stand-in React and canvas.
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
  const draw = () => flat(render(() => MarkUp({ img: { naturalWidth: 40, naturalHeight: 30 }, src: 'a', name: 'oak.png', onDone: (f) => takes() && !!given.push(f.name) })));
  const find = (cls, words) => draw().find((x) => x.props?.className === cls && (!words || x.props.children === words)).props;
  const canvas = find('markup-canvas'), at = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 40, height: 30 }), getContext: () => null };
  canvas.ref.current = at;
  const stroke = () => find('markup-canvas').onPointerDown({ button: 0, preventDefault() {}, currentTarget: at, clientX: 1, clientY: 1 });
  stroke();
  assert.equal(ready.length, 1, 'the region is there before its first words');
  return { given, said, role: () => find('markup-said').role, stroke, done: () => find('markup-word', 'Done').onClick(), state: () => ({ said: find('markup-said').children, done: !find('markup-word', 'Done').disabled, undo: !find('markup-word', 'Undo').disabled }) };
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
