// Exercise mergeSettings through the real LoadedPage, including the save queue and Try again.
// The old page has no merge import. It still runs and fails on the stale props it passes to Home.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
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

const NOT_SAVED = 'This conversation was not saved to the bot, so a reload may not open it again.';
/** What `screen` needs, for a test that reads the lines in the conversation. `convo`: the conversation, in the test's hands. */
const drawn = (sessionId = null) => {
  const convo = { bubbles: [], ready: true, stored: 'asked', error: null, botState: 'idle', turn: () => ({}) };
  return {
    convo, data: { bot: 'Ada', asked: 'ada', sessionId, startedAt: null, host: { id: 'h', online: true }, voice: {} },
    given: {
      useConversation: () => convo, useDescribe: () => ({ lines: {}, notes: {} }), plainLine: (x) => x,
      draftKept: { load: async () => null, placed() {} }, computerOnline: () => new Promise(() => {}),
      firstUnseen: () => null, seenSeq: () => null, seenAt: () => null, useLocalDay: () => 'today', keptAt: () => null, topOf: () => null,
    },
  };
};
const said = (x) => (Array.isArray(x) ? x.map(said).join('') : typeof x === 'string' ? x : x?.props ? said(x.props.children) : '');
/** Each alert with its place among all that may stand there. The same words in the same place: React keeps the element, and it is not spoken again. */
const alerts = (x, at = '') => (Array.isArray(x) ? x.flatMap((y, i) => alerts(y, `${at}.${y?.key ?? i}`)) : !x?.props ? []
  : [...(x.props.role === 'alert' ? [{ at, is: `${x.type}.${x.props.className}`, words: said(x) }] : []), ...alerts(x.props.children, `${at}/`)]);
const opens = (x) => (Array.isArray(x) ? x.some(opens) : !!x?.props && (x.type?.name === 'Opening' || opens(x.props.children)));
const words = (lines) => lines.map((x) => x.words);
/** What the page hands Home about the settings: the first line of the two in the conversation, or null. Home's own code says which shape it is:
 *  the new one takes `prefsUnread` apart, in the old one `prefsNote` is both. A line the page does not hand over fails here; it is not null. */
const noteOf = ({ type: Home, props: { prefsNote, prefsUnread } }) => {
  assert.notEqual(prefsNote, undefined, 'the page hands Home prefsNote');
  if (!/\bprefsUnread\b/.test(String(Home))) return prefsNote; // the old shape
  assert.notEqual(prefsUnread, undefined, 'the page hands Home prefsUnread');
  return prefsNote === null ? prefsUnread : prefsNote;
};

async function withPage(t, run, seed = {}, more = {}) {
  let Page, channel, now = 0, closing = false;
  let data = { bots: [{ id: 'ada', name: 'Ada' }], botId: 'ada', sessions: {}, settings: { ...defaults, ...seed }, readAt: null, ...more.data };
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
    ...more.given,
  });
  await p.mount('routes/index.tsx');
  const { render, reset, unmountChildren } = await import('react');
  const LoadedPage = render(Page).type;
  reset();
  const loaded = () => {
    const tree = LoadedPage({ data });
    // Before the split, LoadedPage itself returned the fragment containing Home.
    return typeof tree.type === 'function' ? tree.type(tree.props) : tree;
  };
  const Transcript = more.given && (await import(new URL(`../app/src/components/Transcript.tsx?${Math.random()}`, import.meta.url).href)).Transcript;
  const original = globalThis.BroadcastChannel;
  try {
    globalThis.BroadcastChannel = class {
      constructor(name) {
        assert.equal(name, 'barkbot.settings');
        assert.equal(channel, undefined, 'only one settings channel');
        channel = this;
      }
      postMessage(message) { posts.push(message); }
      close() { assert.equal(channel, this); channel = undefined; }
    };
    t.mock.method(performance, 'now', () => now);
    t.mock.method(console, 'warn', () => {});
    let home;
    const show = (expected) => {
      let drawnHome;
      // Even the first props handed to Home must be right. Check the following render as well.
      for (const frame of ['first', 'again']) {
        const tree = render(loaded);
        drawnHome = tree.props.children.find((x) => x?.props?.children?.props?.onPref).props.children;
        home = drawnHome.props;
        assert.deepEqual(home.prefs, { ...defaults, ...expected }, frame);
      }
      return noteOf(drawnHome);
    };
    // The conversation as it is drawn: LoadedPage, its Home and Home's Transcript as one mounted component, so each keeps its state.
    const screen = () => {
      let log;
      for (let i = 0; i < 3; i++) log = render(() => {
        const { type: Home, props } = loaded().props.children.find((x) => x?.props?.children?.props?.onPref).props.children;
        return Transcript(Home(props).props.children.props.transcript.props);
      });
      return { lines: alerts(log), opening: opens(log) };
    };
    const opened = (made) => home.onOpened(made);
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
    const fail = () => {
      const panel = {};
      assert.equal(render(() => LoadedPage({ data: null, failure: panel })), panel);
      unmountChildren(); // ReadyPage leaves. A closed channel misses the other tab's next flip.
      return (field, on) => {
        if (!channel) return false;
        hear(field, on);
        return true;
      };
    };
    const answer = async (index, at, error) => {
      now = at;
      if (error) saves[index].reject(new Error(error)); else saves[index].resolve();
      await drain(); // promise callbacks, including the next write, have run
    };
    const { readFailed, ...initial } = seed;
    const note = show(initial);
    await run({ begin, show, note, flip, hear, fail, answer, saves, posts, screen, opened });
    await drain();
    assert.deepEqual(permissions, []);
  } finally {
    try {
      closing = true;
      for (const save of saves) save.resolve();
      await drain();
      reset();
      assert.equal(channel, undefined, 'leaving the page closes the settings channel');
    } finally {
      globalThis.BroadcastChannel = original;
      t.mock.restoreAll();
    }
  }
}

