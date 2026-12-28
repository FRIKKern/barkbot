// Exercise mergeSettings through the real LoadedPage, including the save queue and Try again.
// The old page has no merge import. It still runs and fails on the stale props it passes to Home.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { setImmediate as drain } from 'node:timers/promises';
import { inOrder } from '../app/src/chat/in-order.ts';
import { renamers } from '../app/src/chat/rename-again.ts';
import { settingNoted, settingWords } from '../app/src/chat/setting-again.ts';
import { pages } from './lib/home-page.mjs';

const file = new URL('../app/src/chat/settings-merge.ts', import.meta.url);
const mergeSettings = existsSync(file) ? (await import(file)).mergeSettings : assert.fail;
const defaults = { sendWithCmdEnter: false, spellCheck: true, notify: true, autoUpdates: true, suggestedHidden: false };
const send = { sendWithCmdEnter: true }, quiet = { notify: false };

async function withPage(t, run, seed = {}) {
  let Page, channel, now = 0, closing = false;
  let data = { bots: [{ id: 'ada', name: 'Ada' }], botId: 'ada', sessions: {}, settings: { ...defaults, ...seed }, readAt: null };
  const saves = [], posts = [], permissions = [];
  const p = await pages(t, {
    createFileRoute: () => ({ component }) => { Page = component; return { useLoaderData: () => data }; },
    useRouter: () => ({ clearCache() {} }), useDescribe: () => ({ lines: {} }), useFleet: () => () => 'idle',
    useUnread: () => [], useKeptUnread: () => [], fleetTurns: () => ({ working: new Map(), ended: new Map() }),
    DEFAULT_PREFS: defaults, mergeSettings, renamers, inOrder, settingNoted, settingWords,
    askToNotify: () => permissions.push('asked'),
    saveSetting: ({ data }) => {
      if (closing) return Promise.resolve(); // a waiting flip may only now reach the front
      const held = Promise.withResolvers();
      saves.push({ data, ...held });
      return held.promise;
    },
  });
  await p.mount('routes/index.tsx');
  const { render, reset } = await import('react');
  const LoadedPage = render(Page).type;
  reset();
  const original = globalThis.BroadcastChannel;
  try {
    globalThis.BroadcastChannel = class {
      constructor(name) { assert.equal(name, 'barkbot.settings'); channel = this; }
      postMessage(message) { posts.push(message); }
      close() {}
    };
    t.mock.method(performance, 'now', () => now);
    t.mock.method(console, 'warn', () => {});
    let home;
    const show = (expected) => {
      // Even the first props handed to Home must be right. Check the following render as well.
      for (const frame of ['first', 'again']) {
        const tree = render(() => LoadedPage({ data }));
        home = tree.props.children.find((x) => x?.props?.children?.props?.onPref).props.children.props;
        assert.deepEqual(home.prefs, { ...defaults, ...expected }, frame);
      }
      return home.prefsNote;
    };
    const begin = (at, values = {}) => {
      if (at !== null) now = at;
      const answer = { ...data, readAt: at, settings: Object.freeze({ ...defaults, ...values }) };
      return (expected) => { data = answer; return show(expected); };
    };
    const flip = async (field, on) => {
      home.onPref(field, on);
      await drain(); // let inOrder start its write, if free
    };
    const hear = (field, on) => channel.onmessage({ data: { field, on } });
    const answer = async (index, at, error) => {
      now = at;
      if (error) saves[index].reject(new Error(error)); else saves[index].resolve();
      await drain(); // promise callbacks, including the next write, have run
    };
    const { readFailed, ...initial } = seed;
    const note = show(initial);
    await run({ begin, show, note, flip, hear, answer, saves, posts });
    await drain();
    assert.deepEqual(permissions, []);
  } finally {
    try {
      closing = true;
      for (const save of saves) save.resolve();
      await drain();
      reset();
    } finally {
      globalThis.BroadcastChannel = original;
      t.mock.restoreAll();
    }
  }
}

