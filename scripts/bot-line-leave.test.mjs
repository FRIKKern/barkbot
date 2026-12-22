// "Leave the page?" over a description that is not saved (app/src/chat/useDescribe.ts). It asks while the words would be
// lost, and no longer once their bot is gone. Before, a bot removed in another window while its line was saved left its
// note behind, and leaving the page asked for ever. Only the server's word that the bot was removed lets the words go, and
// only the person sends them. The real hook runs with stand-in React; saves and that word are the test's.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import {REACT} from './lib/conversation-hook.mjs';

const stubs = {react: REACT, './describe': 'export const describeBot = ({data}) => globalThis.__save(data); export const botGone = ({data}) => globalThis.__gone(data.id)'};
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
  const calls = [], asked = [];
  globalThis.__gone = (id) => new Promise((ok, no) => asked.push({id, ok, no}));
  globalThis.__save = (data) => new Promise((ok, no) => calls.push({...data, ok, no}));
  t.after(() => { reset(); for (const k of ['window', 'document', '__save', '__gone']) delete globalThis[k]; });
  let ids = [ADA, BEA], readAt = 1, last = 1;
  const view = () => { let v; for (let i = 0; i < 3; i++) v = render(() => useDescribe(ids, readAt)); return v; };
  const tick = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); return view(); };
  view();
  // A new list, or, with `at`, one the page kept from before (null: the server's own first one).
  return {calls, asked, view, tick, read: (now, at = ++last) => { ids = now; readAt = at; return tick(); }, asks: () => { view(); const e = new Event('beforeunload', {cancelable: true}); window.dispatchEvent(e); return e.defaultPrevented; }};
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

// A line whose save failed, or one too long to send: `p` is where the page has it unsaved.
const NOTES = 'Keeps the notes', LONG = 'x'.repeat(161);
const unsaved = async (t, line) => {
  const p = page(t);
  p.view().describe(ADA, line);
  await p.tick();
  p.calls[0]?.no(new Error('fetch failed'));
  await p.tick();
  assert.equal(p.asks(), true);
  return p;
};
const kept = (p, line, sent) => {
  const v = p.view();
  assert.deepEqual([v.notes[ADA]?.name, v.lines[ADA]?.line, p.asks()], [line, line, true]);
  assert.equal(p.calls.length, sent, 'nothing is sent but by the person');
};

for (const [what, line, sent] of [['a save failed', NOTES, 1], ['words too long to send', LONG, 0]]) {
  test(`${what}, and an old list from before the bot was made is shown: the words stay, and nothing is sent`, async (t) => {
    const p = await unsaved(t, line);
    await p.read([BEA], null); // Back, to the page as it was first read
    kept(p, line, sent);
    assert.deepEqual(p.asked.map((a) => a.id), [ADA]);
    p.asked[0].ok(false);
    await p.tick();
    kept(p, line, sent);
    await p.read([ADA, BEA]);
    kept(p, line, sent);
    assert.equal(p.asked.length, 1, 'a bot in the list is not asked about');
  });

  test(`${what}, and the list was half read, or the bot cannot be read: the words stay, nothing is sent, and it is asked again at the next list`, async (t) => {
    const p = await unsaved(t, line);
    for (const n of [0, 1]) {
      await p.read([BEA]);
      kept(p, line, sent);
      p.asked[n].no(new Error('fetch failed'));
      await p.tick();
      kept(p, line, sent);
    }
    p.view().again(ADA);
    await p.tick();
    assert.equal(p.calls.length, sent && 2, 'Try again is the person');
    p.calls[1]?.ok(); // or the next test's save waits its turn behind it
    await p.tick();
  });

  test(`${what}, and the server says the bot was removed: the words go, and leaving asks no more`, async (t) => {
    const p = await unsaved(t, line);
    await p.read([BEA]);
    assert.equal(p.asks(), true, 'not before the answer');
    p.asked[0].ok(true);
    const v = await p.tick();
    assert.deepEqual([v.notes, v.lines, p.asks()], [{}, {}, false]);
    assert.equal(p.calls.length, sent);
    await p.read([BEA]);
    assert.equal(p.asked.length, 1, 'and it is asked about no more');
  });
}

test('a save fails only after the bot has left the list: it is asked about then, not at the next list', async (t) => {
  const p = page(t);
  p.view().describe(ADA, NOTES);
  await p.read([BEA]);
  assert.equal(p.asked.length, 0);
  p.calls[0].no(new Error('fetch failed'));
  await p.tick();
  assert.equal(p.asks(), true);
  p.asked[0].ok(true);
  await p.tick();
  assert.equal(p.asks(), false);
});

test('an earlier save that fails late does not bring back a note that was let go', async (t) => {
  const p = page(t);
  p.view().describe(ADA, NOTES);
  await p.tick();
  p.view().describe(ADA, LONG);
  await p.read([BEA]);
  p.asked[0].ok(true);
  await p.tick();
  p.calls[0].no(new Error('fetch failed'));
  assert.deepEqual((await p.tick()).notes, {});
  assert.equal(p.asks(), false);
});
