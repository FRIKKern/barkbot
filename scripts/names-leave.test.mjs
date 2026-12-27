// "Leave the page?" over a bot's name that is not saved (app/src/chat/useNamesLeave.ts, over the savers of chat/rename-again.ts). Before, a
// name on its way, one that was not saved and one still in its field went without a word. The real hook runs with stand-in React.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { REACT } from './lib/conversation-hook.mjs';
import { renamers } from '../app/src/chat/rename-again.ts';

const hooks = registerHooks({
  resolve: (name, context, next) => (name === 'react' ? next('data:text/javascript,' + encodeURIComponent(REACT), context) : next(name, context)),
  load: (url, context, next) => (url.endsWith('/chat/useNamesLeave.ts') ? { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8')) } : next(url, context)),
});
const { render, reset } = await import('react');
const { useNamesLeave } = await import('../app/src/chat/useNamesLeave.ts');
hooks.deregister();

const tick = () => new Promise((r) => setImmediate(r));
/** The page with its list of bots. `field`: the Bot name field, if it is there. */
function page(t, field = null) {
  Object.assign(globalThis, { window: new EventTarget(), document: { activeElement: field, querySelector: (s) => (s === '.who-name' ? field : null) } });
  t.after(() => { reset(); delete globalThis.window; delete globalThis.document; });
  const calls = [];
  const of = renamers((id, name) => new Promise((ok, no) => calls.push({ id, name, ok, no })), () => {}, true);
  let ids = ['uma', 'val'];
  const view = () => { for (let i = 0; i < 2; i++) render(() => useNamesLeave((x) => of.unsaved(x), ids)); };
  view();
  return { calls, of, read: (now) => { ids = now; view(); }, asks: () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; } };
}

test('it asks while a name is on its way, while it is not saved and while Try again runs, and not once it is saved', async (t) => {
  const p = page(t);
  assert.equal(p.asks(), false);
  p.of('uma').rename('uma', 'Uma Two');
  assert.equal(p.asks(), true, 'on its way');
  p.calls[0].no(new Error('fetch failed'));
  await tick();
  assert.equal(p.asks(), true, 'not saved');
  p.of('uma').again();
  assert.equal(p.asks(), true, 'on its way again');
  p.calls[1].ok();
  await tick();
  assert.equal(p.asks(), false);
});

test('of two quick names it asks till the older one is answered and the newer is sent once more', async (t) => {
  const p = page(t);
  p.of('uma').rename('uma', 'Umaa'); p.of('uma').rename('uma', 'Uma');
  p.calls[1].ok();
  await tick();
  assert.equal(p.asks(), true, 'the older one can still land over it');
  p.calls[0].ok();
  await tick();
  assert.deepEqual([p.calls.length, p.asks()], [3, true]);
  p.calls[2].ok();
  await tick();
  assert.equal(p.asks(), false);
});

test("one bot's saved name does not hide another's; a bot that is no more in the list has no line, so it asks nothing of it, till it is there again", async (t) => {
  const p = page(t);
  p.of('uma').rename('uma', 'Uma Two'); p.of('val').rename('val', 'Val Two');
  p.calls[0].no(new Error('fetch failed')); p.calls[1].ok();
  await tick();
  assert.equal(p.asks(), true);
  p.read(['val']);
  assert.equal(p.asks(), false);
  p.read(['uma', 'val']);
  assert.equal(p.asks(), true);
});

test('a name still in its field: the field is left first, which sends it, so it asks; a field the person is not in is left alone', async (t) => {
  let left = 0, p;
  const field = { blur() { left++; document.activeElement = null; p.of('uma').rename('uma', 'In The Field'); } };
  p = page(t, field);
  assert.equal(p.asks(), true);
  assert.deepEqual([left, p.calls.map((c) => c.name)], [1, ['In The Field']]);
  p.calls[0].ok();
  await tick();
  assert.deepEqual([p.asks(), left], [false, 1]);
});

test("the page wires it: over its own savers and its own list, above the part that is made anew for each bot", () => {
  const [above, home] = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8').split('\nfunction Home(');
  assert.match(above, /\n {2}useNamesLeave\(\(ids\) => renames\.current!\.unsaved\(ids\), chat\.bots\.map\(\(b\) => b\.id\)\)\n/);
  assert.doesNotMatch(home, /useNamesLeave/);
});
