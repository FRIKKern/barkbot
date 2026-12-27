// The fleet can see the open bot waiting long after its conversation stopped listening.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clock, pages} from './lib/home-page.mjs';

const question = {id: 'q', what: 'AskUserQuestion', detail: null, answering: null, questions: [{question: 'Which day?'}]};
const stored = {...question, stored: true, recovered: false, seq: 3};
const waiting = ['waiting', 'ada', 'Ada'];
const asked = ['ask', 'ada', 'Ada', 'Which day?'];

async function home(t, initial = 'working') {
  const tick = clock(t, 1_800_000_000_000);
  const notes = [], closed = [];
  let muted = false;
  const none = () => {};
  const settled = () => ({mount: none, again: none, pick: none, rename: none});
  const convo = {bubbles: [], botState: initial, ask: null, ready: false, stopped: true, error: null, working: null, picture: none,
    turn: () => ({state: 'idle', runs: false, sentAt: 0, heardAt: 0, endedAt: 0, going: false})};
  const p = await pages(t, {
    useConversation: () => ({...convo}), besideOthers: (x) => x, plainLine: (x) => x, renamer: settled, voiceSaver: settled,
    createFileRoute: () => () => ({}), useRouter: () => ({}), useNavigate: () => none, placeholderFor: () => '',
    computerOnline: () => new Promise(() => {}), draftKept: {load: async () => null, placed: none},
    isMuted: (id) => id === 'ada' && muted,
    notifyWaiting: (id, name) => notes.push(['waiting', id, name]),
    notifyAsk: (id, name, ask) => notes.push(['ask', id, name, ask.questions[0].question]),
    closeWaiting: (...args) => { closed.push(args); },
  });
  const page = await p.mount('routes/index.tsx');
  document.hidden = true;
  page.draw({
    chat: {host: {id: 'h', online: true}, botId: 'ada', bot: 'Ada', bots: [{id: 'ada', name: 'Ada'}], sessionId: 's-1', startedAt: null, sessions: {}},
    openBox: {current: null}, described: {notes: {}}, previews: {}, previewTimes: {}, state: initial, working: [], waitingBots: [], unread: [],
    onOpened: none, onReturn: none, onPick: none, onKeep: none, onDraft: none, prefs: {notify: true}, onPref: none, voice: {}, onVoice: none, onRenamed: none,
  });
  await p.soon();
  return {
    tick, notes, closed,
    see(botState, more = {}) { Object.assign(convo, {botState}, more); page.draw({state: botState}); },
    mute() { muted = true; },
    notify(on) { page.draw({prefs: {notify: on}}); },
  };
}

test('a stopped conversation with no card gives the open bot one waiting alert at 20 s', async (t) => {
  const h = await home(t);
  h.see('blocked');
  h.tick(19_999);
  assert.deepEqual(h.notes, []);
  h.tick(1);
  assert.deepEqual(h.notes, [waiting]);
  h.tick(60_000);
  assert.deepEqual(h.notes, [waiting]);
});

test('a stored question from the extra read gives its words at 20 s, once even on replay', async (t) => {
  const h = await home(t);
  h.see('blocked');
  h.tick(10_000);
  h.see('blocked', {ask: stored});
  h.tick(9_999);
  assert.deepEqual(h.notes, []);
  h.tick(1);
  assert.deepEqual(h.notes, [asked]);
  h.see('blocked', {ask: {...stored, recovered: true}, stopped: false, ready: true});
  assert.deepEqual(h.notes, [asked]);
});

test('unknown and null leave the waiting alert open, idle closes only the fleet alert', async (t) => {
  const h = await home(t);
  h.see('blocked');
  h.tick(20_000);
  const before = h.closed.length;
  h.see('unknown');
  h.see(null);
  assert.deepEqual(h.closed.slice(before), []);
  h.see('idle');
  assert.deepEqual(h.closed.slice(before), [['ada', true]]);
});

test('a bot already blocked on load stays quiet, even with a stored card', async (t) => {
  const h = await home(t, null);
  h.see('blocked');
  h.tick(60_000);
  h.see('blocked', {ask: stored});
  h.tick(60_000);
  assert.deepEqual(h.notes, []);
});

test('a live question heard before blocked is told immediately and only once', async (t) => {
  const h = await home(t);
  h.see('working', {ask: question, stopped: false, ready: true});
  assert.deepEqual(h.notes, [asked]);
  h.see('blocked');
  h.tick(60_000);
  assert.deepEqual(h.notes, [asked]);
});

for (const state of ['unknown', 'blocked']) {
  test(`a live question that is over while the fleet says ${state} gives no later alert`, async (t) => {
    const h = await home(t);
    h.see('working', {ask: question, stopped: false, ready: true});
    h.see('blocked');
    h.tick(5000);
    h.see(state, {ask: null});
    h.tick(60_000);
    assert.deepEqual(h.notes, [asked]);
  });
}

test('a replay during the wait gives the question once with no later fleet alert', async (t) => {
  const h = await home(t);
  h.see('blocked');
  h.tick(16_000);
  h.see('blocked', {ask: {...stored, recovered: true}, stopped: false, ready: true});
  assert.deepEqual(h.notes, [asked]);
  h.tick(60_000);
  assert.deepEqual(h.notes, [asked]);
});

for (const state of ['working', 'idle']) {
  test(`${state} after 5 s cancels a pending alert`, async (t) => {
    const h = await home(t);
    h.see('blocked');
    h.tick(5000);
    h.see(state);
    h.tick(60_000);
    assert.deepEqual(h.notes, []);
  });
}

test('leaving the bot cancels a pending alert', async (t) => {
  const h = await home(t);
  h.see('blocked');
  h.tick(5000);
  (await import('react')).reset();
  h.tick(60_000);
  assert.deepEqual(h.notes, []);
});

for (const change of ['muted', 'off', 'answering']) {
  test(`${change} just before the alert is due keeps it quiet`, async (t) => {
    const h = await home(t);
    h.see('blocked', {ask: change === 'answering' ? stored : null});
    h.tick(19_999);
    if (change === 'muted') h.mute();
    if (change === 'off') h.notify(false);
    if (change === 'answering') h.see('blocked', {ask: {...stored, answering: 'choice'}});
    h.tick(60_000);
    assert.deepEqual(h.notes, []);
  });
}

test('a gap in fleet updates keeps the original deadline and does not start a second timer', async (t) => {
  const h = await home(t, 'idle');
  h.see('unknown');
  h.see('blocked');
  h.tick(5000);
  h.see('unknown');
  h.see(null);
  h.tick(5000);
  h.see('blocked');
  h.tick(10_000);
  assert.deepEqual(h.notes, [waiting]);
  h.tick(60_000);
  assert.deepEqual(h.notes, [waiting]);
});
