// A switch kept in this browser that the browser did not keep (app/src/chat/kept-list.ts, under
// chat/mute.ts's Desktop alerts for this bot and chat/hidden.ts's Bots in the rail). The switch keeps
// the pick, and the line is honest: sure ("was not saved in this browser, so a reload will show …")
// when reading before the write or setItem threw, so nothing was written; else "may not have been saved …; reload to see
// what was kept". Try again writes the list once more, busy while it runs. Node only: no browser.
// Most cases use a stand-in browser whose writes each wait for the test to answer them; keptList
// starts each write once the one before it has answered.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { NotKept, focusBack, keptList, keptWords, refusal, storageIO } from '../app/src/chat/kept-list.ts';
import { REACT } from './lib/conversation-hook.mjs';

const source = (p) => readFileSync(new URL(`../app/src/${p}`, import.meta.url), 'utf8');
// A component's own lines, from `from` up to (not with) `to`, with the few TypeScript types they
// carry taken out, so Node can run them against stand-ins (as #1015's Shell wiring test does).
function lines(p, from, to) {
  const src = source(p);
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `${p} still has ${JSON.stringify(from)} … ${JSON.stringify(to)}`);
  return src.slice(a, b)
    .replace(/\b(useState|useRef)<[^()]*?>\(/g, '$1(')
    .replace(/^export /gm, '')
    .replace(/\): string \| null =>/g, ') =>')
    .replace(/\b(\w+): (?:boolean|string|Act|Kept|HTMLElement)\b/g, '$1');
}
// React's hooks as a mounted component sees them: a ref is a box, an effect runs at once and its
// cleanup on unmount(); a state's setter records what it was set to.
function hooks(noteText = (_, text) => text) {
  const cleanups = [];
  const set = { notes: [] };
  return {
    set,
    useRef: (v) => ({ current: v }),
    useEffect: (f) => { const c = f(); if (c) cleanups.push(c); },
    useState: (v) => [v, (x) => {
      set.last = x?.storage ? { ...x, text: noteText(x.storage, x.text) } : x;
      if (set.last?.text) set.notes.push(set.last.text);
    }],
    unmount: () => cleanups.splice(0).forEach((c) => c()),
  };
}
// setTimeout and clearTimeout on a clock the test moves.
function clock() {
  let now = 0;
  let n = 0;
  const due = new Map();
  return {
    setTimeout: (f, ms) => { due.set(++n, { at: now + ms, f }); return n; },
    clearTimeout: (id) => void due.delete(id),
    pending: () => [...due.values()].map((d) => d.at - now),
    to(ms) {
      now = ms;
      for (const [id, d] of [...due].sort((x, y) => x[1].at - y[1].at)) if (d.at <= now) { due.delete(id); d.f(); }
    },
  };
}

const pick = (muted) => `Desktop alerts ${muted ? 'off' : 'on'} for this bot`;
const back = (muted) => (muted ? 'them off' : 'them on');
const words = (list, id) => {
  const n = list.notes().find((x) => x.item === id);
  return n ? keptWords(n, pick(n.inList), back) : null;
};
const tick = () => new Promise((resolve) => setImmediate(resolve));

// A browser holding `held` whose every write waits: answer it with keep() or refuse(sure).
function browser(held = []) {
  const writes = [];
  const io = {
    load: () => [...held],
    write: (list) =>
      new Promise((resolve, reject) => {
        writes.push({
          list,
          keep: () => { held = [...list]; resolve(); },
          refuse: (sure = true, why = 'its storage for this site is full') => reject(new NotKept(sure, why)),
        });
      }),
  };
  // The i-th write, once it has started (writes go one after another, each after a microtask).
  const w = async (i) => {
    for (let n = 0; !writes[i] && n < 50; n++) await tick();
    assert.ok(writes[i], `write ${i} started`);
    return writes[i];
  };
  return { io, writes, w, held: () => held };
}

// A Storage stand-in: `fail` decides what setItem and getItem do.
function storage(fail = {}) {
  const map = new Map();
  return {
    map,
    getItem: (k) => {
      if (fail.get) throw fail.get;
      if (fail.back && map.has(k)) throw fail.back;
      return fail.drift ?? (map.has(k) ? map.get(k) : null);
    },
    setItem: (k, v) => { if (fail.set) throw fail.set; map.set(k, v); },
  };
}

const muted = 'barkbot.mutedBots';
const tab = (s) => keptList(storageIO(muted, () => s));

test('muting Bo before the storage event for Ada keeps both bots muted in both tabs and after reopening', async () => {
  const s = storage();
  const a = tab(s), b = tab(s);
  assert.deepEqual(a.read(), []);
  assert.deepEqual(b.read(), []);
  assert.equal(s.map.size, 0, 'opening the two tabs wrote nothing');
  assert.equal(await a.set('ada', true), 'saved');
  assert.deepEqual(a.read(), ['ada']);
  assert.equal(s.map.get(muted), '["ada"]');
  assert.deepEqual(b.read(), [], 'B has not heard from A yet');
  assert.equal(await b.set('bo', true), 'saved');
  assert.equal(s.map.get(muted), '["ada","bo"]');
  assert.deepEqual(b.read(), ['ada', 'bo']);
  a.reload();
  b.reload();
  assert.deepEqual(a.read(), ['ada', 'bo']);
  assert.deepEqual(b.read(), ['ada', 'bo']);
  assert.deepEqual(tab(s).read(), ['ada', 'bo']);
});

