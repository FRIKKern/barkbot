// Use the conversation's streams and the same choice of separator key as Transcript.
// The page clock and delivery of each row are under the test's control.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {firstUnseen, heardLive, markSeen, markSeenAt, seenAt, seenSeq} from '../app/src/chat/seen.ts';
import {harness} from './lib/conversation-hook.mjs';

const noon = '2026-12-28T12:00:00Z';
const slow = Date.parse('2026-12-28T11:56:00Z'), fast = Date.parse('2026-12-28T12:06:00Z');
const question = {seq: 10, role: 'user', source_markdown: 'Is it ready?', inserted_at: '2026-12-28T11:50:00Z'};
const reply = {seq: 11, role: 'assistant', source_markdown: 'Ready', inserted_at: noon};

async function open(t, at) {
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: at});
  const h = await harness(t, {auto: false});
  assert.equal(h.main().readyState, 0);
  assert.deepEqual(h.view().bubbles, []);
  h.reopen();
  h.stored(question);
  const v = h.view();
  assert.equal(v.ready, true);
  assert.deepEqual(v.bubbles.map((b) => [b.role, b.seq]), [['user', 10]]);
  assert.equal(firstUnseen(v.bubbles, 9, at), null, 'no New on my own message');
  return h;
}

test('a slow clock: the first unseen reply in a later frame of opening history gets New', async (t) => {
  const h = await open(t, slow);
  h.stored(reply);
  h.stored({...reply, seq: 12, source_markdown: 'Here it is'});
  const v = h.view();
  assert.deepEqual(h.replies(v), ['Ready@11', 'Here it is@12']);
  assert.equal(v.bubbles[1].at, noon);
  assert.equal(v.bubbles[2].at, noon);
  assert.equal(firstUnseen(v.bubbles, 10, slow), 'seq-11');
});

test('a fast clock: seen rows and a reply watched live stay read', async (t) => {
  const h = await open(t, fast);
  h.stored(reply);
  const v = h.view();
  assert.deepEqual(h.replies(v), ['Ready@11']);
  assert.equal(v.bubbles[1].at, noon);
  assert.equal(firstUnseen(v.bubbles, 10, fast), 'seq-11');
  assert.equal(firstUnseen(v.bubbles, 11, fast), null);
  assert.equal(firstUnseen(v.bubbles, null, fast), null);
  assert.equal(firstUnseen(v.bubbles, 10, fast, Date.parse(noon)), null);
  assert.equal(firstUnseen(v.bubbles, 10, fast, Date.parse(noon) - 1), 'seq-11');
});

function readLive(h) {
  assert.deepEqual(h.replies(h.view()), []);
  h.say('turn_started');
  h.say('text_delta', {native: {delta: 'Ready'}});
  h.say('turn_completed');
  const v = h.view();
  assert.deepEqual(h.replies(v), ['Ready']);
  assert.equal(heardLive(v.bubbles), true);
  return v;
}

test('a reply heard live has no New line', async (t) => {
  const h = await open(t, fast);
  const v = readLive(h);
  assert.equal(firstUnseen(v.bubbles, 10, fast), null);
});

test('a fast clock: hearing only the end and fetching the reply does not make it opening history', async (t) => {
  const h = await open(t, fast);
  assert.equal(h.streams.length, 1);
  h.say('turn_completed');
  assert.equal(h.streams.length, 2);
  const lookup = h.streams[1];
  assert.equal(lookup.readyState, 0);
  assert.deepEqual(h.replies(h.view()), []);
  lookup.readyState = 1;
  lookup.dispatchEvent(h.row(question));
  lookup.dispatchEvent(h.row(reply));
  const v = h.view();
  assert.deepEqual(h.replies(v), ['Ready@11']);
  assert.deepEqual([v.bubbles[1].key, v.bubbles[1].at], ['seq-11', noon]);
  assert.equal(firstUnseen(v.bubbles, 10, fast), null);
});