test('two failures keep the switch owner only for the same known account', async (t) => {
  let Page, data;
  const p = await pages(t, {
    createFileRoute: () => ({ component }) => { Page = component; return { useLoaderData: () => data }; },
    useRouter: () => ({ clearCache() {} }),
  });
  await p.mount('routes/index.tsx');
  const { render, reset } = await import('react');
  const draw = (answer) => { data = answer; return render(Page); };
  const same = (a, b) => a.type === b.type && a.key === b.key;
  const retry = (from, to) => {
    reset();
    const first = draw({ account: from, asked: 'ada', botId: 'ada' });
    const down = draw({ loadFailure: 'unavailable' });
    const again = draw({ loadFailure: 'unavailable' });
    const back = draw({ account: to, asked: 'bea', botId: 'bea' });
    assert.equal(first.props.data.botId, 'ada');
    assert.equal(back.props.data.botId, 'bea');
    assert.ok(same(down, again), 'a second failure keeps the retry panel');
    return same(first, down) && same(again, back);
  };
  assert.equal(retry('one', 'two'), false);
  assert.equal(retry('one', undefined), false);
  assert.equal(retry(undefined, 'one'), false);
  assert.equal(retry(undefined, undefined), false);
  assert.equal(retry('one', 'one'), true);
});

const heardDuringFailure = (t, before) =>
  withPage(t, async ({ hear, show, fail, begin, saves, posts }) => {
    hear('sendWithCmdEnter', before);
    assert.equal(show({ sendWithCmdEnter: before }), null);
    const broadcast = fail();
    const heard = broadcast('sendWithCmdEnter', !before);
    const back = { sendWithCmdEnter: !before, spellCheck: false };
    assert.equal(begin(1, back)(back), null);
    assert.equal(heard, true, 'the second flip reached the page during the failure');
    // A later read can change spelling again, but cannot replace a heard flip.
    assert.equal(begin(2, { sendWithCmdEnter: before })({ sendWithCmdEnter: !before }), null);
    await drain();
    assert.deepEqual([saves, posts], [[], []]);
  }, { sendWithCmdEnter: !before }, { data: { account: 'one' } });

test('hear Send on, fail, hear off, Check again reads off', (t) => heardDuringFailure(t, true));
test('hear Send off, fail, hear on, Check again reads on', (t) => heardDuringFailure(t, false));

