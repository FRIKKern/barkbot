// Drive LoadedPage at the boundary where it hands names and clicks to notify.ts.
// Both lists predate the save. The rail keeps the edit even on refusal, for Try again.
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { setImmediate as drain } from 'node:timers/promises';
import { fleetTurns } from '../app/src/chat/fleet-state.ts';
import { NAME_REFUSED, renamers } from '../app/src/chat/rename-again.ts';
import { clock, pages } from './lib/home-page.mjs';

const ada = { id: 'a', name: 'Ada' }, bo = { id: 'b', name: 'Bo' };

async function withPage(t, run, notices = {}) {
  let Page, muted = false, fleet = () => 'idle';
  let data = { botId: 'a', bot: 'Ada', bots: [ada, bo], sessions: { a: 'sa' }, settings: { notify: true }, readAt: null };
  const saves = [], reads = [], alerts = [], visits = [];
  const hold = (calls) => ({ data }) => {
    const request = Promise.withResolvers();
    calls.push({ data, ...request });
    return request.promise;
  };
  const p = await pages(t, {
    createFileRoute: () => ({ component }) => { Page = component; return { useLoaderData: () => data }; },
    useRouter: () => ({ clearCache() {} }), useNavigate: () => (to) => visits.push(to),
    useDescribe: () => ({ lines: {} }), shownLine: (held, read) => held?.line ?? read, // cached lists only
    useFleet: () => fleet, fleetTurns, useUnread: () => [], useKeptUnread: () => [],
    renamers, typedOn: () => 'mark', renameBot: hold(saves), lastMessage: hold(reads), isMuted: (id) => muted && id === 'a',
    notifyWaiting: (id, name, open) => alerts.push({ id, name, open, kind: 'waiting' }),
    notifyReply: (id, name, line, open) => alerts.push({ id, name, line, open, kind: 'reply' }),
    ...notices,
  });
  await p.mount('routes/index.tsx');
  const { render, reset, unmountChildren } = await import('react');
  const LoadedPage = render(Page).type;
  reset();
  const home = () => {
    const page = LoadedPage({ data });
    // LoadedPage hands the drawing to ReadyPage. Before that split it drew the page itself.
    const tree = typeof page.type === 'function' ? page.type(page.props) : page;
    return tree.props.children.find((x) => x?.props?.children?.props?.onRenamed).props.children;
  };
  const draw = (state) => {
    if (state) fleet = (session) => session === 'sa' ? state : 'idle';
    return render(home).props;
  };
  const name = () => draw().chat.bots.find((b) => b.id === 'a')?.name;
  const answer = async (seq, line, expected = line) => {
    assert.equal(reads.length, seq);
    assert.deepEqual(reads[seq - 1].data, { id: 'sa' });
    assert.notEqual(draw().previews.a, line);
    reads[seq - 1].resolve({ seq, line, yours: false });
    await drain();
    assert.equal(draw().previews.a, expected);
  };
  const turn = (before = 1) => {
    assert.deepEqual(draw().working, []);
    assert.deepEqual(draw('working').working, ['a']);
    assert.equal(reads.length, before);
    assert.deepEqual(draw('idle').working, []);
    assert.equal(reads.length, before + 1);
  };
  const pickBo = () => {
    data = { ...data, botId: 'b', bot: 'Bo', bots: [bo, ada] };
    assert.equal(draw().chat.botId, 'b');
  };
  const pickAda = () => { data = { ...data, botId: 'a', bot: 'Ada', bots: [ada, bo] }; return draw(); };
  const visitAda = async (sessionId, visit) => {
    const before = data, { openBox } = draw(), box = openBox.current;
    assert.equal(before.botId, 'b');
    try {
      data = { ...data, sessionId, sessions: { a: sessionId }, host: { id: 'h', online: true }, voice: {} };
      assert.equal(pickAda().chat.botId, 'a');
      openBox.current = { botId: 'a', box: {} };
      await visit(() => render(() => {
        const { type: Home, props } = home();
        return Home(props).props.children.props.transcript.props;
      }));
    } finally {
      openBox.current = box;
      data = before;
      pickBo();
      unmountChildren();
    }
  };
  const rename = () => {
    assert.equal(draw().chat.botId, 'a');
    assert.equal(name(), 'Ada');
    assert.deepEqual(saves, []);
    const saved = draw().onRenamed('a', 'Fern');
    assert.deepEqual(saves.map((s) => s.data), [{ id: 'a', name: 'Fern', account: 'mark' }]);
    assert.equal(name(), 'Fern');
    pickBo();
    assert.equal(name(), 'Fern');
    return async (fail = false) => {
      if (fail) saves[0].reject(new Error(NAME_REFUSED));
      else saves[0].resolve();
      assert.equal(await saved, !fail);
      assert.equal(draw().renameElsewhere?.name, fail ? 'Fern' : undefined);
      assert.equal(name(), 'Fern');
    };
  };
  const click = (note) => {
    assert.equal(draw().chat.botId, 'b');
    assert.deepEqual(visits, []);
    note.open();
    assert.deepEqual(visits, [{ to: '/', search: { bot: 'a' } }]);
  };
  try {
    draw();
    await answer(1, 'Before');
    assert.deepEqual(alerts, []);
    await run({ draw, name, rename, turn, alerts, answer, click, pickBo, reads,
      pickAda, visitAda,
      mute: (on) => { muted = on; },
      list: (bots) => { data = { ...data, bots }; return draw(); },
    });
  } finally {
    for (const save of saves) save.resolve();
    for (const read of reads) read.resolve({ line: '' });
    await drain();
    reset();
  }
}