test('Try again turns alerts back on for Ada without muting Cy again after another tab unmuted her', async () => {
  const fail = { set: new DOMException('full', 'QuotaExceededError') };
  const s = storage(fail);
  s.map.set(muted, '["ada","bo","cy"]');
  const a = tab(s), b = tab(s);
  assert.deepEqual(a.read(), ['ada', 'bo', 'cy']);
  assert.deepEqual(a.notes(), []);
  try {
    assert.equal(await a.set('ada', false), 'refused');
  } finally {
    delete fail.set;
  }
  assert.equal(s.map.get(muted), '["ada","bo","cy"]');
  assert.deepEqual(b.read(), ['ada', 'bo', 'cy']);
  assert.equal(await b.set('cy', false), 'saved');
  assert.equal(s.map.get(muted), '["ada","bo"]');
  assert.deepEqual(a.read(), ['bo', 'cy']);
  assert.match(words(a, 'ada'), /was not saved.*Try again/);
  assert.equal(await a.again('ada'), true);
  assert.equal(s.map.get(muted), '["bo"]');
  assert.deepEqual(a.notes(), []);
  assert.deepEqual(a.read(), ['bo']);
  b.reload();
  assert.deepEqual(b.read(), ['bo']);
});

test('a blocked read before a write leaves the other tab’s mute intact for Try again', async () => {
  const fail = {};
  const s = storage(fail);
  s.map.set(muted, '["bo"]');
  const a = tab(s), b = tab(s);
  assert.deepEqual(b.read(), ['bo']);
  assert.deepEqual(a.read(), ['bo']);
  assert.equal(await a.set('ada', true), 'saved');
  assert.equal(s.map.get(muted), '["bo","ada"]');
  assert.deepEqual(b.read(), ['bo']);
  assert.deepEqual(b.notes(), []);
  fail.get = new DOMException('blocked', 'SecurityError');
  try {
    const answer = await b.set('bo', false);
    assert.equal(s.map.get(muted), '["bo","ada"]');
    assert.equal(answer, 'refused');
    assert.match(words(b, 'bo'), /was not saved.*Try again/);
    b.reload(); // A's storage event while B still cannot read the list.
  } finally {
    delete fail.get;
  }
  assert.deepEqual(b.read(), []);
  assert.match(words(b, 'bo'), /was not saved.*Try again/);
  assert.equal(await b.again('bo'), true);
  assert.equal(s.map.get(muted), '["ada"]');
  assert.deepEqual(b.read(), ['ada']);
  assert.deepEqual(b.notes(), []);
});

test('queued rail changes read at write time and keep the order of the other hidden bots', async () => {
  const key = 'barkbot.hiddenBots';
  const s = storage();
  const rail = () => keptList(storageIO(key, () => s));
  s.map.set(key, '[');
  const broken = rail();
  assert.deepEqual(broken.read(), []);
  assert.equal(s.map.get(key), '[');
  assert.equal(await broken.set('cy', true), 'saved');
  assert.equal(s.map.get(key), '["cy"]');

  s.map.set(key, '["cy",null,"ada","bo"]');
  const a = rail(), b = rail();
  assert.deepEqual(a.read(), ['cy', 'ada', 'bo']);
  assert.deepEqual(b.read(), ['cy', 'ada', 'bo']);
  assert.equal(s.map.get(key), '["cy",null,"ada","bo"]');
  const show = a.set('ada', false);
  assert.deepEqual(b.read(), ['cy', 'ada', 'bo']);
  const hide = b.set('dee', true);
  assert.deepEqual(await Promise.all([show, hide]), ['saved', 'saved']);
  assert.equal(s.map.get(key), '["cy","bo","dee"]');
  assert.deepEqual(rail().read(), ['cy', 'bo', 'dee']);
});

test('a write the browser refused keeps the pick on the switch and says for sure what a reload shows, with the cause', async () => {
  const s = storage({ set: new DOMException('full', 'QuotaExceededError') });
  const list = keptList(storageIO('barkbot.mutedBots', () => s));
  const kept = await list.set('ada', true);
  assert.equal(kept, 'refused');
  assert.equal(list.has('ada'), true, 'the switch still reads off');
  assert.equal(s.map.size, 0, 'nothing was written');
  assert.equal(words(list, 'ada'),
    "Desktop alerts off for this bot was not saved in this browser, so a reload will show them on: this browser's storage for this site is full. Clear some of its site data, then Try again.");
});

test("a browser that blocks site data names the browser's site settings as the next step", () => {
  assert.equal(refusal(new DOMException('no', 'SecurityError')),
    "this browser does not let this site keep data. Allow it in the browser's site settings, then Try again");
  assert.equal(refusal(new Error('disk said no')), 'this browser refused it (disk said no). Try again');
  assert.equal(refusal(undefined), 'this browser refused it (this browser gave no reason). Try again');
});