test('a reconnect still distinguishes older history from a reply during the drop', async (t) => {
  const h = await open(t, fast);
  h.drop();
  assert.equal(h.view().ready, false);
  h.reopen();
  assert.equal(h.view().ready, true);
  assert.deepEqual(h.replies(h.view()), []);
  h.stored(reply);
  h.stored({...reply, seq: 12, source_markdown: 'Later', inserted_at: '2026-12-28T12:07:00Z'});
  const v = h.view();
  assert.deepEqual(h.replies(v), ['Ready@11', 'Later@12']);
  assert.deepEqual(v.bubbles.slice(1).map((b) => [b.key, b.at]), [['seq-11', noon], ['seq-12', '2026-12-28T12:07:00Z']]);
  assert.equal(firstUnseen(v.bubbles, 10, fast), 'seq-11');
  assert.equal(firstUnseen(v.bubbles, 11, fast), null);
});

// Leave the conversation entirely so the next stream starts a fresh opening replay.
function visitAgain(t, h, row, at) {
  h.pick(null);
  assert.equal(h.main().readyState, 2);
  assert.deepEqual(h.view().bubbles, []);
  h.keep(row);
  t.mock.timers.setTime(at);
  const seen = seenSeq('session'), watched = seenAt('session'), opened = Date.now();
  h.pick('session');
  assert.equal(h.view().ready, false);
  h.reopen();
  const v = h.view();
  assert.equal(v.ready, true);
  return {v, seen, watched, opened};
}

const time = (clock) => Date.parse(`2026-12-28T${clock}Z`);
// Server time: read at 12:00, leave at 12:00:30, return at 12:01.
for (const [clock, read, left, back] of [
  ['slow', '11:56:00', '11:56:30', '11:57:00'],
  ['fast', '12:04:00', '12:04:30', '12:05:00'],
]) test(`four minutes ${clock}: a live read stays read, then a later opening uses sequence again`, async (t) => {
  const h = await open(t, time(read));
  const storage = window.localStorage, kept = new Map();
  window.localStorage = {getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k)};
  try {
    const before = h.view().bubbles;
    markSeen('session', before);
    assert.equal(seenSeq('session'), 10);
    assert.equal(seenAt('session'), null);
    const live = readLive(h);
    markSeenAt('session');
    assert.equal(seenAt('session'), time(read));
    // A conversation that first gets a stored number while live words are still on screen.
    markSeenAt('other');
    markSeen('other', live.bubbles);
    assert.deepEqual([seenSeq('other'), seenAt('other')], [10, time(read)]);
    t.mock.timers.setTime(time(left));
    assert.equal(heardLive(live.bubbles), true);
    markSeenAt('session');
    markSeen('session', before); // another tab showing only the same seq
    assert.equal(seenAt('session'), time(left));

    const {v, seen, watched, opened} = visitAgain(t, h, reply, time(back));
    assert.deepEqual([seen, watched, opened], [10, time(left), time(back)]);
    const rows = v.bubbles;
    assert.deepEqual(h.replies(v), ['Ready@11']);
    assert.deepEqual([rows[1].key, rows[1].at, rows[1].replay], ['seq-11', noon, 'opening']);
    assert.equal(firstUnseen(rows, seen, opened, watched), null, 'already read live');

    const visibility = document.visibilityState;
    try {
      document.visibilityState = 'hidden';
      markSeen('session', rows);
      assert.deepEqual([seenSeq('session'), seenAt('session')], [10, watched]);
    } finally {
      document.visibilityState = visibility;
    }
    markSeen('session', rows);
    assert.equal(seenSeq('session'), 11);
    assert.equal(seenAt('session'), null, 'the newer stored reply retires the live watch');
    assert.equal(seenAt('other'), time(read));
    assert.equal(firstUnseen(rows, seenSeq('session'), opened, seenAt('session')), null);
    assert.equal(firstUnseen(rows, seen, opened, null), 'seq-11', 'the same opening without a live read');
    assert.equal(firstUnseen(rows, seen, opened, watched), null, 'the original snapshot still protects the live read');

    const more = visitAgain(t, h, {...reply, seq: 12, source_markdown: 'Later', inserted_at: '2026-12-28T12:01:30Z'}, opened + 60000);
    assert.deepEqual(h.replies(more.v), ['Ready@11', 'Later@12']);
    assert.deepEqual([more.seen, more.watched, more.v.bubbles[2].at], [11, null, '2026-12-28T12:01:30Z']);
    assert.equal(firstUnseen(more.v.bubbles, more.seen, more.opened, more.watched), 'seq-12');
  } finally {
    window.localStorage = storage;
  }
});