for (const save of ['saved', 'pending', 'failed']) {
  test(`waiting and turn end after switching to Bo with Ada’s rename ${save}`, (t) =>
    withPage(t, async ({ draw, name, rename, turn, alerts, answer, click, list }) => {
      const finish = rename();
      if (save !== 'pending') await finish(save === 'failed');
      assert.deepEqual(draw().waitingBots, []);
      assert.deepEqual(alerts, []);
      assert.deepEqual(draw('blocked').waitingBots, ['a']);
      assert.equal(alerts.length, 1);
      assert.deepEqual(list([ada, bo]).waitingBots, ['a']);
      assert.equal(alerts.length, 1);
      turn();
      assert.equal(alerts.length, 1);
      await answer(2, 'All done');
      assert.equal(name(), 'Fern');
      const expected = save === 'failed' ? 'Ada' : 'Fern';
      assert.deepEqual(alerts.map(({ kind, id, name, line }) => [kind, id, name, line]), [
        ['waiting', 'a', expected, undefined], ['reply', 'a', expected, 'All done'],
      ]);
      if (save === 'pending') await finish();
      assert.equal(alerts.length, 2);
      click(alerts[0]);
    }));
}

test('a turn read started before the edit uses the name shown when the reply arrives', (t) =>
  withPage(t, async ({ turn, rename, alerts, answer, click }) => {
    turn();
    const finish = rename();
    await finish();
    assert.deepEqual(alerts, []);
    await answer(2, 'Back');
    assert.equal(alerts.length, 1);
    assert.deepEqual([alerts[0].id, alerts[0].name, alerts[0].line], ['a', 'Fern', 'Back']);
    click(alerts[0]);
  }));

test('open, muted and removed bots stay quiet across a pick and a late reply', (t) =>
  withPage(t, async ({ draw, mute, rename, alerts, turn, answer, list }) => {
    assert.deepEqual(draw('blocked').waitingBots, []);
    draw('idle');
    mute(true);
    const finish = rename();
    await finish();
    assert.deepEqual(draw('blocked').waitingBots, ['a']);
    turn();
    await answer(2, 'Muted');
    assert.deepEqual(alerts, []);
    mute(false);
    assert.deepEqual(draw('blocked').waitingBots, ['a']);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].id, 'a');
    turn(2);
    assert.deepEqual(list([bo]).chat.bots.map((b) => b.id), ['b']);
    await answer(3, 'Gone', 'Muted');
    assert.deepEqual(list([bo, ada]).waitingBots, []);
    assert.deepEqual(draw('blocked').waitingBots, ['a']);
    assert.deepEqual(alerts.map((a) => a.kind), ['waiting', 'waiting']);
  }));

test('an earlier reply still alerts while Ada works again without a wait', (t) =>
  withPage(t, async ({ pickBo, draw, turn, alerts, answer }) => {
    pickBo();
    turn();
    assert.deepEqual(draw('working').working, ['a']);
    assert.deepEqual(alerts, []);
    await answer(2, 'All done');
    assert.deepEqual(alerts.map(({ kind, id, line }) => [kind, id, line]), [['reply', 'a', 'All done']]);
  }));