test('only a good read clears the initial warning, even with identical switches', (t) =>
  withPage(t, async ({ begin, note, saves, posts }) => {
    assert.match(note, /Your settings could not be read.*first/);
    assert.equal(begin(1, { ...send, readFailed: 'again' })({}), note);
    assert.equal(begin(2)({}), null);
    assert.equal(begin(3, { readFailed: 'later' })({}), null);
    await drain();
    assert.deepEqual([saves, posts], [[], []]);
  }, { readFailed: 'first' }));

test('all five follow the newest good read through late, tied, failed and cached picks', (t) =>
  withPage(t, async ({ begin, posts, saves }) => {
    const all = { ...send, ...quiet, autoUpdates: false, suggestedHidden: true, spellCheck: false };
    const cached = begin(1), slow = begin(2);
    cached({});
    begin(3, all)(all);
    slow(all);
    cached(all);
    begin(3)(all);
    begin(null)(all);
    begin(4, { readFailed: 'offline' })(all);
    begin(5)({});
    await drain();
    assert.deepEqual([posts, saves], [[], []]);
  }));

test('a flip during a read, a flip after it and two independent saves, including a tie at confirmation', (t) =>
  withPage(t, async ({ begin, flip, answer, show, saves }) => {
    begin(0)({});
    const started = begin(1);
    await flip('notify', false);
    show(quiet);
    await flip('sendWithCmdEnter', true);
    show({ ...quiet, ...send });
    assert.deepEqual(saves.map((s) => s.data), [{ field: 'notify', on: false }, { field: 'sendWithCmdEnter', on: true }]);
    await answer(0, 2);
    started({ ...quiet, ...send });
    begin(2)({ ...quiet, ...send }); // same tick as notify's save
    const beforeSave = begin(3);
    await answer(1, 4);
    beforeSave(send); // notify saved before the read, Send saved after it began
    begin(5)({});
  }));

test('off/on/off waits in order, the first off answering cannot release the last off', (t) =>
  withPage(t, async ({ begin, flip, answer, saves, posts }) => {
    await flip('notify', false);
    await flip('notify', true);
    await flip('notify', false);
    assert.deepEqual(posts.map((m) => m.on), [false, true, false]);
    assert.equal(saves.length, 1);
    begin(1)(quiet);
    await answer(0, 2);
    assert.deepEqual(saves.map((s) => s.data.on), [false, false]);
    const cached = begin(3);
    cached(quiet);
    await answer(1, 4);
    cached(quiet);
    begin(5)({});
  }));

test('failed save and Try again keep both value and note through reads, until the current save succeeds', (t) =>
  withPage(t, async ({ begin, flip, answer, saves, show }) => {
    await flip('notify', false);
    begin(1)(quiet);
    await answer(0, 2, 'offline');
    const failure = begin(3, send)({ ...quiet, ...send });
    const [words, button] = failure.props.children;
    assert.match(words, /Desktop notifications.*offline/);
    assert.equal(button.props.children, 'Try again');
    button.props.onClick();
    await drain();
    assert.deepEqual(saves.map((s) => s.data), Array(2).fill({ field: 'notify', on: false }));
    assert.equal(begin(4)(quiet).props.children[1].props['aria-disabled'], true);
    const during = begin(5);
    await answer(1, 6);
    assert.equal(show(quiet), null);
    assert.equal(during(quiet), null);
    begin(7)({});
  }));

test('a heard switch survives older and newer reads and superseded local success, with no echo', (t) =>
  withPage(t, async ({ begin, flip, hear, answer, show, saves, posts }) => {
    await flip('notify', false);
    const old = begin(1, quiet);
    hear('notify', true);
    show({});
    await answer(0, 2);
    old({});
    begin(3, quiet)({});
    hear('notify', false);
    begin(4, send)({ ...quiet, ...send });
    assert.deepEqual(posts, [{ field: 'notify', on: false }]);
    assert.equal(saves.length, 1);
    await flip('notify', true);
    await answer(1, 5);
    begin(6, quiet)(quiet);
  }));