test('a refusal during the failure keeps the switch and Try again until the retry saves it', (t) =>
  withPage(t, async ({ flip, show, fail, answer, begin, saves, posts }) => {
    const change = { field: 'sendWithCmdEnter', on: true };
    await flip(change.field, change.on);
    assert.equal(show(send), null);
    assert.deepEqual(saves.map((s) => s.data), [change]);
    fail();
    await answer(0, 1, 'refused');
    const [words, button] = begin(2)(send).props.children;
    assert.match(words, /Send with ⌘↵.*refused/);
    assert.equal(button.props.children, 'Try again');
    assert.equal(saves.length, 1);
    button.props.onClick();
    await drain();
    assert.deepEqual(saves.map((s) => s.data), [change, change]);
    await answer(1, 3);
    assert.equal(show(send), null);
    assert.deepEqual(posts, [change]);
  }, {}, { data: { account: 'one' } }));

test('only a good read clears the initial warning, even with identical switches', (t) =>
  withPage(t, async ({ begin, note, saves, posts }) => {
    assert.match(note, /Your settings could not be read.*first/);
    assert.equal(begin(1, { ...send, readFailed: 'again' })({}), note);
    assert.equal(begin(2)({}), null);
    assert.equal(begin(3, { readFailed: 'later' })({}), null);
    await drain();
    assert.deepEqual([saves, posts], [[], []]);
  }, { readFailed: 'first' }));

test('a saved switch keeps the initial warning, as the others still show the defaults, until a good read', (t) =>
  withPage(t, async ({ begin, note, flip, answer, show, saves }) => {
    const plain = { spellCheck: false };
    assert.match(note, /Your settings could not be read.*first/);
    await flip('spellCheck', false);
    assert.equal(show(plain), note, 'control: before the save is answered');
    assert.deepEqual(saves.map((s) => s.data), [{ field: 'spellCheck', on: false }]);
    await answer(0, 1);
    assert.equal(show(plain), note, 'the save is answered, and Send with ⌘↵ is still a default');
    assert.equal(begin(2, { readFailed: 'again' })(plain), note, 'another read fails');
    assert.equal(begin(3, { ...send, ...plain })({ ...send, ...plain }), null, 'a good read');
  }, { readFailed: 'first' }));

test('control: a good read begun before the save clears the initial warning and leaves the saved switch', (t) =>
  withPage(t, async ({ begin, note, flip, answer, saves }) => {
    assert.match(note, /Your settings could not be read.*first/);
    const during = begin(1, send);
    await flip('spellCheck', false);
    await answer(0, 2);
    assert.deepEqual(saves.map((s) => s.data), [{ field: 'spellCheck', on: false }]);
    assert.equal(during({ ...send, spellCheck: false }), null);
  }, { readFailed: 'first' }));

test('a failed save stands over the initial warning, which is back once Try again has saved the switch', (t) =>
  withPage(t, async ({ note, flip, answer, show, saves }) => {
    assert.match(note, /Your settings could not be read.*first/);
    await flip('notify', false);
    await answer(0, 1, 'offline');
    const [words, button] = show(quiet).props.children;
    assert.match(words, /Desktop notifications.*offline/, 'control: the failed save is told first');
    assert.deepEqual(saves.map((s) => s.data), [{ field: 'notify', on: false }], 'one save before the click');
    button.props.onClick();
    await drain();
    assert.deepEqual(saves.map((s) => s.data), Array(2).fill({ field: 'notify', on: false }));
    await answer(1, 2);
    assert.equal(show(quiet), note, 'the switch is saved, and the others are still defaults');
  }, { readFailed: 'first' }));

test('a conversation that was not saved is told beside the settings that were not read, also once a switch is saved', (t) =>
  withPage(t, async ({ begin, note, opened, screen, flip, answer, saves }) => {
    const plain = { spellCheck: false };
    assert.match(note, /Your settings could not be read.*first/);
    opened({ sessionId: 's-1', startedAt: null, kept: false });
    assert.ok(words(screen().lines).includes(NOT_SAVED), "the conversation's warning is shown");
    assert.deepEqual(words(screen().lines), [NOT_SAVED, note]);
    await flip('spellCheck', false);
    assert.deepEqual(saves.map((s) => s.data), [{ field: 'spellCheck', on: false }]);
    await answer(0, 1);
    assert.deepEqual(words(screen().lines), [NOT_SAVED, note], 'the switch is saved');
    begin(2, plain)(plain);
    assert.deepEqual(words(screen().lines), [NOT_SAVED], 'a good read');
  }, { readFailed: 'first' }, drawn()));