for (const resumed of [false, true]) {
  test(`a slow reply updates the rail without alerting ${resumed ? 'after Ada resumes' : 'while Ada waits'}`, (t) =>
    withPage(t, async ({ pickBo, draw, turn, alerts, answer }) => {
      pickBo();
      turn();
      assert.deepEqual(draw('working').working, ['a']);
      assert.deepEqual(draw().waitingBots, []);
      assert.deepEqual(alerts, []);
      assert.deepEqual(draw('blocked').waitingBots, ['a']);
      const requests = () => alerts.map(({ kind, id, name, line }) => [kind, id, name, line]);
      const waiting = ['waiting', 'a', 'Ada', undefined];
      assert.deepEqual(requests(), [waiting]);
      if (resumed) assert.deepEqual(draw('working').working, ['a']);
      await answer(2, 'All done');
      assert.deepEqual(draw().waitingBots, resumed ? [] : ['a']);
      assert.deepEqual(requests(), [waiting]);
      if (!resumed) assert.deepEqual(draw('working').working, ['a']);
      assert.deepEqual(draw('idle').working, []);
      assert.deepEqual(requests(), [waiting]);
      await answer(3, 'Finished the next turn');
      assert.deepEqual(requests(), [waiting, ['reply', 'a', 'Ada', 'Finished the next turn']]);
    }));
}

// Read 2 is still outstanding when the next turn starts. Its one retry is read 3.
async function retry({ reads, draw }, tick) {
  assert.equal(reads.length, 2);
  assert.deepEqual(reads[1].data, { id: 'sa' });
  reads[1].reject(new Error('Read timed out'));
  await drain();
  assert.equal(draw().previews.a, 'Before');
  tick(1999);
  assert.equal(reads.length, 2);
  tick(1);
  assert.equal(reads.length, 3);
  assert.deepEqual(reads[2].data, { id: 'sa' });
}

// Keep the row number as well as the words. A fresh preview proves this read landed.
async function sameRow({ reads, draw }, number, seq, line) {
  assert.equal(reads.length, number);
  assert.deepEqual(reads[number - 1].data, { id: 'sa' });
  const before = draw().previews;
  assert.equal(before.a, line);
  reads[number - 1].resolve({ seq, line, yours: false });
  await drain();
  const after = draw().previews;
  assert.notEqual(after, before);
  assert.equal(after.a, line);
}

const requests = ({ alerts }) => alerts.map(({ kind, id, line }) => [kind, id, line]);
const waiting = ['waiting', 'a', undefined];

test('a retry sees the new answer early but only its own turn end alerts, once', (t) =>
  withPage(t, async (page) => {
    const { pickBo, draw, turn, answer } = page;
    const tick = clock(t, Date.now());
    pickBo();
    turn();
    assert.deepEqual(draw('working').working, ['a']);
    tick(3000);
    assert.deepEqual(requests(page), []);
    assert.deepEqual(draw('blocked').waitingBots, ['a']);
    assert.deepEqual(requests(page), [waiting]);
    tick(3000);
    assert.deepEqual(draw('working').working, ['a']);
    tick(2000);
    await retry(page, tick);
    await answer(3, 'New answer');
    assert.deepEqual(draw().working, ['a']);
    assert.deepEqual(requests(page), [waiting]);
    assert.deepEqual(draw('idle').working, []);
    assert.deepEqual(requests(page), [waiting]);
    await sameRow(page, 4, 3, 'New answer');
    const once = [waiting, ['reply', 'a', 'New answer']];
    assert.deepEqual(requests(page), once);
    turn(4);
    await sameRow(page, 5, 3, 'New answer');
    assert.deepEqual(requests(page), once);
  }));

test('a retry belongs to the read before the wait and cannot replace the waiting alert', (t) =>
  withPage(t, async (page) => {
    const { pickBo, draw, turn, answer } = page;
    const tick = clock(t, Date.now());
    pickBo();
    turn();
    assert.deepEqual(draw('working').working, ['a']);
    assert.deepEqual(requests(page), []);
    assert.deepEqual(draw('blocked').waitingBots, ['a']);
    await retry(page, tick);
    assert.deepEqual(requests(page), [waiting]);
    await answer(3, 'Earlier reply');
    assert.deepEqual(draw().waitingBots, ['a']);
    assert.deepEqual(requests(page), [waiting]);
    turn(3);
    await answer(4, 'Later reply');
    assert.deepEqual(requests(page), [waiting, ['reply', 'a', 'Later reply']]);
  }));

test('without a wait the retry alerts once even if the next turn reads the same row', (t) =>
  withPage(t, async (page) => {
    const { pickBo, draw, turn, answer } = page;
    const tick = clock(t, Date.now());
    pickBo();
    turn();
    assert.deepEqual(draw('working').working, ['a']);
    await retry(page, tick);
    assert.deepEqual(requests(page), []);
    await answer(3, 'Earlier reply');
    const once = [['reply', 'a', 'Earlier reply']];
    assert.deepEqual(requests(page), once);
    assert.deepEqual(draw('idle').working, []);
    await sameRow(page, 4, 3, 'Earlier reply');
    assert.deepEqual(requests(page), once);
  }));

