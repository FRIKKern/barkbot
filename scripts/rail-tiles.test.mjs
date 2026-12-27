// The rail (app/src/components/Rail.tsx) draws a bot's tile again only when something it shows has changed. The real rail with a
// stand-in React that keeps what each tile was given, and goes by React's own rule for memo: every prop the same, no drawing.
// No browser, no Barkpark.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url), file = new URL('src/components/Rail.tsx', app).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const REACTS = asData(REACT.replace('memo = (f) => f', 'memo = (f) => ({drawn: f})') + '\nexport function apart(f) { const was = slots; slots = []; try { return render(f) } finally { slots = was } }');
const nothing = () => null;

async function rail(t) {
  const now = { muted: [], hidden: [], draft: [] };
  Object.assign(globalThis, { window: new EventTarget(), cancelAnimationFrame() {} });
  globalThis.__rail = { useMuted: () => now.muted, useHidden: () => now.hidden, useRailOrder: () => [], arrange: (bots) => bots, useHasWords: (id) => now.draft.includes(id), useHover: () => ({ box: null, on: {} }), useTileMenu: () => ({ on: {} }), useRouter: nothing };
  const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const { code } = await transformWithOxc(readFileSync(new URL(file), 'utf8'), 'Rail.tsx', { jsx: { runtime: 'automatic' } });
  const asks = new Map([...code.matchAll(/^import \{([^}]*)\} from ['"]([^'"]+)['"]/gm)].map(([, list, from]) => [from, list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean)]));
  const hooks = registerHooks({
    resolve(from, context, next) {
      if (from === 'react') return next(REACTS, context);
      if (from === 'react/jsx-runtime') return next(asData('export const jsx = (type, props, key) => ({type, props, key}), jsxs = jsx, Fragment = "fragment"'), context);
      if (!context.parentURL?.startsWith(file)) return next(from, context);
      if (from.endsWith('/when')) return next(`${from}.ts`, context);
      return next(asData(asks.get(from).map((n) => `export const ${n} = globalThis.__rail.${n} ?? (() => null)`).join('\n') + `\n// ${Math.random()}`), context);
    },
    load: (url, context, next) => (url.startsWith(file) ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
  });
  const { Rail } = await import(`${file}?${Math.random()}`), { render, reset, apart } = await import(REACTS);
  t.after(() => { reset(); hooks.deregister(); delete globalThis.__rail; delete globalThis.window; delete globalThis.cancelAnimationFrame; });
  const flat = (el) => (!el || typeof el !== 'object' ? [] : Array.isArray(el) ? el.flatMap(flat) : [el, ...flat(el.props?.children)]);
  const had = new Map();
  let elements;
  /** The rail drawn: the bots whose tiles React draws again. */
  const draw = (props) => {
    const again = [];
    elements = flat(render(() => Rail(props)));
    for (const { type, props: given } of elements.filter((x) => x.props?.id)) {
      const was = had.get(given.id), keys = Object.keys({ ...was?.given, ...given });
      if (!type.drawn || !was || keys.some((k) => !Object.is(was.given[k], given[k]))) again.push(given.id);
      had.set(given.id, { type, given });
    }
    return again;
  };
  const forms = () => elements.map(({ type, props }) => typeof type === 'function' ? apart(() => type(props)) : null).filter((x) => x?.type === 'form').map((x) => x.props);
  const button = (id, changes) => {
    const { type, given } = had.get(id);
    return flat(apart(() => (type.drawn ?? type)({ ...given, ...changes }))).find((x) => x.type === 'button').props;
  };
  const says = (id) => button(id)['aria-description'];
  return { now, draw, forms, button, says, given: (id) => had.get(id).given };
}
const NOW = new Date(2026, 10, 20, 14, 30, 0).getTime(), ago = (min) => new Date(NOW - min * 60000).toISOString();
/** All of it made anew at each call, as the page does at each drawing. */
const page = () => ({
  scene: { active: 'main', bots: [{ id: 'main', name: 'BarkBot', main: true }, { id: 'ada', name: 'Ada', shape: 'moon', colour: 'blue' }, { id: 'bea', name: 'Bea' }, { id: 'cy', name: 'Cy' }], previews: { main: 'Hello.', ada: 'Deploy is green', bea: 'Done.' }, previewTimes: { main: ago(300), ada: ago(5), bea: ago(180) } },
  onPick: () => {}, onRename: () => {}, working: [], waiting: [], unread: [], names: {},
});