test('a write that does not read back the same is hedged: may not have been saved, reload to see what was kept', async () => {
  const s = storage({ drift: '["someone-else"]' });
  const list = keptList(storageIO('k', () => s));
  assert.equal(await list.set('ada', true), 'unsure');
  assert.equal(list.has('ada'), true);
  const line = words(list, 'ada');
  assert.match(line, /^Desktop alerts off for this bot may not have been saved in this browser; reload to see what was kept: this browser now holds a different list/);
  assert.doesNotMatch(line, /was not saved|will show/);
  const unread = keptList(storageIO('k', () => storage({ back: new DOMException('x', 'SecurityError') })));
  assert.deepEqual(unread.read(), []);
  assert.equal(await unread.set('bea', true), 'unsure');
  assert.match(words(unread, 'bea'), /may not have been saved in this browser; reload to see what was kept: it could not be read back/);
});

test('a sure refusal after a write that may have landed stays hedged until a write reads back whole', async () => {
  const b = browser();
  const list = keptList(b.io);
  const first = list.set('ada', true);
  (await b.w(0)).refuse(false, 'it could not be read back');
  await first;
  const second = list.set('ada', false);
  (await b.w(1)).refuse(true);
  assert.equal(await second, 'unsure', 'the tile says may not, too');
  assert.match(words(list, 'ada'), /^Desktop alerts on for this bot may not have been saved/);
  const third = list.set('ada', true);
  (await b.w(2)).keep();
  assert.equal(await third, 'saved');
  assert.equal(list.notes().length, 0);
  const fourth = list.set('ada', false);
  (await b.w(3)).refuse(true);
  assert.equal(await fourth, 'refused');
  assert.match(words(list, 'ada'), /^Desktop alerts on for this bot was not saved in this browser, so a reload will show them off: /);
});

test('Try again writes the same pick once more, does nothing while it runs, and takes the line away once kept', async () => {
  const b = browser();
  const list = keptList(b.io);
  const flipped = list.set('ada', true);
  (await b.w(0)).refuse();
  await flipped;
  const trying = list.again('ada');
  assert.equal(list.notes()[0].trying, true, 'busy while it runs');
  assert.equal(await list.again('ada'), false, 'a second press does nothing');
  assert.deepEqual((await b.w(1)).list, ['ada']);
  await tick();
  assert.equal(b.writes.length, 2, 'one write for the two presses');
  (await b.w(1)).keep();
  assert.equal(await trying, true);
  assert.deepEqual(list.notes(), []);
  assert.deepEqual(b.held(), ['ada']);
  assert.equal(list.has('ada'), true);
});

test('a Try again that fails again says so in other words, so its alert is heard again', async () => {
  const b = browser();
  const list = keptList(b.io);
  const flipped = list.set('ada', true);
  (await b.w(0)).refuse();
  await flipped;
  const once = words(list, 'ada');
  const trying = list.again('ada');
  (await b.w(1)).refuse();
  assert.equal(await trying, false);
  const twice = words(list, 'ada');
  assert.notEqual(twice, once);
  assert.match(twice, /^Desktop alerts off for this bot was still not saved in this browser after 2 tries, so a reload will show them on: /);
  assert.equal(list.notes()[0].trying, false, 'Try again can be pressed again');
});

test("only a bot's newest pick sets its line: an older pick's refusal says nothing over a newer pick", async () => {
  const b = browser();
  const list = keptList(b.io);
  const off = list.set('ada', true);
  const on = list.set('ada', false);
  assert.equal(list.has('ada'), false, 'the switch shows the newest pick');
  (await b.w(0)).refuse();
  assert.equal(await off, 'refused');
  assert.deepEqual(list.notes(), [], "the older pick's refusal set no line while the newer pick's write runs");
  (await b.w(1)).keep();
  assert.equal(await on, 'saved');
  assert.deepEqual(list.notes(), []);
  // The newer pick refused after the older one was kept: its line says what a reload shows (the older).
  const off2 = list.set('ada', true);
  const second = await b.w(2);
  assert.deepEqual(second.list, ['ada'], 'a write takes the list as it reads when the write starts');
  const on2 = list.set('ada', false);
  second.keep();
  await off2;
  assert.deepEqual(list.notes(), [], "the older pick's kept answer sets no line either");
  (await b.w(3)).refuse();
  await on2;
  assert.equal(list.notes().length, 1);
  assert.equal(list.notes()[0].inList, false);
  assert.equal(words(list, 'ada'), "Desktop alerts on for this bot was not saved in this browser, so a reload will show them off: its storage for this site is full.");
  assert.equal(list.has('ada'), false, 'the switch is never put back');
});

test('a newer pick of the same bot takes its older line away at once', async () => {
  const b = browser();
  const list = keptList(b.io);
  const off = list.set('ada', true);
  (await b.w(0)).refuse();
  await off;
  assert.equal(list.notes().length, 1);
  void list.set('ada', false);
  assert.deepEqual(list.notes(), []);
});