for (const reason of ['open', 'muted']) {
  test(`a wait cannot revive a reply read with Ada ${reason}`, (t) =>
    withPage(t, async (page) => {
      const { pickBo, pickAda, draw, turn, answer, mute } = page;
      pickBo();
      turn();
      assert.deepEqual(draw('blocked').waitingBots, ['a']);
      assert.deepEqual(requests(page), [waiting]);
      assert.deepEqual(draw('working').working, ['a']);
      const { openBox } = draw(), before = openBox.current;
      try {
        if (reason === 'open') {
          assert.equal(pickAda().chat.botId, 'a');
          openBox.current = { botId: 'a', box: {} }; // Composer's onBox after the pick
        } else mute(true);
        await answer(2, 'Already seen');
        assert.deepEqual(requests(page), [waiting]);
      } finally {
        openBox.current = before;
        mute(false);
        pickBo();
      }
      assert.deepEqual(draw('idle').working, []);
      await sameRow(page, 3, 2, 'Already seen');
      assert.deepEqual(requests(page), [waiting]);
      turn(3);
      await answer(4, 'Fresh reply');
      assert.deepEqual(requests(page), [waiting, ['reply', 'a', 'Fresh reply']]);
    }));
}

function withHeldReply(t, run) {
  const convo = { bubbles: [], ready: true, stored: 'known', turn: () => ({}) };
  return withPage(t, async (page) => {
    const { pickBo, draw, turn, answer } = page;
    const tick = clock(t, Date.now());
    pickBo();
    turn();
    assert.deepEqual(draw('working').working, ['a']);
    assert.deepEqual(requests(page), []);
    assert.deepEqual(draw('blocked').waitingBots, ['a']);
    assert.deepEqual(requests(page), [waiting]);
    await retry(page, tick);
    await answer(3, 'Earlier reply');
    assert.deepEqual(draw().waitingBots, ['a']);
    assert.deepEqual(requests(page), [waiting]);
    const { hidden, visibilityState } = document;
    const focus = Object.getOwnPropertyDescriptor(document, 'hasFocus');
    try {
      document.hasFocus = () => true;
      await run(page, convo);
    } finally {
      Object.assign(document, { hidden, visibilityState });
      if (focus) Object.defineProperty(document, 'hasFocus', focus);
      else delete document.hasFocus;
    }
  }, {
    useConversation: () => convo, useDescribe: () => ({ lines: {}, notes: {} }), plainLine: (x) => x,
    draftKept: { load: async () => null, placed() {}, wentWith() {} },
    computerOnline: async () => ({ online: true }),
  });
}

for (const [what, session, shown, last, alerts] of [
  ['the row Ada showed stays quiet', 'sa', 3, 3, false],
  ['a new row with the same words alerts', 'sa', 3, 4, true],
  ['a matching number in another session leaves the original reply unread', 'other', 3, 3, true],
  ['an earlier row with identical words leaves the reply unread', 'sa', 2, 3, true],
]) {
  test(`after opening Ada between the retry and idle, ${what}`, (t) =>
    withHeldReply(t, async (page, convo) => {
      const { draw, turn, visitAda, reads } = page;
      await visitAda(session, (transcript) => {
        const before = convo.bubbles;
        assert.deepEqual(transcript().bubbles, []);
        const row = { key: 'stored', role: 'assistant', seq: shown, text: 'Earlier reply' };
        try {
          convo.bubbles = [row];
          const log = transcript();
          assert.equal(log.place, session);
          assert.deepEqual(log.bubbles, [row]);
          assert.deepEqual(draw('working').working, session === 'sa' ? ['a'] : []);
        } finally {
          convo.bubbles = before;
        }
      });
      assert.deepEqual(draw().working, ['a']);
      assert.equal(reads.length, 3);
      assert.deepEqual(draw('idle').working, []);
      assert.deepEqual(requests(page), [waiting]);
      await sameRow(page, 4, last, 'Earlier reply');
      const expected = alerts ? [waiting, ['reply', 'a', 'Earlier reply']] : [waiting];
      assert.deepEqual(requests(page), expected);
      turn(4);
      await sameRow(page, 5, last, 'Earlier reply');
      assert.deepEqual(requests(page), expected);
    }));
}