test('before React a press on another bot submits its id to / and the open bot submits nothing', async (t) => {
  const { draw, forms, button } = await rail(t);
  const p = page(); p.scene.active = 'ada'; draw(p);
  const { type, form, name, value } = button('bea');
  assert.deepEqual({ type, form, name, value }, { type: 'submit', form: 'open-bot', name: 'bot', value: 'bea' });
  assert.deepEqual(forms(), [{ id: 'open-bot', action: '/', method: 'get', hidden: true }]);
  assert.equal(button('ada').type, 'button');
  assert.equal(button('main').type, 'submit');
});

test('React always stops the form first, even for a new tab or a tile without a pick', async (t) => {
  const { draw, button } = await rail(t), did = [];
  window.open = (url) => did.push(url);
  draw({ ...page(), onPick: (id) => did.push(id) });
  const press = (tile, keys = {}) => {
    tile.onClick({ ...keys, preventDefault: () => did.push('stop') });
    return did.splice(0);
  };
  const bea = button('bea');
  assert.deepEqual(press(bea), ['stop', 'bea']);
  assert.deepEqual(press(bea, { metaKey: true }), ['stop', '/?bot=bea']);
  assert.deepEqual(press(bea, { ctrlKey: true }), ['stop', '/?bot=bea']);
  assert.deepEqual(press(button('bea', { onPick: undefined })), ['stop']);
});

test('the page draws itself twelve times and nothing in the rail has changed: no tile is drawn again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const { draw } = await rail(t);
  assert.deepEqual(draw(page()), ['main', 'ada', 'bea', 'cy']);
  for (let n = 0; n < 12; n++) assert.deepEqual(draw(page()), []);
});

for (const [what, change, tiles] of [
  ['a bot has a new last line', (p) => { p.scene.previews.ada = 'Deploy is red'; }, ['ada']],
  ['a bot starts to work', (p) => { p.working = ['bea']; }, ['bea']],
  ['a bot has something unread', (p) => { p.unread = ['cy']; }, ['cy']],
  ['a bot waits for an answer', (p) => { p.waiting = ['ada']; }, ['ada']],
  ['a bot is renamed', (p) => { p.names = { bea: 'Beatrice' }; }, ['bea']],
  ['a bot gets another colour', (p) => { p.scene.bots[1].colour = 'red'; }, ['ada']],
  ['a bot gets another shape', (p) => { p.scene.bots[2].shape = 'moon'; }, ['bea']],
  ['the main bot gets a colour', (p) => { p.scene.bots[0].colour = 'red'; }, ['main']],
  ["a bot's alerts are off", (p, now) => { now.muted = ['cy']; }, ['cy']],
  ['another bot is opened', (p) => { p.scene.active = 'ada'; }, ['main', 'ada']],
]) test(`${what}: ${tiles.join(' and ')} alone`, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const { draw, now } = await rail(t), p = page();
  draw(page()); change(p, now);
  assert.deepEqual(draw(p), tiles);
});

test('"5 min ago" goes by the clock at each drawing of the page, and so does the day', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const { draw, says } = await rail(t);
  const at = (h, m) => { t.mock.timers.setTime(new Date(2026, 10, 20, h, m).getTime()); return draw(page()); };
  draw(page()); assert.deepEqual(['ada', 'bea'].map(says), ['Deploy is green, 5 min ago', 'Done., 3 h ago']);
  assert.deepEqual(at(14, 31), ['ada']); assert.equal(says('ada'), 'Deploy is green, 6 min ago');
  assert.deepEqual(at(15, 24), ['ada']); assert.equal(says('ada'), 'Deploy is green, 59 min ago');
  assert.deepEqual(at(23, 59), ['main', 'ada', 'bea']); assert.deepEqual(['ada', 'bea'].map(says), ['Deploy is green, 9 h ago', 'Done., 12 h ago']);
  assert.deepEqual(at(24, 1), ['main', 'ada', 'bea']); assert.deepEqual(['ada', 'bea'].map(says), ['Deploy is green, Yesterday', 'Done., Yesterday']);
  assert.deepEqual(at(48, 1), ['main', 'ada', 'bea']); assert.equal(says('ada'), 'Deploy is green, Nov 20');
});

test('a tile that is not drawn again still picks and renames by what the page says now', async (t) => {
  const { draw, given } = await rail(t), did = [], one = page(), two = page();
  Object.assign(one, { onPick: () => did.push('old') }); Object.assign(two, { onPick: (id) => did.push(`pick ${id}`), onRename: (id) => did.push(`rename ${id}`) });
  draw(one); const kept = given('ada'); draw(two);
  kept.onPick('ada'); kept.onRename('ada');
  assert.deepEqual(did, ['pick ada', 'rename ada']);
});