test('(A) bot 1 refused, then bot 2 kept: one write holds the whole list, so bot 1 is saved too and its line goes; bot 2 refused too keeps both lines', async () => {
  const b = browser();
  const list = keptList(b.io);
  const one = list.set('ada', true);
  (await b.w(0)).refuse();
  await one;
  const two = list.set('bea', true);
  (await b.w(1)).keep();
  await two;
  assert.deepEqual(b.held(), ['ada', 'bea'], "bot 1's pick is in the list the browser kept");
  assert.deepEqual(list.notes(), []);

  const c = browser();
  const other = keptList(c.io);
  const a = other.set('ada', true);
  (await c.w(0)).refuse();
  await a;
  const z = other.set('bea', true);
  (await c.w(1)).refuse();
  await z;
  assert.deepEqual(other.notes().map((n) => n.item).sort(), ['ada', 'bea'], "bot 2's refusal leaves bot 1's line standing");
});

test("(B) both bots refused: Try again on either writes both picks, and both lines go only once that write is kept", async () => {
  const b = browser();
  const list = keptList(b.io);
  const one = list.set('ada', true);
  const two = list.set('bea', true);
  (await b.w(0)).refuse();
  (await b.w(1)).refuse();
  await Promise.all([one, two]);
  assert.equal(list.notes().length, 2);
  const again = list.again('ada');
  assert.deepEqual((await b.w(2)).list, ['ada', 'bea'], 'the retry holds every pick still missed');
  (await b.w(2)).refuse();
  await again;
  assert.equal(list.notes().length, 2, 'a failed retry leaves both lines');
  const third = list.again('bea');
  (await b.w(3)).keep();
  assert.equal(await third, true);
  assert.deepEqual(list.notes(), []);
  assert.deepEqual(b.held(), ['ada', 'bea']);
});

test('a refusal of a pick the browser already holds from an earlier write sets no line', async () => {
  const b = browser(['ada']);
  const list = keptList(b.io);
  const on = list.set('ada', false);
  const off = list.set('ada', true);
  (await b.w(0)).refuse();
  (await b.w(1)).refuse();
  assert.equal(await on, 'refused');
  assert.equal(await off, 'saved', 'the browser still holds ada muted, as the switch reads');
  assert.deepEqual(list.notes(), []);
});

test('another tab writing the list keeps an unsaved pick on screen, and drops its line once the list holds it', async () => {
  const b = browser();
  const list = keptList(b.io);
  const off = list.set('ada', true);
  (await b.w(0)).refuse();
  await off;
  // The other tab writes a list without ada: the pick stays, the line too.
  b.writes.length = 0;
  void b.io.write(['cy']).catch(() => {});
  (await b.w(0)).keep();
  await tick();
  list.reload();
  assert.equal(list.has('ada'), true);
  assert.equal(list.has('cy'), true);
  assert.equal(list.notes().length, 1);
  // Then one with ada: the line goes.
  void b.io.write(['cy', 'ada']).catch(() => {});
  (await b.w(1)).keep();
  await tick();
  list.reload();
  assert.deepEqual(list.notes(), []);
});

test('a switch that unmounts stops hearing answers; the store keeps the line for the next one', async () => {
  const b = browser();
  const list = keptList(b.io);
  let heard = 0;
  const stop = list.subscribe(() => heard++);
  const off = list.set('ada', true);
  const before = heard;
  stop();
  (await b.w(0)).refuse();
  await off;
  assert.equal(heard, before, 'no answer reaches the unmounted switch');
  assert.equal(list.notes().length, 1, 'a switch mounted later shows the line');
  const snapshot = list.notes();
  assert.equal(list.notes(), snapshot, 'the same snapshot until something changes');
});

test("after a kept Try again the focus goes back to the switch only while the button had it (or it fell to the page)", () => {
  const body = { id: 'body' };
  const button = { id: 'button' };
  const elsewhere = { id: 'prompt' };
  let focused = 0;
  const to = { focus: () => focused++, isConnected: true };
  focusBack({ activeElement: button, body }, button, to);
  focusBack({ activeElement: body, body }, button, to);
  focusBack({ activeElement: null, body }, button, to);
  assert.equal(focused, 3);
  focusBack({ activeElement: elsewhere, body }, button, to);
  focusBack({ activeElement: body, body }, button, { ...to, isConnected: false });
  focusBack({ activeElement: body, body }, button, null);
  assert.equal(focused, 3, 'focus moved elsewhere, or a switch gone, is left alone');
});