for (const [away, back, alerts] of [
  ['hidden', [], true],
  ['unfocused', [], true],
  ['hidden', ['focus'], true],
  ['hidden', ['show'], true],
  ['hidden', ['show', 'focus'], false],
  ['hidden', ['focus', 'show'], false],
]) {
  test(`Ada’s stored reply lands ${away}, then ${[...back, 'idle'].join(' → ')}`, (t) =>
    withHeldReply(t, async (page, convo) => {
      const { draw, turn, visitAda, reads } = page;
      const focus = (on) => {
        document.hasFocus = () => on;
        window.dispatchEvent(new Event(on ? 'focus' : 'blur'));
      };
      const show = (on) => {
        document.hidden = !on;
        document.visibilityState = on ? 'visible' : 'hidden';
        document.dispatchEvent(new Event('visibilitychange'));
      };
      const expected = alerts ? [waiting, ['reply', 'a', 'Earlier reply']] : [waiting];
      const listeners = () => [getEventListeners(window, 'focus'), getEventListeners(document, 'visibilitychange')];
      const beforeVisit = listeners();
      await visitAda('sa', async (transcript) => {
        const before = convo.bubbles;
        assert.deepEqual(transcript().bubbles, []);
        focus(false);
        if (away === 'hidden') show(false);
        const row = { key: 'stored', role: 'assistant', seq: 3, text: 'Earlier reply' };
        try {
          convo.bubbles = [row];
          const log = transcript();
          assert.equal(log.place, 'sa');
          assert.deepEqual(log.bubbles, [row]);
          // No new render of Home to help either return event. Leave again before idle.
          for (const event of back) {
            if (event === 'show') show(true);
            else focus(true);
          }
          if (document.hasFocus()) focus(false);
          assert.deepEqual(draw('working').working, ['a']);
          assert.equal(reads.length, 3);
          assert.deepEqual(draw('idle').working, []);
          assert.deepEqual(requests(page), [waiting]);
          await sameRow(page, 4, 3, 'Earlier reply');
          assert.deepEqual(requests(page), expected);
        } finally {
          convo.bubbles = before;
        }
      });
      assert.deepEqual(listeners(), beforeVisit);
      turn(4);
      await sameRow(page, 5, 3, 'Earlier reply');
      assert.deepEqual(requests(page), expected);
    }));
}

test('a wait starts while the old reply checks for another window in front', async (t) => {
  let notify;
  await withPage(t, async ({ pickBo, draw, turn, answer }) => {
    // Use the real notify.ts with plain fixture words and a held first Web Locks query.
    const hooks = registerHooks({
      resolve(name, context, next) {
        if (name === './previews' && context.parentURL?.endsWith('/chat/notify.ts')) {
          return next('data:text/javascript,export const oneLine=x=>x,plainLine=oneLine,plainText=oneLine', context);
        }
        return next(name, context);
      },
    });
    try { notify = await import('../app/src/chat/notify.ts'); } finally { hooks.deregister(); }
    const held = Promise.withResolvers(), shown = [];
    let queries = 0;
    const locks = { query: () => ++queries === 1 ? held.promise : Promise.resolve({ held: [] }) };
    class Note {
      static permission = 'granted';
      constructor(title, { body, tag }) { shown.push([title, body, tag]); }
      close() {}
    }
    const hidden = document.hidden;
    const before = ['navigator', 'Notification'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
    try {
      document.hidden = true;
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks } });
      Object.defineProperty(globalThis, 'Notification', { configurable: true, value: Note });
      pickBo();
      turn();
      assert.equal(queries, 0);
      await answer(2, 'All done');
      assert.equal(queries, 1);
      assert.deepEqual(draw('working').working, ['a']);
      assert.deepEqual(shown, []);
      assert.deepEqual(draw('blocked').waitingBots, ['a']);
      await drain();
      assert.equal(queries, 2);
      const waiting = ['Ada is waiting for you', '', 'barkbot:a'];
      assert.deepEqual(shown, [waiting]);
      held.resolve({ held: [] });
      await drain();
      assert.deepEqual(shown, [waiting]);
      turn(2);
      await answer(3, 'New answer');
      assert.deepEqual(shown, [waiting, ['Ada', 'New answer', 'barkbot:a']]);
    } finally {
      held.resolve({ held: [] });
      await drain();
      window.dispatchEvent(new Event('focus'));
      document.hidden = hidden;
      for (const [key, descriptor] of before) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    }
  }, {
    notifyReply: (...args) => notify.notifyReply(...args),
    notifyWaiting: (...args) => notify.notifyWaiting(...args),
    closeWaiting: (...args) => notify.closeWaiting(...args),
  });
});
