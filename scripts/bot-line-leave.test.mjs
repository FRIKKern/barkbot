// "Leave the page?" over a description that is not saved (app/src/chat/useDescribe.ts). It asks while the words would be
// lost, and no longer once their bot is gone. Before, a bot removed in another window while its line was saved left its
// note behind, and leaving the page asked for ever. The real hook runs with stand-in React; saves are the test's.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import {REACT} from './lib/conversation-hook.mjs';

const stubs = {react: REACT, './describe': 'export const describeBot = ({data}) => globalThis.__save(data)'};
const hooks = registerHooks({
  resolve: (name, context, next) => (Object.hasOwn(stubs, name) ? next('data:text/javascript,' + encodeURIComponent(stubs[name]), context) : context.parentURL?.includes('/app/src/') && name.startsWith('.') && !name.endsWith('.ts') ? next(name + '.ts', context) : next(name, context)),
  load: (url, context, next) => (url.endsWith('/chat/useDescribe.ts') ? {format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8'))} : next(url, context)),
});
const {render, reset} = await import('react');
const {LINE_GONE, LINE_NOT_KEPT} = await import('../app/src/chat/describe-again.ts');
const {useDescribe} = await import('../app/src/chat/useDescribe.ts');
hooks.deregister();

const ADA = 'ada', BEA = 'bea';
function page(t) {
  Object.assign(globalThis, {window: new EventTarget(), document: {activeElement: null, querySelector: () => null}});
  const calls = [];
  globalThis.__save = (data) => new Promise((ok, no) => calls.push({...data, ok, no}));
  t.after(() => { reset(); for (const k of ['window', 'document', '__save']) delete globalThis[k]; });
  let ids = [ADA, BEA], readAt = 1, whole = true;
  const view = () => { let v; for (let i = 0; i < 3; i++) v = render(() => useDescribe(ids, readAt, whole)); return v; };
  const tick = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); return view(); };
  view();
  return {calls, view, tick, read: (now, all = true) => { ids = now; whole = all; readAt++; return tick(); }, asks: () => { view(); const e = new Event('beforeunload', {cancelable: true}); window.dispatchEvent(e); return e.defaultPrevented; }};
}

test('the bot is removed while its line is saved: the page says so, and leaving asks no more', async (t) => {
  const p = page(t);
  assert.equal(p.asks(), false);
  p.view().describe(ADA, 'Keeps the notes');
  await p.tick();
  assert.equal(p.asks(), true, 'on its way');
  p.calls[0].no(new Error(LINE_GONE));
  assert.equal((await p.tick()).notes[ADA].why, LINE_GONE);
  assert.equal(p.asks(), false);
  assert.deepEqual((await p.read([BEA])).notes, {}, 'the note goes with the bot');
});

for (const why of ['fetch failed', LINE_NOT_KEPT]) test(`a save that only failed (${why}): the words stay, and leaving asks`, async (t) => {
  const p = page(t);
  p.view().describe(ADA, 'Keeps the notes');
  await p.tick();
  p.calls[0].no(new Error(why));
  const v = await p.read([ADA, BEA]);
  assert.deepEqual([v.notes[ADA].name, v.lines[ADA].line], ['Keeps the notes', 'Keeps the notes']);
  assert.equal(p.asks(), true);
  assert.equal(p.calls.length, 1, 'and nothing is sent by itself while the bot is there');
});

test('a save failed, and the bot is not on the page any more: its words are tried once more, and go only if it was removed', async (t) => {
  for (const there of [true, false]) {
    const p = page(t);
    p.view().describe(ADA, 'Keeps the notes');
    await p.tick();
    p.calls[0].no(new Error('fetch failed'));
    await p.tick();
    await p.read([BEA]);
    assert.deepEqual(p.calls[1] && [p.calls[1].id, p.calls[1].description], [ADA, 'Keeps the notes']);
    assert.equal(p.asks(), true, 'not before the answer');
    if (there) p.calls[1].ok(); else p.calls[1].no(new Error(LINE_GONE));
    await p.tick();
    assert.equal(p.asks(), false);
    reset();
  }
});

test('words too long to send, of a bot that is not on the page any more, hold nothing', async (t) => {
  const p = page(t);
  p.view().describe(ADA, 'x'.repeat(161));
  await p.tick();
  assert.equal(p.asks(), true);
  await p.read([BEA], false);
  assert.equal(p.asks(), true, 'but not when some bots could not be read');
  await p.read([BEA]);
  assert.equal(p.asks(), false);
});