test('a line that comes or goes over the settings warning leaves it as it is, and the other way round; a failed save is told first', (t) => {
  const page = drawn('s-1');
  return withPage(t, async ({ begin, note, show, screen, flip, answer, saves }) => {
    const alone = screen().lines;
    assert.deepEqual(words(alone), [note], 'control: alone');
    await flip('notify', false);
    await answer(0, 1, 'offline');
    const both = screen().lines;
    assert.match(both[0].words, /Desktop notifications.*offline/, 'control: the failed save is told first');
    assert.deepEqual(both.slice(1), alone, 'the warning is still there, the same line in the same place');
    const button = show(quiet).props.children[1];
    assert.deepEqual(saves.map((s) => s.data), [{ field: 'notify', on: false }], 'control: one save before the click');
    button.props.onClick();
    await drain();
    assert.equal(saves.length, 2);
    await answer(1, 2);
    assert.deepEqual(screen().lines, alone, 'the switch is saved');
    page.convo.error = 'Failed send';
    const beside = screen().lines;
    assert.deepEqual(words(beside), ['Failed send', note]);
    begin(3, quiet)(quiet);
    assert.deepEqual(screen().lines, beside.slice(0, 1), 'a good read takes the warning, and the other line stays in its place');
  }, { readFailed: 'first' }, page);
});

test('control: the settings warning alone is one line, and stands for the line of a conversation that opens', (t) =>
  withPage(t, async ({ begin, note, screen }) => {
    assert.match(note, /Your settings could not be read.*first/);
    const { lines, opening } = screen();
    assert.deepEqual(lines.map((x) => [x.is, x.words]), [['p.chat-error', note]]);
    assert.equal(opening, false);
    begin(1)({});
    assert.deepEqual(screen(), { lines: [], opening: true }, 'a good read');
  }, { readFailed: 'first' }, drawn('s-1')));

test('control: a conversation that was not saved, alone, is one line', (t) =>
  withPage(t, async ({ note, opened, screen }) => {
    assert.equal(note, null);
    opened({ sessionId: 's-1', startedAt: null, kept: false });
    assert.deepEqual(screen().lines.map((x) => [x.is, x.words]), [['p.chat-error', NOT_SAVED]]);
  }, {}, drawn()));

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

// Two tabs have separate inOrder queues. Exercise the save and the next load where they meet.
for (const refused of [false, true]) test(`spelling stays on after a reload when the other tab’s earlier save ${refused ? 'fails' : 'lands'} late`, async (t) => {
  const settings = new URL('../app/src/chat/settings.ts', import.meta.url).href;
  const stand = 'data:text/javascript,' + encodeURIComponent(`
    export const createServerFn = () => ({ validator() { return this; }, handler: fn => fn });
    export const prefs = key => key, write = save => save();
    export let bp;
    export const answer = fn => { bp = fn; };
  `);
  const hooks = registerHooks({
    resolve(name, context, next) {
      const mock = context.parentURL === settings && ['@tanstack/react-start', '../server/barkpark', '../server/bots'].includes(name);
      return next(mock ? stand : name, context);
    },
  });
  t.after(() => hooks.deregister());
  const { answer } = await import(stand);
  const { saveSetting, loadSettings } = await import(settings);
  const held = Promise.withResolvers(), kept = {}, writes = [];
  answer(async (key, init) => {
    assert.equal(key, 'barkbot.settings');
    if (!init) return { value: kept };
    const { field, item } = init.json;
    if (field === 'spellCheck' && !item) {
      await held.promise;
      if (refused) throw new Error('refused');
    }
    writes.push([field, item]);
    kept[field] = item;
  });
  const flip = (field, on) => saveSetting({ data: { field, on } });
  const first = flip('spellCheck', false);
  await drain();
  const last = flip('spellCheck', true), other = flip('sendWithCmdEnter', true);
  await drain();
  const independent = kept.sendWithCmdEnter;
  held.resolve();
  await Promise.all([refused ? assert.rejects(first, /refused/) : first, last, other]);
  assert.equal((await loadSettings()).spellCheck, true, 'a reload keeps the second tab’s choice');
  assert.equal(independent, true, 'a different switch did not wait');
  assert.deepEqual(writes.filter(([field]) => field === 'spellCheck').map(([, on]) => on), refused ? [true] : [false, true]);
});