test('the rail and alerts switches say their line through keptList, and no one reverts the pick', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../app/src/${p}`, import.meta.url), 'utf8');
  for (const p of ['chat/mute.ts', 'chat/hidden.ts']) assert.match(read(p), /keptList\(storageIO\(/, p);
  for (const p of ['components/BotAlerts.tsx', 'components/overlays/RailBots.tsx']) {
    const src = read(p);
    assert.match(src, /role="alert"/, p);
    assert.match(src, /aria-disabled=\{note\.trying/, p);
    assert.match(src, /WCAG 3\.3\.1/, p);
  }
});

test('a write that may have landed turns every open line of the list hedged, not only its own', async () => {
  // ada off: the storage is full, nothing written, her line is sure. Then bea off: setItem takes
  // ["ada","bea"] but getItem throws, so the browser may hold ada's pick after all.
  const fail = { set: new DOMException('full', 'QuotaExceededError') };
  const s = storage(fail);
  const list = keptList(storageIO('barkbot.mutedBots', () => s));
  assert.equal(await list.set('ada', true), 'refused');
  assert.match(words(list, 'ada'), /^Desktop alerts off for this bot was not saved in this browser, so a reload will show them on: /);
  delete fail.set;
  assert.deepEqual(list.read(), ['ada']);
  assert.equal(s.map.size, 0);
  fail.back = new DOMException('x', 'SecurityError');
  try {
    assert.equal(await list.set('bea', true), 'unsure');
  } finally {
    delete fail.back;
  }
  assert.equal(s.map.get('barkbot.mutedBots'), '["ada","bea"]', 'the browser holds ada muted after all');
  const ada = list.notes().find((n) => n.item === 'ada');
  assert.equal(ada.sure, false);
  assert.equal(ada.back, null);
  const line = words(list, 'ada');
  assert.match(line, /^Desktop alerts off for this bot may not have been saved in this browser; reload to see what was kept: this browser's storage for this site is full/);
  assert.doesNotMatch(line, /was not saved|will show/, "ada's line no longer says for sure");
  assert.match(words(list, 'bea'), /^Desktop alerts off for this bot may not have been saved/);
  // A sure refusal after it stays hedged too, and the answer says so.
  fail.set = new DOMException('full', 'QuotaExceededError');
  assert.equal(await list.set('cy', true), 'unsure');
  assert.equal(list.notes().every((n) => !n.sure && n.back === null), true);
});

function tileMenuHarness() {
  // useTileMenu's own lines, from its notes' words to its key handlers, run against stand-ins.
  const card = stripTypeScriptTypes(lines('components/BotAlerts.tsx', 'export const ALERTS_OFF', 'export const alertsPick'));
  const words = lines('components/TileMenu.tsx', 'export const MUTE_NOT_SAVED', '\ntype Act');
  const format = new Function(`${words}\nreturn typeof noteText === 'function' ? noteText : undefined;`)();
  const body = lines('components/TileMenu.tsx', '  const [at, setAt] = useState', '  const on = {');
  const make = new Function('d', `const {useState, useRef, useEffect, setTimeout, clearTimeout, setMuted, notifyPermission, copyText, location, document, id, muted, notify, tile, onOpen, onAway, onRename} = d;\n${card}\n${words}\n${body}\nreturn {act, MUTE_NOT_SAVED, MUTE_MAY_NOT};`);
  return ({ muted = false, notify = true } = {}) => {
    const h = hooks(format);
    const t = clock();
    const answers = [];
    const picks = [];
    const hook = make({
      ...h, ...t, id: 'ada', muted, notify, onOpen() {}, onAway() {}, onRename() {},
      notifyPermission: () => 'granted',
      tile: { current: { getBoundingClientRect: () => ({ top: 1 }), focus() {} } },
      setMuted: (id, off) => new Promise((ok) => { picks.push([id, off]); answers.push(ok); }),
      copyText: async () => true,
      location: { origin: 'http://barkbot.test' },
      document: { activeElement: {}, body: {} },
    });
    const answer = async (k) => { answers.shift()(k); await tick(); };
    return { h, t, hook, answer, picks, note: () => h.set.last?.text ?? null };
  };
}

test("the tile menu's note: sure words only for a refusal, hedged for an unsure write, none when kept; 6 s, only while mounted, and a newer note replaces it", async () => {
  const mount = tileMenuHarness();
  const { MUTE_NOT_SAVED, MUTE_MAY_NOT } = mount().hook;
  assert.equal(MUTE_NOT_SAVED, "Not saved in this browser. The bot's Notifications card says why");
  assert.equal(MUTE_MAY_NOT, 'May not have been saved in this browser; reload to see what was kept');

  for (const [k, said] of [['refused', MUTE_NOT_SAVED], ['unsure', MUTE_MAY_NOT], ['saved', null]]) {
    const m = mount();
    m.hook.act('mute');
    await m.answer(k);
    assert.equal(m.note(), said, `a ${k} answer`);
    if (!said) continue;
    m.t.to(5999);
    assert.equal(m.note(), said, 'still there just short of 6 s');
    m.t.to(6000);
    assert.equal(m.note(), null, 'gone at 6 s');
  }

  // Unmounted before the answer: no note, no timer.
  const gone = mount();
  gone.hook.act('mute');
  gone.h.unmount();
  await gone.answer('refused');
  assert.equal(gone.note(), null, 'a tile no longer mounted says nothing');
  assert.deepEqual(gone.t.pending(), []);

  // A newer note from the same menu replaces it, and its own clock holds: Copied (1.5 s) after the
  // 6 s note, and the 6 s note after Copied, whose 1.5 s timer no longer takes it away.
  const m = mount();
  m.hook.act('mute');
  await m.answer('refused');
  m.t.to(1000);
  m.hook.act('copy');
  await tick();
  assert.equal(m.note(), 'Copied');
  assert.deepEqual(m.t.pending(), [1500], "the 6 s note's timer is gone");
  m.t.to(2500);
  assert.equal(m.note(), null);
  m.hook.act('copy');
  await tick();
  m.hook.act('mute');
  await m.answer('unsure');
  assert.equal(m.note(), MUTE_MAY_NOT);
  m.t.to(2500 + 1500);
  assert.equal(m.note(), MUTE_MAY_NOT, "Copied's timer does not take the newer note away");
  m.t.to(2500 + 6000);
  assert.equal(m.note(), null);
});

test('Turn on desktop alerts keeps the bot choice and explains once when Settings still silences every bot', async () => {
  const mount = tileMenuHarness();
  const line = 'Off for every bot in Settings';
  const { MUTE_NOT_SAVED, MUTE_MAY_NOT } = mount().hook;
  const press = async (muted, notify, result, expected) => {
    const m = mount({ muted, notify });
    assert.deepEqual(m.picks, []);
    assert.deepEqual(m.h.set.notes, []);
    assert.equal(m.note(), null);
    m.hook.act('mute');
    assert.deepEqual(m.picks, [['ada', !muted]]);
    await m.answer(result);
    assert.deepEqual(m.h.set.notes, expected ? [expected] : [], JSON.stringify({ muted, notify, result }));
    m.t.to(5999);
    assert.equal(m.note(), expected);
    m.t.to(6000);
    assert.equal(m.note(), null);
  };
  await press(true, true, 'saved', null);
  await press(true, true, 'refused', MUTE_NOT_SAVED);
  await press(true, true, 'unsure', MUTE_MAY_NOT);
  await press(false, false, 'saved', null);
  await press(true, false, 'saved', line);
  await press(true, false, 'refused', `${MUTE_NOT_SAVED}. ${line}`);
  await press(true, false, 'unsure', `${MUTE_MAY_NOT}. ${line}`);
});

// Draw the rail, both tiles and the card in the same hook slots throughout. Only the test
// clock moves time. The menu and the card share one real keptList with writes we answer.
async function mountedAlerts({ id = 'ada', notify = true, held = [], permission = 'granted' } = {}) {
  const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('../app/package.json', import.meta.url)).resolve('vite')).href);
  const src = ['BotAlerts', 'TileMenu', 'Rail'].map((name) => source(`components/${name}.tsx`).replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n');
  const { code } = await transformWithOxc(src, 'Alerts.tsx', { jsx: { runtime: 'classic', development: false } });
  const React = await import('data:text/javascript,' + encodeURIComponent(REACT));
  const b = browser(held), list = keptList(b.io), t = clock();
  const reads = [];
  const deps = {
    React, ...React, ...t, keptWords, focusBack, window: new EventTarget(), document: new EventTarget(), cancelAnimationFrame() {},
    useLitRow: () => ({}), createPortal: (node) => node,
    location: { origin: 'http://barkbot.test' }, copyText: async () => true,
    useMuted: list.read, useMuteNotes: list.notes, setMuted: list.set, muteAgain: list.again,
    useNotifyPermission: () => [permission], notifyPermission: () => { reads.push(permission); return permission; },
    useHidden: () => [], useRailOrder: () => [], arrange: (bots) => bots, useHover: () => ({ on: {} }), useHasWords: () => false,
    useRouter: () => null, Section: 'section', Face: 'face', Preview: 'preview', Tooltip: 'tip', RailEdges: 'edges', Icon: 'icon',
  };
  const { Rail, BotAlerts, Menu } = new Function(...Object.keys(deps), `${code}\nreturn { Rail, BotAlerts, Menu };`)(...Object.values(deps));
  const scene = { active: id, prefs: { notify }, bots: [{ id: 'bea', name: 'Bea', main: true }, { id: 'ada', name: 'Ada' }] };
  const flat = (x) => Array.isArray(x) ? x.flatMap(flat) : x?.props ? [x, ...flat(x.props.children)] : [];
  const text = (x) => Array.isArray(x) ? x.map(text).join('') : x?.props ? text(x.props.children) : typeof x === 'string' ? x : '';
  const draw = () => React.render(() => {
    const tiles = {};
    for (const { type: Tile, props } of flat(Rail({ scene })).filter((x) => x.props.id)) {
      const nodes = flat(Tile(props));
      const button = nodes.find((x) => x.props['data-pick-bot'] === props.id).props;
      button.ref.current ??= { getBoundingClientRect: () => ({ right: 10, top: 1 }), focus() {}, closest: () => null };
      const tip = nodes.find((x) => x.type === 'tip');
      const live = nodes.find((x) => x.props.role === 'status' && x.props['aria-live'] === 'polite');
      assert.ok(tip && live, 'both tile outputs are mounted');
      assert.equal(nodes.filter((x) => x.props.role === 'status').length, 1, 'one status on this tile');
      assert.equal(nodes.filter((x) => x.type === 'tip').length, 1, 'one tip on this tile');
      tiles[props.id] = { button, menu: nodes.find((x) => x.type === Menu), tip, live };
    }
    const card = flat(BotAlerts({ id, notify }));
    assert.ok(card.some((x) => x.props.role === 'switch'), 'the card is mounted even when it has no reason');
    const reasons = card.filter((x) => x.props.role === 'status').map(text);
    // The menu's hooks come last so closing it leaves the tiles and card in their own slots.
    const menu = tiles[id].menu;
    const rows = menu ? flat(Menu(menu.props)).filter((x) => x.props.role === 'menuitem') : [];
    if (!menu) React.unmountChildren();
    return { tiles, rows, reasons, alert: card.find((x) => x.props.role === 'alert'), retry: card.find((x) => x.type === 'button' && text(x) === 'Try again') };
  });
  const open = () => {
    draw().tiles[id].button.onContextMenu({ preventDefault() {} });
    return draw();
  };
  const pick = (action) => open().tiles[id].menu.props.onAct(action);
  const reason = (expected) => {
    const { reasons } = draw();
    assert.deepEqual(reasons, expected ? [expected] : []);
    return reasons[0] ?? '';
  };
  const check = (expected, cardLine) => {
    const { tiles, alert, retry, reasons } = draw();
    assert.deepEqual(Object.keys(tiles), ['bea', 'ada']);
    if (cardLine) {
      assert.match(text(alert), cardLine);
      assert.ok(retry);
    } else {
      assert.equal(alert, undefined);
      assert.equal(retry, undefined);
    }
    for (const [bot, { tip, live }] of Object.entries(tiles)) {
      const words = bot === id ? expected : '';
      assert.deepEqual([!!tip.props.box, text(tip), text(live)], [!!words, words, words], bot);
      if (words && reasons.some((line) => words.endsWith(line))) {
        assert.deepEqual(flat(tip).filter((x) => x.props['aria-hidden'] === 'true').map(text), [words], 'only the live status speaks');
      }
    }
    return tiles[id].live.props.children;
  };
  return { b, t, open, pick, check, reason, reads, text, permit: (value) => { permission = value; },
    retry: () => draw().retry.props.onClick({ currentTarget: {} }), unmount: React.reset };
}

const notSaved = "Not saved in this browser. The bot's Notifications card says why";
const blocked = "Blocked for BarkBot in this browser's site settings";
const unavailable = 'This browser cannot show notifications from BarkBot';

// Keep the menu that was drawn, so a change in the browser cannot give the press a newer drawing.
function alertsRow(m, turn) {
  const menu = m.open();
  const rows = menu.rows.filter((row) => m.text(row) === `Turn ${turn} desktop alerts`);
  assert.equal(rows.length, 1);
  m.check('');
  assert.deepEqual(m.b.writes, []);
  assert.deepEqual(m.reads, []);
  return rows[0].props.onClick;
}

for (const [permission, notify, expected] of [
  ['none', true, unavailable],
  ['none', false, unavailable],
  ['denied', false, 'Off for every bot in Settings'],
  ['denied', true, blocked],
  ['default', true, 'Not allowed by the browser yet'],
  ['granted', true, ''],
]) test(`Turn on matches the card with permission ${permission} and Settings ${notify ? 'on' : 'off'}`, async () => {
  const m = await mountedAlerts({ held: ['ada'], permission, notify });
  try {
    const press = alertsRow(m, 'on');
    press();
    const write = await m.b.w(0);
    assert.deepEqual(write.list, []);
    m.check('');
    write.keep();
    await tick();
    assert.deepEqual(m.b.held(), []);
    const line = m.reason(expected);
    m.check(line);
    assert.deepEqual(m.reads, [permission], 'even a quiet answer checked the current permission once');
    assert.deepEqual(m.t.pending(), line ? [6000] : []);
    m.t.to(5999);
    m.check(line);
    m.t.to(6000);
    m.check('');
  } finally {
    m.unmount();
  }
});

test('Turn off gives no reason even when the card says blocked', async () => {
  const m = await mountedAlerts({ permission: 'denied' });
  try {
    alertsRow(m, 'off')();
    (await m.b.w(0)).keep();
    await tick();
    assert.deepEqual(m.b.held(), ['ada']);
    m.reason(blocked);
    m.check('');
    assert.deepEqual(m.t.pending(), []);
    assert.deepEqual(m.reads, []);
  } finally {
    m.unmount();
  }
});

test('a refused Turn on says the warning first and the blocked reason once, until retry and reopening', async () => {
  const m = await mountedAlerts({ held: ['ada'], permission: 'denied' });
  try {
    alertsRow(m, 'on')();
    (await m.b.w(0)).refuse();
    await tick();
    const line = m.reason(blocked);
    const before = m.check(`${notSaved}. ${line}`, /Desktop alerts on for this bot was not saved/);
    assert.deepEqual(m.t.pending(), [6000]);
    m.t.to(1000);
    m.retry();
    (await m.b.w(1)).keep();
    await tick();
    const after = m.check(line);
    assert.equal(before.at(-1), line);
    assert.equal(after.length, before.length);
    assert.equal(after.at(-1), line);
    assert.deepEqual(m.t.pending(), [5000]);
    m.open();
    m.check('');
  } finally {
    m.unmount();
  }
});

for (const when of ['before the press', 'while saving']) test(`Turn on reads permission once at the answer after a change ${when}`, async () => {
  const m = await mountedAlerts({ held: ['ada'] });
  try {
    const press = alertsRow(m, 'on');
    if (when === 'before the press') m.permit('denied');
    press();
    const write = await m.b.w(0);
    assert.deepEqual(m.reads, [], 'no read until the answer');
    if (when === 'while saving') m.permit('denied');
    write.keep();
    await tick();
    m.check(m.reason(blocked));
    assert.deepEqual(m.reads, ['denied']);
  } finally {
    m.permit('granted');
    m.unmount();
  }
});

test('a kept Try again at one second clears the mounted tile tip, polite status and card until a second refusal', async () => {
  const { b, t, pick, check, retry, unmount } = await mountedAlerts();
  const off = /Desktop alerts off for this bot was not saved/;
  try {
    check('');
    pick('mute');
    const first = await b.w(0);
    assert.deepEqual(first.list, ['ada']);
    first.refuse();
    await tick();
    check(notSaved, off);
    t.to(1000);
    retry();
    const again = await b.w(1);
    assert.deepEqual(again.list, ['ada']);
    check(notSaved, off);
    again.keep();
    await tick();
    assert.deepEqual(b.held(), ['ada']);
    check('');
    pick('mute');
    const second = await b.w(2);
    assert.deepEqual(second.list, []);
    check('');
    second.refuse();
    await tick();
    const on = /Desktop alerts on for this bot was not saved/;
    check(notSaved, on);
    t.to(6999);
    check(notSaved, on);
    t.to(7000);
    check('', on);
  } finally {
    unmount();
  }
});

test('a kept Try again removes only the warning from the main tile and leaves Settings on its original clock', async () => {
  const { b, t, pick, check, retry, unmount } = await mountedAlerts({ id: 'bea', notify: false, held: ['bea'] });
  const reminder = 'Off for every bot in Settings';
  try {
    check('');
    pick('mute');
    (await b.w(0)).refuse();
    await tick();
    const before = check(`${notSaved}. ${reminder}`, /Desktop alerts on for this bot was not saved/);
    t.to(1000);
    retry();
    (await b.w(1)).keep();
    await tick();
    const after = check(reminder);
    assert.equal(before.at(-1), reminder);
    assert.equal(after.length, before.length);
    assert.equal(after.at(-1), reminder, 'the same live child still holds the reminder');
    t.to(5999);
    check(reminder);
    t.to(6000);
    check('');
  } finally {
    unmount();
  }
});

test('a retry that may have written changes the warning, and a kept retry leaves newer copy feedback alone', async () => {
  const { b, t, pick, check, retry, unmount } = await mountedAlerts();
  const unsure = /Desktop alerts off for this bot may still not be saved in this browser after 2 tries/;
  try {
    check('');
    pick('mute');
    (await b.w(0)).refuse();
    await tick();
    check(notSaved, /Desktop alerts off for this bot was not saved/);
    retry();
    (await b.w(1)).refuse(false);
    await tick();
    check('May not have been saved in this browser; reload to see what was kept', unsure);
    pick('copy');
    await tick();
    check('Copied', unsure);
    t.to(1000);
    retry();
    (await b.w(2)).keep();
    await tick();
    check('Copied');
    t.to(1500);
    check('');
  } finally {
    unmount();
  }
});

// The Try again wiring of a switch, run as the component writes it: `again` answers kept, and the
// focus goes back to the switch only while the component is mounted.
for (const [p, from, call, press] of [
  ['components/BotAlerts.tsx', '  const live = useRef(false)', 'muteAgain', (again) => again({ id: 'pressed' })],
  ['components/overlays/RailBots.tsx', '  const live = useRef(false)', 'hiddenAgain', (again) => again('ada', { id: 'pressed' })],
]) {
  test(`${p}: a kept Try again moves the focus while mounted, and not once unmounted`, async () => {
    const body = lines(p, from, '\n  return (\n');
    const make = new Function('d', `const {useRef, useEffect, focusBack, document, ${call}, id, flip, flips, made} = d;\n${body}\nreturn again;`);
    const run = async (unmountFirst) => {
      const h = hooks();
      const moved = [];
      let answer;
      const again = make({
        ...h, id: 'ada', made: [{}], document: {},
        flip: { current: { id: 'switch' } },
        flips: { current: new Map([['ada', { id: 'switch' }]]) },
        focusBack: (_doc, pressed, to) => moved.push([pressed.id, to?.id]),
        [call]: () => new Promise((ok) => { answer = ok; }),
      });
      press(again);
      if (unmountFirst) h.unmount();
      answer(true);
      await tick();
      return moved;
    };
    assert.deepEqual(await run(false), [['pressed', 'switch']], 'mounted: the focus goes back to the switch');
    assert.deepEqual(await run(true), [], 'unmounted: its answer moves no focus');
  });
}
