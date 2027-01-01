// A turn is over, and how (app/src/chat/useConversation.ts), as Barkpark tells it. A host's failed turn is said as `error`
// (never turn_failed), its text stored first, and the bot's state goes from working or blocked to `unknown`, not `idle`. All
// of it may be said while the page's stream is away. But a living turn can be called unknown too, so the page says only that
// it may have stopped, after a silence, and takes that back at the next sign of life. Node only: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {heldBy} from '../app/src/chat/bot-busy.ts';
import {NO_TURN} from '../app/src/chat/run-failure.ts';
import {statusLine} from '../app/src/chat/status-line.ts';
import {AT, harness} from './lib/conversation-hook.mjs';

const text = {native: {params: {item: {type: 'text'}}}};
const ask = {approval_id: 'ap', native: {tool_name: 'Bash', input: {command: 'ls'}}};
const LIMIT = {native: {kind: 'error', error: {message: 'usage limit'}}};
const NONE = {native: {kind: 'terminal', terminal_state: 'error', error: {message: NO_TURN}}}; // a message got no turn of its own

// `rows`: whether the page's own ask for the stored rows is answered, refused as a 502 is, or ('cut') cut off once they have come.
const page = async (t, {asked = 'Tidy', rows: given = () => true, send = async () => ({accepted: true}), answer = async () => ({})} = {}) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const h = await harness(t, {auto: false, send, answer});
  const {STOPPED_AWAY, NOT_READ, MAYBE_NOT_GOT} = await import('../app/src/chat/useConversation.ts');
  const rows = [], main = () => h.streams.findLast((s) => s.onopen);
  const feed = (s, r) => s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  const say = (kind, more = {}) => main().dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind, ...more})}));
  let heard = 0;
  const p = {
    h, say, rows, STOPPED_AWAY, NOT_READ, MAYBE_NOT_GOT, extra: () => h.streams.filter((s) => !s.onopen).length,
    /** The ask's stored row; `status` changes in place, as Barkpark's does. */
    ask: (status) => { const was = rows.find((r) => r.role === 'approval'); if (was) was.metadata.approval_status = status; else rows.push({seq: rows.length + 1, role: 'approval', source_markdown: 'Bash', inserted_at: AT, metadata: {request_id: 'ap', tool_name: 'Bash', input: {command: 'ls'}, approval_status: status}}); },
    keep: (role, words, attachments) => { rows.push({seq: rows.length + 1, role, source_markdown: words, inserted_at: AT, metadata: {}, attachments}); },
    open: () => { const s = main(); s.readyState = 1; s.onopen(); p.come(); },
    /** The rows not heard yet come. */
    come: () => { for (const r of rows.slice(heard)) feed(main(), r); heard = rows.length; h.view(); },
    drop: () => { const s = main(); s.readyState = 0; s.onerror(); h.view(); },
    begin: () => { h.fleet('working'); say('turn_started'); h.view(); },
    part: (w) => { say('item_started', text); say('text_delta', {native: {delta: w}}); say('item_completed', text); h.view(); },
    pass: (ms) => {
      for (let k = 0; k < ms; k += 20) {
        t.mock.timers.tick(20);
        for (const s of h.streams) if (!s.onopen && s.readyState === 0) { const g = given(p.extra()); if (g) { s.readyState = 1; for (const r of rows) feed(s, r); } if (!g || g === 'cut') { s.readyState = 2; s.onerror?.(); } }
        h.view();
      }
      return h.view();
    },
    said: (v) => v.bubbles.map((b) => (b.role === 'user' ? `> ${b.text}` : b.text)),
    status: (v) => statusLine('Ada', {ask: v.ask, working: v.working, bubbles: v.bubbles, live: true, openedAt: 0, turned: true, awaited: v.awaited}).words,
  };
  if (asked) p.keep('user', asked);
  return p;
};

test('a turn that fails while the stream is away: the line goes, what it had said is there once, and the page says it stopped', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop();
  p.keep('assistant', 'Let me look.\n\nHalf of it.'); p.h.fleet('unknown'); p.pass(3000); p.open();
  const before = p.pass(5000);
  assert.equal(before.working, null, 'the working line is gone');
  assert.equal(before.error, null, 'nothing is said yet: it may live');
  const v = p.pass(7000);
  assert.deepEqual(p.said(v), ['> Tidy', 'Let me look.', 'Half of it.']);
  assert.equal(v.error, p.STOPPED_AWAY);
  assert.equal(v.retry, undefined, 'and no Send again: that is not sure');
  p.begin();
  assert.equal(p.h.view().error, null, 'the next turn takes the line away');
});

test('it fails before it has said anything: the same, after the wait for an answer that does not come', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.drop(); p.h.fleet('unknown'); p.pass(1000); p.open();
  const v = p.pass(60_000);
  assert.equal(v.working, null);
  assert.equal(v.error, p.STOPPED_AWAY);
});

for (const sign of ['words', 'a tool', 'the state']) for (const late of [false, true]) test(`it was called unknown but lives, and ${sign} say${sign === 'words' ? '' : 's'} so ${late ? 'after' : 'before'} the page has: ${late ? 'the line goes' : 'nothing is said'}, and the answer comes whole`, async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(1000); p.open();
  const v = p.pass(late ? 30_000 : 15_000);
  assert.equal(v.error, late ? p.STOPPED_AWAY : null);
  assert.equal(v.retry, undefined, 'no Send again while it may live: the question would go twice');
  if (sign === 'words') p.say('text_delta', {native: {delta: 'All of'}});
  else if (sign === 'a tool') p.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'LS', input: {}}}}});
  else p.h.fleet('working');
  const on = p.pass(15_000);
  assert.equal(on.error, null);
  p.h.fleet('working'); p.say('text_delta', {native: {delta: ' it.'}}); p.keep('assistant', 'Let me look.\n\nAll of it.'); p.h.fleet('idle'); p.say('turn_completed');
  const end = p.pass(20_000);
  assert.deepEqual(p.said(end), ['> Tidy', 'Let me look.', 'All of it.']);
  assert.equal(end.error, null);
  assert.equal(end.working, null);
});

const waits = (p) => { p.open(); p.begin(); p.h.fleet('blocked'); p.say('approval_requested', ask); p.ask('pending'); assert.equal(p.h.view().ask?.id, 'ap'); };
test('the bot\'s computer dies while it asks for leave, in a drop: its row is canceled, and the card goes', async (t) => {
  const p = await page(t); waits(p); p.drop(); p.h.fleet('unknown'); p.ask('canceled'); p.pass(1000); p.open();
  const v = p.pass(60_000);
  assert.equal(v.ask, null);
  assert.equal(v.working, null);
  assert.equal(v.error, p.STOPPED_AWAY);
});

for (const later of ['nothing more', 'blocked again, in a second drop', 'blocked again, after it']) for (const answered of [true, false]) test(`the bot is called unknown while its card waits, and the connection blinks; then ${later}${answered ? '' : ', and the ask for the rows is refused'}: the card stays, nothing says the bot stopped, and it can be answered`, async (t) => {
  const p = await page(t, {rows: () => answered}); waits(p); p.h.fleet('unknown'); p.h.view();
  p.drop(); assert.equal(p.h.view().ask?.id, 'ap', 'not in the drop'); p.pass(1000); p.open();
  if (later.includes('second')) p.pass(5000), p.drop(), p.h.fleet('blocked'), p.pass(1000), p.open();
  if (later.includes('after')) p.pass(5000), p.h.fleet('blocked');
  const v = p.pass(90_000);
  assert.equal(v.ask?.id, 'ap');
  assert.notEqual(v.error, p.STOPPED_AWAY);
  await v.answer('allow'); p.h.view(); p.say('control_completed', {native: {operation: 'answer_approval'}});
  assert.equal(p.h.view().ask, null);
});

test('an answer is stored in the middle of a turn whose card waits, and the bot is called unknown in a drop: the card stays while its row waits', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.h.fleet('blocked'); p.say('approval_requested', ask); p.ask('pending'); p.h.view();
  p.drop(); p.keep('assistant', 'Let me look.'); p.h.fleet('unknown'); p.pass(500); p.open();
  assert.equal(p.pass(60_000).ask?.id, 'ap');
  p.ask('canceled'); p.drop(); p.pass(500); p.open(); p.say('error', LIMIT);
  assert.equal(p.pass(1000).ask, null);
});

test('a card read from its stored row, left alone until the bot is called unknown and the row is canceled: it goes, and is not back when the bot asks for something else', async (t) => {
  const p = await page(t); p.ask('pending'); p.h.fleet('blocked'); p.open();
  assert.equal(p.pass(1000).ask?.id, 'ap');
  p.pass(60_000); p.ask('canceled'); p.h.fleet('unknown');
  assert.equal(p.pass(60_000).ask, null);
  p.h.fleet('blocked');
  assert.equal(p.pass(1000).ask, null);
});
// A card heard of only from its stored row: another message gets no turn of its own while it waits, and the bot is called unknown for that.
const crossed = (p) => { p.keep('user', 'And this'); p.h.fleet('unknown'); };
const allowed = {native: {operation: 'answer_approval'}};
test('a page is opened on a card that waits, its person lets it wait for over two minutes and then writes in the box instead: the message gets no turn of its own, and the card stays and can be answered', async (t) => {
  const p = await page(t); p.ask('pending'); p.h.fleet('blocked'); p.open(); assert.equal(p.pass(1000).ask?.id, 'ap');
  assert.equal(heldBy(p.h.view().turn()), 'bot'); p.pass(125_000); assert.equal(heldBy(p.h.view().turn()), null, 'Enter is free');
  assert.equal(await p.h.view().send('Yes, go on'), null);
  p.keep('user', 'Yes, go on'); p.h.fleet('unknown'); p.say('error', NONE);
  const v = p.pass(60_000);
  assert.equal(v.error, p.MAYBE_NOT_GOT);
  assert.equal(v.ask?.id, 'ap');
  await v.answer('allow'); p.h.view(); p.say('control_completed', allowed);
  assert.equal(p.h.view().ask, null);
});
for (const when of ['away', 'back', 'back, its row read before']) test(`the bot asks in a drop, and another message gets no turn of its own while the card waits (said with the stream ${when}): the card is there, it can be answered, and the turn goes on`, async (t) => {
  const p = await page(t); p.open(); p.begin(); p.drop(); p.ask('pending'); p.h.fleet('blocked');
  if (when === 'away') crossed(p);
  p.pass(500); p.open();
  if (when !== 'away') { if (when !== 'back') p.pass(1000); crossed(p); p.say('error', NONE); }
  const v = p.pass(60_000);
  assert.equal(v.ask?.id, 'ap');
  assert.equal(p.status(v), 'Ada asks to run a command');
  assert.notEqual(v.error, p.STOPPED_AWAY);
  await v.answer('allow'); p.h.view(); p.ask('allowed'); p.h.fleet('working'); p.say('control_completed', allowed); p.h.view();
  assert.equal(p.h.view().ask, null);
  assert.ok(p.h.view().working, 'the same turn goes on');
  p.part('All tidy.'); p.keep('assistant', 'All tidy.'); p.h.fleet('idle'); p.say('turn_completed');
  const end = p.pass(20_000);
  assert.equal(end.working, null);
  assert.equal(end.ask, null);
  assert.ok(p.said(end).includes('All tidy.'));
});
test('a page is opened on a card that waits, and the bot is called unknown since another message got no turn of its own: the card is there', async (t) => {
  const p = await page(t); p.ask('pending'); p.keep('user', 'And this'); p.h.fleet('unknown'); p.open();
  assert.equal(p.pass(30_000).ask?.id, 'ap');
});
test('a card read from its row was answered on the phone, the bot is called unknown, and the rows are refused once: they are asked for again, and the card goes', async (t) => {
  const p = await page(t, {rows: (n) => n > 1}); p.ask('pending'); p.h.fleet('blocked'); p.open(); assert.equal(p.pass(1000).ask?.id, 'ap');
  assert.equal(p.extra(), 0);
  p.ask('allowed'); p.h.fleet('unknown'); assert.equal(p.pass(500).ask?.id, 'ap', 'refused: it stands');
  assert.equal(p.pass(5000).ask, null);
  assert.equal(p.extra(), 2);
});
for (const when of ['heard at once', 'said while the stream is away']) test(`a card read from its row, and its turn fails (${when}): its row is canceled, and the card goes`, async (t) => {
  const p = await page(t); p.ask('pending'); p.h.fleet('blocked'); p.open(); assert.equal(p.pass(1000).ask?.id, 'ap');
  if (when !== 'heard at once') p.drop();
  p.h.fleet('unknown'); p.ask('canceled');
  if (when !== 'heard at once') p.pass(500), p.open();
  assert.equal(p.pass(15_000).ask, null);
});
test('a card read from its row is answered on the phone in a drop, and then another message gets no turn of its own: the card does not come back', async (t) => {
  const p = await page(t); p.ask('pending'); p.h.fleet('blocked'); p.open(); assert.equal(p.pass(1000).ask?.id, 'ap');
  p.drop(); p.ask('allowed'); p.h.fleet('working'); p.pass(200); crossed(p);
  for (let k = 0; k < 10; k++) assert.equal(p.pass(100).ask, null, 'not in the drop');
  p.open(); assert.equal(p.pass(15_000).ask, null);
});
test('the rows are read again while a card waits, an old card that was never answered among them: it stands all the while, and an answer on its way stays so', async (t) => {
  let ok; const p = await page(t, {rows: () => false, answer: () => new Promise((r) => (ok = r))});
  p.rows.push({...p.rows[0], seq: 2, role: 'approval', metadata: {request_id: 'old', tool_name: 'Bash', input: {command: 'pwd'}, approval_status: 'pending'}});
  p.keep('assistant', 'Hello.');
  p.rows.push({...p.rows[0], seq: 4, role: 'approval', metadata: {request_id: 'ap', tool_name: 'Bash', input: {command: 'ls'}, approval_status: 'pending'}});
  p.h.fleet('blocked'); p.open(); assert.equal(p.pass(1000).ask?.id, 'ap');
  void p.h.view().answer('allow'); p.h.view(); crossed(p);
  for (const r of p.rows) {
    p.h.streams.findLast((s) => s.onopen).dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
    const {ask: a} = p.h.view();
    assert.deepEqual([a?.id, a?.answering], ['ap', 'allow'], `row ${r.seq}`);
  }
  ok({});
});
for (const source of ['live', 'stored']) for (const answered of [true, false]) {
  test(`a ${source} question behind the reconnect cursor: ${answered ? 'answered on the phone' : 'still waiting'}`, async (t) => {
    const p = await page(t);
    const input = {questions: [{question: 'Which day?', options: ['Monday', 'Tuesday']}]};
    const metadata = {request_id: 'day', tool_name: 'AskUserQuestion', input, approval_status: 'pending'};
    if (source === 'live') {
      p.open(); p.begin(); p.h.fleet('blocked');
      p.say('approval_requested', {approval_id: 'day', native: {tool_name: 'AskUserQuestion', input}});
      p.h.view(); p.drop(); p.pass(1000);
    } else p.h.fleet('blocked');
    p.rows.push({seq: 2, role: 'question', inserted_at: AT, metadata});
    p.open();
    const card = p.pass(1000).ask;
    assert.deepEqual([card.id, card.seq, !!card.stored, card.answering], ['day', 2, source === 'stored', null]);
    p.drop();
    if (answered) {
      Object.assign(metadata, {approval_status: 'allowed', answers: {'Which day?': 'Tuesday'}});
      p.h.fleet('working');
    }
    p.pass(1000); p.open();
    const v = p.pass(5000);
    if (answered) assert.equal(v.ask, null, 'the phone already answered this question');
    else assert.deepEqual([v.ask?.id, v.ask?.answering], ['day', null]);
    assert.deepEqual(v.bubbles.filter(b => b.answered).map(b => b.answered.label), answered ? ['Tuesday'] : []);
  });
}
for (const [source, status] of [['live', 'allowed'], ['stored', 'allowed'], ['live', 'pending'], ['live', 'confirmed before the read']]) {
  test(`Allow while reconnecting on a ${source} card after reading its row: ${status}`, async (t) => {
    const calls = [];
    const p = await page(t, {answer: async (...args) => { calls.push(args); return {answered: true}; }});
    if (source === 'live') { waits(p); p.drop(); p.pass(1000); }
    else { p.ask('pending'); p.h.fleet('blocked'); }
    p.open();
    const card = p.pass(1000).ask;
    assert.equal(card.seq, 2);
    assert.equal(!!card.stored, source === 'stored');
    p.drop();
    await p.h.view().answer('allow');
    assert.equal(p.h.view().ask.answering, 'allow');
    // A decision stored during the drop changes the row in place, behind the cursor.
    if (status === 'allowed') { p.ask('allowed'); p.h.fleet('working'); }
    p.pass(1000); p.open();
    // The live event can also beat a lookup that still carries the old pending row.
    if (status === 'confirmed before the read') p.say('control_completed', allowed);
    const v = p.pass(60_000);
    if (status !== 'pending') {
      assert.equal(v.ask, null, 'no disabled buttons while the bot works');
      assert.deepEqual(v.bubbles.filter(b => b.answered).map(b => b.answered.decision), ['allow']);
    } else {
      assert.equal(v.ask?.answering, 'allow');
      assert.ok(!v.bubbles.some(b => b.answered));
      await v.answer('deny');
    }
    assert.deepEqual(calls, [['session', 'ap', 'allow']]);
  });
}
test('a card is answered on the phone in a drop, and the bot asks again in it: the new card takes the place of the old', async (t) => {
  const p = await page(t); waits(p); p.drop(); p.pass(200); p.open(); p.pass(1000); p.drop(); // its row has been read, and does not come again
  p.ask('allowed'); p.rows.push({...p.rows[1], seq: 3, metadata: {...p.rows[1].metadata, request_id: 'two', approval_status: 'pending'}}); p.pass(500); p.open();
  assert.equal(p.pass(1000).ask?.id, 'two');
});

for (const words of [['Tidied.'], []]) test(`a card is up, the turn ends well in a drop ${words.length ? 'with an answer' : 'and says nothing'}, and that the bot is idle is said only once the stream is back: the card goes`, async (t) => {
  const p = await page(t, {rows: () => false}); waits(p); p.drop(); words.forEach((w) => p.keep('assistant', w)); p.pass(500); p.open();
  assert.equal(p.pass(1000).ask?.id, 'ap', 'blocked still, as far as the page knows');
  p.h.fleet('idle');
  assert.equal(p.pass(15_000).ask, null);
});
for (const [when, again] of [['away'], ['back'], ['back', 'blocked']]) test(`half an answer is stored while a card waits, and the page takes it for the turn's end; the card is answered on the phone, and the turn ends well in a second drop, which is said with the stream ${when}${again ? ', after the bot was called blocked again' : ''}: the card goes, its answered form is there, and Enter is free`, async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.h.fleet('blocked'); p.say('approval_requested', ask); p.ask('pending'); p.h.view();
  p.drop(); p.keep('user', 'From the phone'); p.keep('assistant', 'Let me look.'); p.h.fleet('unknown'); p.pass(500); p.open();
  assert.equal(p.pass(20_000).ask?.id, 'ap', 'it may wait still');
  if (again) p.h.fleet(again), p.pass(1000);
  p.drop(); p.ask('allowed'); p.keep('assistant', 'All tidy.');
  if (when === 'away') p.h.fleet('idle');
  p.pass(500); p.open(); p.h.fleet('idle');
  const v = p.pass(5000);
  assert.equal(v.ask, null);
  assert.equal(heldBy(v.turn()), null);
  assert.deepEqual(p.said(v).filter(Boolean), ['> Tidy', '> From the phone', 'Let me look.', 'All tidy.']);
  assert.deepEqual(v.bubbles.filter((b) => b.answered).map((b) => b.answered.decision), ['allow']);
  assert.equal(v.error, null);
});
test('a long, silent tool, a blink, and then a message gets no turn of its own: the turn lives, so its line stays and holds Enter till it ends', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'LS', input: {}}}}}); p.h.view();
  p.drop(); p.pass(500); p.open(); p.pass(1000);
  p.say('error', NONE); p.h.fleet('unknown');
  const v = p.pass(60_000);
  assert.equal(p.h.line(v), 'Listing files');
  assert.equal(heldBy(v.turn()), 'bot');
  p.part('All tidy.'); p.keep('assistant', 'Let me look.\n\nAll tidy.'); p.h.fleet('idle'); p.say('turn_completed');
  const end = p.pass(5000);
  assert.deepEqual([end.working, p.said(end)], [null, ['> Tidy', 'Let me look.', 'All tidy.']]);
});
for (const after of [200, 15_000]) for (const half of [false, true]) test(`the same, but the bot is called unknown first, and that a message gets no turn is heard ${after / 1000} s later${half ? ', what was said so far being stored' : ''}: the turn lives, its line is up, and nobody hears that the bot replied till it has`, async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); if (half) p.keep('assistant', 'Let me look.'); p.pass(500); p.open(); p.pass(1000);
  p.h.fleet('unknown'); p.pass(after); p.say('error', NONE);
  const v = p.pass(60_000);
  assert.deepEqual([p.h.line(v), p.status(v), v.error], ['', 'Ada is working', p.MAYBE_NOT_GOT]);
  assert.equal(heldBy(v.turn()), 'bot');
  p.part('All tidy.'); p.keep('assistant', half ? 'All tidy.' : 'Let me look.\n\nAll tidy.'); p.h.fleet('idle'); p.say('turn_completed');
  const end = p.pass(5000);
  assert.deepEqual([end.working, p.status(end), p.said(end)], [null, 'Ada replied', ['> Tidy', 'Let me look.', 'All tidy.']]);
});
for (const opened of ['in the turn', 'before it']) test(`a card is answered on a page opened ${opened}: the same turn goes on, its line is up, and the answered card is no reply`, async (t) => {
  const p = await page(t);
  if (opened === 'before it') waits(p); else p.h.fleet('blocked'), p.open(), p.say('approval_requested', ask);
  await p.h.view().answer('allow'); p.h.view(); p.h.fleet('working'); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view();
  const v = p.pass(10_000);
  assert.equal(p.status(v), 'Ada is working');
  assert.equal(v.bubbles.at(-1).answered.decision, 'allow');
  p.keep('assistant', 'Tidied.'); p.part('Tidied.'); p.h.fleet('idle'); p.say('turn_completed');
  assert.equal(p.status(p.pass(5000)), 'Ada replied');
});
test('a card is answered after a drop in which the page took its turn for over: that turn lives', async (t) => {
  const p = await page(t); waits(p); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open(); p.pass(30_000);
  assert.equal(p.h.view().working, null);
  await p.h.view().answer('allow'); p.say('control_completed', {native: {operation: 'answer_approval'}}); p.h.view();
  const v = p.pass(30_000);
  assert.deepEqual([p.status(v), v.error, heldBy(v.turn())], ['Ada is working', null, 'bot']);
});
test('a message gets no turn of its own, and the turn that lives works on and fails in the next drop: its line goes, and the page says it may have stopped', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.drop(); p.pass(500); p.open(); p.pass(1000);
  p.say('error', NONE); p.h.fleet('unknown'); p.drop();
  p.h.fleet('working'); p.pass(500); p.keep('assistant', 'Half of'); p.h.fleet('unknown'); p.pass(500); p.open();
  assert.equal(p.pass(5000).working, null);
  p.h.view().dismiss();
  const v = p.pass(20_000);
  assert.deepEqual([v.working, v.error, p.said(v)], [null, p.STOPPED_AWAY, ['> Tidy', 'Half of']]);
});
test('the same, but it ends well in that drop, and the next turn fails in it: the line goes', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.drop(); p.pass(500); p.open(); p.pass(1000);
  p.say('error', NONE); p.h.fleet('unknown'); p.drop(); p.pass(200);
  p.keep('assistant', 'All tidy.'); p.h.fleet('idle'); p.pass(200);
  p.keep('user', 'From the phone'); p.h.fleet('working'); p.pass(200); p.keep('assistant', 'Half of'); p.h.fleet('unknown'); p.pass(500); p.open();
  const v = p.pass(20_000);
  assert.deepEqual([v.working, p.said(v)], [null, ['> Tidy', 'All tidy.', '> From the phone', 'Half of']]);
});
test('a message gets no turn of its own, and what is said of the bot comes late, first that it works and then that it is unknown: the turn lives, and its line stays', async (t) => {
  const p = await page(t); p.open(); p.say('turn_started'); p.h.view(); p.drop(); p.pass(500); p.open(); p.pass(1000);
  p.say('error', NONE); p.h.fleet('working'); p.pass(200); p.h.fleet('unknown');
  const v = p.pass(60_000);
  assert.deepEqual([p.h.line(v), p.status(v)], ['', 'Ada is working']);
});
for (const [order, first] of [['before', true], ['after', false]]) for (const word of ['before', 'after']) test(`a turn follows straight after another, and that the bot was idle and works again is said ${order} the first one's end is heard; a message gets no turn of its own, which is heard ${word} the bot is called unknown, and the turn fails in the next drop: its line goes`, async (t) => {
  const p = await page(t), states = () => (p.h.fleet('idle'), p.h.fleet('working')); p.open(); p.begin(); p.part('First.'); p.keep('assistant', 'First.');
  if (first) states(), p.pass(60);
  p.say('turn_completed'); if (!first) states();
  p.keep('user', 'Two'); p.say('turn_started'); p.pass(20); p.drop(); p.pass(300); p.open(); p.pass(100);
  if (word === 'before') p.say('error', NONE);
  p.h.fleet('unknown'); p.pass(40);
  if (word === 'after') p.say('error', NONE);
  assert.ok(p.pass(1000).working, 'it lives');
  p.drop(); p.h.fleet('working'); p.pass(300); p.keep('assistant', 'Half of'); p.h.fleet('unknown'); p.pass(300); p.open();
  assert.equal(p.pass(30_000).working, null);
});

test('a turn ends well in a drop, and a message from the phone is stored after it; only once the stream is back is that message said to have got no turn of its own: the turn is over all the same, and its line goes', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.pass(500);
  p.keep('assistant', 'Let me look.\n\nAll of it.'); p.keep('user', 'From the phone'); p.h.fleet('idle'); p.pass(200); p.open(); p.pass(1000);
  p.say('error', NONE);
  const v = p.pass(60_000);
  assert.equal(v.working, null);
  assert.equal(heldBy(v.turn()), null);
  assert.deepEqual(p.said(v), ['> Tidy', 'Let me look.', 'All of it.', '> From the phone']);
});
test('a page just opened reads a waiting card from its row, hears that the bot is idle, and then that it is blocked: the card is there, also when the ask for the rows is refused', async (t) => {
  const p = await page(t, {rows: () => false}); p.ask('pending'); p.open(); p.pass(100);
  p.h.fleet('idle'); p.pass(1000); p.h.fleet('blocked');
  assert.equal(p.pass(1000).ask?.id, 'ap');
});
test('an answer could not be read, and then a message may not have been got: that is said, with Send again', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p);
  assert.equal(p.pass(60_000).error, p.NOT_READ);
  p.begin(); p.say('error', NONE);
  const v = p.pass(1000);
  assert.deepEqual([v.error, typeof v.retry], [p.MAYBE_NOT_GOT, 'function']);
});
test('an answer could not be read, and then another page\'s message gets no turn of its own, of which nothing is said here: the line stays', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p); p.pass(60_000);
  p.begin(); p.pass(6000); p.say('error', NONE);
  assert.equal(p.pass(1000).error, p.NOT_READ);
});
test('the page has said it may have stopped, and then only that the bot is idle is said, with no drop: it ended well, so the line goes, and the rest of its answer is there', async (t) => {
  const p = await page(t); cut(p); assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
  p.keep('assistant', 'All of it.'); p.h.fleet('idle');
  const v = p.pass(30_000);
  assert.deepEqual([p.said(v), v.error], [['> Tidy', 'Let me look.', 'Half of it.', 'All of it.'], null]);
});
test('the bot was called unknown before the drop, and its turn ends well in it with nothing said: nothing says it may have stopped', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.h.fleet('unknown'); p.h.view(); p.drop(); p.pass(5000); p.h.fleet('idle'); p.pass(500); p.open();
  const v = p.pass(60_000);
  assert.deepEqual([v.working, v.error], [null, null]);
});
test('the page has said it may have stopped, and the turn ends well while the stream is away once more: the line goes with its answer', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open();
  assert.equal(p.pass(40_000).error, p.STOPPED_AWAY);
  p.drop(); p.keep('assistant', 'Let me look.\n\nAll of it.'); p.h.fleet('idle'); p.pass(5000); p.open();
  const v = p.pass(60_000);
  assert.deepEqual(p.said(v), ['> Tidy', 'Let me look.', 'All of it.']);
  assert.equal(v.error, null);
});

const openedInAnAnswer = (p) => { p.h.fleet('working'); p.open(); p.part('the end of it.'); p.keep('assistant', 'The start and the end of it.'); p.h.fleet('idle'); p.say('turn_completed'); };
const LINE = 'Barkpark said no: the bot is full.';
const cut = (p) => { p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.keep('assistant', 'Let me look.\n\nHalf of it.'); p.h.fleet('unknown'); p.pass(500); p.open(); p.pass(3000); };
test('a turn that may have stopped, and the next one drops too: its end is heard, then idle, and nobody hears that the bot replied before its row is there', async (t) => {
  let rows = false; const p = await page(t, {rows: () => rows}); cut(p);
  assert.equal(p.status(p.h.view()), '', 'control: half an answer');
  await p.h.view().send('And this'); p.keep('user', 'And this'); p.begin(); p.part('Second.'); p.drop(); p.pass(500); p.open();
  p.say('turn_completed'); assert.equal(p.status(p.h.view()), '');
  p.keep('assistant', 'Second.\n\nAll of it.'); p.h.fleet('idle');
  assert.equal(p.status(p.pass(500)), '', 'idle, and its row still to come');
  rows = true; assert.equal(p.status(p.pass(5000)), 'Ada replied');
  assert.deepEqual(p.said(p.h.view()).slice(-3), ['> And this', 'Second.', 'All of it.']);
});
test('the person sends before the page has said that the bot may have stopped, and is told why it did not go: that line stays', async (t) => {
  const p = await page(t, {send: async () => ({failed: LINE})}); cut(p);
  await p.h.view().send('And this'); assert.equal(p.h.view().error, LINE);
  assert.equal(p.pass(60_000).error, LINE);
});
test('the person sends before the page has said it, and the bot is slow to begin: nothing is said of the turn before', async (t) => {
  const p = await page(t); cut(p); await p.h.view().send('And this'); p.h.view();
  assert.equal(p.pass(60_000).error, null);
});
test('the person sends before the page has said it, and the connection blinks: nothing is said of the turn before', async (t) => {
  const p = await page(t); cut(p); await p.h.view().send('And this'); p.keep('user', 'And this'); p.h.view(); p.drop(); p.pass(500); p.open();
  assert.equal(p.pass(60_000).error, null);
});
// The line goes when a message does, not at Enter (bot-busy.ts, outbox.ts: it can be held back in the last moment).
for (const [when, away] of [['has said', 30_000], ['has not said yet', 0]]) test(`a message is held back in the moment before it goes, and the page ${when} that the bot may have stopped: that is said all the same`, async (t) => {
  const p = await page(t); cut(p); p.pass(away);
  assert.equal(await p.h.view().send('And this', [], undefined, undefined, undefined, async () => 'Not from this tab.'), 'Not from this tab.');
  assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
});
test('the page says that the bot may have stopped while the picture of a message is on its way up: as the message goes, that goes', async (t) => {
  let stored; const p = await page(t); p.h.transport.upload = () => new Promise((ok) => (stored = ok)); cut(p);
  const sent = p.h.view().send('And this', [{data: 'eA==', name: 'a.png'}]);
  assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
  stored({id: 'f', media_type: 'image/png', byte_size: 1});
  assert.equal(await sent, null);
  assert.equal(p.pass(1000).error, null);
});
test('the line of an answer to a card that did not reach the bot is not written over', async (t) => {
  const p = await page(t, {answer: async () => { throw new Error('no way'); }}); waits(p);
  await p.h.view().answer('allow'); assert.match(p.h.view().error, /did not reach the bot/);
  p.drop(); p.h.fleet('unknown'); p.ask('canceled'); p.pass(500); p.open();
  const v = p.pass(60_000);
  assert.equal(v.ask, null);
  assert.match(v.error, /did not reach the bot/);
});
test('a line that came meanwhile, of anything else, is not written over', async (t) => {
  const p = await page(t); cut(p);
  p.say('chat'); p.h.streams.findLast((s) => s.onopen).dispatchEvent(new MessageEvent('chat', {data: JSON.stringify({type: 'result', is_error: true, result: LINE})}));
  assert.equal(p.h.view().error, LINE);
  assert.equal(p.pass(60_000).error, LINE);
});
test('the stream drops again before the page has said it: it says it is reconnecting for as long as it is, and the other once it is back', async (t) => {
  const p = await page(t); cut(p); p.drop();
  assert.match(p.pass(30_000).error, /^Reconnecting/);
  p.open();
  assert.equal(p.pass(5000).error, null);
  assert.equal(p.pass(10_000).error, p.STOPPED_AWAY);
});
test('the page has said it, the stream drops again, and the bot works meanwhile: the line is not back with the stream', async (t) => {
  const p = await page(t); cut(p); assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
  p.drop(); p.pass(5000); p.h.fleet('working'); p.pass(500); p.open();
  assert.equal(p.pass(1000).error, null);
});
for (const [when, away] of [['the page has said it', 30_000], ['the page has not said it yet', 0]]) test(`a turn fails in a drop, ${when}, the stream drops again, and a whole new turn is had from another device: the line does not stand under its answer`, async (t) => {
  const p = await page(t); cut(p); if (away) assert.equal(p.pass(away).error, p.STOPPED_AWAY);
  p.drop(); p.pass(5000); p.keep('user', 'From the phone'); p.keep('assistant', 'All of this.'); p.pass(500); p.open();
  const v = p.pass(60_000);
  assert.equal(p.said(v).at(-1), 'All of this.');
  assert.equal(v.error, null);
});
test('the half answer of the turn that stopped comes after the page has said so: the line stays', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open();
  assert.equal(p.pass(40_000).error, p.STOPPED_AWAY);
  p.keep('assistant', 'Let me look.\n\nHalf of it.'); p.drop(); p.pass(500); p.open();
  const v = p.pass(1000);
  assert.deepEqual(p.said(v), ['> Tidy', 'Let me look.', 'Half of it.']);
  assert.equal(v.error, p.STOPPED_AWAY);
});
test('it stopped, and the next turn, from another device, stops in the second drop as well: the page says so of that one too', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open();
  assert.equal(p.pass(40_000).error, p.STOPPED_AWAY);
  p.drop(); p.keep('user', 'From the phone'); p.h.fleet('working'); p.pass(1000); p.keep('assistant', 'Half of this.'); p.h.fleet('unknown'); p.pass(1000); p.open();
  assert.equal(p.pass(3000).error, null, 'that word was of the turn before');
  assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
});
test('an answer could not be read, and another line stands: that one is not written over', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p); p.pass(1000);
  p.h.streams.findLast((s) => s.onopen).dispatchEvent(new MessageEvent('chat', {data: JSON.stringify({type: 'result', is_error: true, result: LINE})}));
  assert.equal(p.pass(120_000).error, LINE);
});
test('a sign of life takes away only the word that the bot may have stopped', async (t) => {
  const p = await page(t, {answer: async () => { throw new Error('no way'); }}); waits(p);
  await p.h.view().answer('allow'); assert.match(p.h.view().error, /did not reach the bot/);
  p.h.fleet('working'); assert.match(p.pass(1000).error, /did not reach the bot/);
});
test('an answer could not be read, and the next turn is heard whole: the line goes', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p);
  assert.equal(p.pass(60_000).error, p.NOT_READ);
  p.keep('user', 'And this'); p.begin(); p.part('Done.'); p.keep('assistant', 'Done.'); p.h.fleet('idle'); p.say('turn_completed');
  assert.equal(p.pass(1000).error, null);
});
test('called unknown, its words are heard and it ends well, and nobody said it was at work: nothing says it may have stopped', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open(); p.pass(3000);
  p.part('All of it.'); p.keep('assistant', 'Let me look.\n\nAll of it.'); p.h.fleet('idle'); p.say('turn_completed');
  assert.equal(p.pass(60_000).error, null);
});
test('the answer has landed, and the page\'s own ask for the rows is refused: nothing says it could not be read', async (t) => {
  const p = await page(t, {rows: () => false}); p.h.fleet('working'); p.open(); p.part('the end of it.'); p.drop();
  p.keep('assistant', 'The start and the end of it.'); p.h.fleet('idle'); p.pass(500); p.open();
  const v = p.pass(120_000);
  assert.deepEqual(p.said(v), ['> Tidy', 'The start and the end of it.']);
  assert.equal(v.error, null);
});

test('control: a turn that ends well in a drop says nothing of having stopped', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop();
  p.keep('assistant', 'Let me look.\n\nAll of it.'); p.h.fleet('idle'); p.pass(500); p.open();
  const v = p.pass(20_000);
  assert.equal(v.error, null);
  assert.equal(p.status(v), 'Ada replied');
});

for (const [how, state] of [['failed', 'unknown'], ['ended well', 'idle']]) test(`the state a turn that ${how} left behind says nothing of the next one, which drops before its own is said`, async (t) => {
  const p = await page(t); p.open(); p.begin(); p.keep('assistant', 'Hm.'); p.part('Hm.'); p.h.fleet(state); p.say(state === 'idle' ? 'turn_completed' : 'error', LIMIT); p.pass(1000);
  p.keep('user', 'Again'); p.say('turn_started'); p.h.view(); p.drop(); p.open(); p.pass(100); p.h.fleet('working');
  const v = p.pass(20_000);
  assert.notEqual(v.working, null, 'it works');
  assert.equal(v.error, null);
});

test('a turn whose bot was never said to work, both streams away at its start: its stored answer ends it', async (t) => {
  const p = await page(t); p.h.fleet('idle'); p.open(); p.pass(100); p.say('turn_started'); p.h.view(); p.drop();
  p.keep('assistant', 'All tidy.'); p.pass(1000); p.open();
  const v = p.pass(20_000);
  assert.equal(v.working, null);
  assert.deepEqual(p.said(v), ['> Tidy', 'All tidy.']);
});

test('the page opens in a turn and the first thing it hears is the failure: what the bot had said is there, under it the failure', async (t) => {
  const p = await page(t); p.h.fleet('working'); p.open(); p.pass(5000);
  p.keep('assistant', 'I found three things.'); p.h.fleet('unknown'); p.say('error', LIMIT);
  const v = p.pass(1000);
  assert.deepEqual(p.said(v), ['> Tidy', 'I found three things.']);
  assert.equal(v.error, 'usage limit');
});

test('the ask for the rows is refused: it is tried again, and the answer comes', async (t) => {
  const p = await page(t, {rows: (n) => n > 2}); openedInAnAnswer(p);
  const v = p.pass(10_000);
  assert.deepEqual(p.said(v), ['> Tidy', 'The start and the end of it.']);
  assert.equal(v.error, null);
  assert.equal(p.extra(), 3);
});

test('refused every time: after five more tries the page says so, asks no more, and the line goes when the answer comes', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p);
  assert.equal(p.pass(20_000).error, null, 'still trying');
  assert.equal(p.pass(40_000).error, p.NOT_READ);
  assert.equal(p.extra(), 6);
  p.pass(120_000);
  assert.equal(p.extra(), 6);
  p.drop(); p.open();
  const v = p.pass(1000);
  assert.deepEqual(p.said(v), ['> Tidy', 'The start and the end of it.']);
  assert.equal(v.error, null);
});

for (const here of [false, true]) test(`its failure comes after the page has said it may have stopped: the failure's own line takes its place, ${here ? 'with Send again for the local message' : 'without Send again for a history row'}`, async (t) => {
  const p = await page(t, {asked: here ? null : 'Tidy'}); p.open();
  if (here) {
    await p.h.view().send('Tidy'); p.h.view();
    p.keep('user', 'Tidy'); p.come();
  }
  assert.deepEqual(p.said(p.h.view()), ['> Tidy']);
  p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(1000); p.open();
  assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
  p.say('error', LIMIT);
  const v = p.pass(1000);
  assert.equal(v.error, 'usage limit');
  assert.equal(typeof v.retry, here ? 'function' : 'undefined');
});

test('come back mid-answer: Send again repeats the one question with its picture, never a choice between two', async (t) => {
  const sent = [], p = await page(t, {asked: null, send: async (id, words, refs) => { sent.push([id, words, refs]); return {accepted: true}; }});
  p.open(); await p.h.view().send('Tidy', [{id: 'dot', name: 'dot.png', data: ''}]); p.begin();
  assert.deepEqual(sent, [['session', 'Tidy', [{id: 'dot', name: 'dot.png'}]]]);

  // The other bot is also answering, with two questions after its last reply.
  p.h.pick('another'); p.open();
  const other = p.h.streams.at(-1);
  for (const [i, words] of ['Earlier.', 'Same', 'Same'].entries()) {
    other.dispatchEvent(p.h.row({seq: i + 1, role: i ? 'user' : 'assistant', source_markdown: words, inserted_at: AT}));
  }
  p.part('I started.'); p.say('error', LIMIT);
  const two = p.h.view();
  assert.deepEqual([p.said(two), two.error, two.retry], [['Earlier.', '> Same', '> Same'], 'usage limit', undefined]);

  p.h.pick('session');
  p.keep('user', 'Old'); p.keep('assistant', 'Done.');
  p.keep('user', 'Tidy', [{id: 'dot', media_type: 'image/png', name: 'dot.png'}]); p.open();
  p.part('I found it.'); p.keep('assistant', 'I found it.'); p.say('error', LIMIT); p.h.fleet('unknown');
  const back = p.pass(4000);
  assert.deepEqual([p.said(back), back.error], [['> Old', 'Done.', '> Tidy', 'I found it.'], 'usage limit']);
  assert.equal(typeof back.retry, 'function');
  const n = sent.length;
  assert.equal(n, 1);
  await back.retry();
  assert.deepEqual(sent.slice(n), [['session', 'Tidy', [{id: 'dot', name: 'dot.png'}]]]);
});

for (const spoke of [false, true]) for (const drawn of [false, true]) test(`a phone question ${drawn ? 'drawn' : 'waiting for a frame'} when our turn fails ${spoke ? 'after a few words' : 'in silence'} leaves the failure in place`, async (t) => {
  const p = await page(t, {asked: null});
  p.open(); await p.h.view().send('Mine'); p.begin();
  if (spoke) p.part('Started.');
  p.drop(); p.keep('user', 'Mine');
  if (spoke) p.keep('assistant', 'Started.');
  p.open();
  p.keep('user', 'Phone'); p.h.main().dispatchEvent(p.h.row(p.rows.at(-1)));
  if (drawn) p.h.view();
  p.say('error', LIMIT);
  if (!drawn) assert.equal(p.h.view({frames: false}).retry, undefined, 'no button while the phone row waits');
  p.h.view(); // draw the failure and run the effect that retires old failures
  const v = p.h.view();
  assert.deepEqual([p.said(v), v.error, v.retry], [spoke ? ['> Mine', 'Started.', '> Phone'] : ['> Mine', '> Phone'], 'usage limit', undefined]);
});

test('a new start on reopening while the fleet still says working cannot reuse our turn for a phone failure', async (t) => {
  const p = await page(t, {asked: null});
  p.open(); await p.h.view().send('Mine'); p.begin(); p.drop();
  p.keep('user', 'Mine'); p.open();
  assert.equal(p.h.view().botState, 'working');
  p.say('turn_started'); p.say('error', LIMIT);
  const v = p.h.view();
  assert.deepEqual([p.said(v), v.error, v.retry], [['> Mine'], 'usage limit', undefined]);
});

// The question lookup opened by the first start brings its row only after
// the failure. To the next start this can look like a new, unanswered question.
for (const second of ['Two', 'One']) for (const drawn of [false, true]) test(`two failed phone turns, ${second === 'One' ? 'same' : 'different'} words, first row ${drawn ? 'drawn' : 'waiting for a frame'} at the second start`, async (t) => {
  const p = await page(t, {asked: null, send: assert.fail});
  p.open(); p.keep('user', 'One'); p.begin();
  assert.equal(p.extra(), 1);
  const lookup = p.h.streams.at(-1);
  p.say('turn_failed', {error: 'first failure'});
  const first = p.h.view();
  assert.deepEqual([p.said(first), first.error, first.retry], [[], 'first failure', undefined]);
  lookup.dispatchEvent(p.h.row(p.rows[0]));
  if (drawn) assert.deepEqual(p.said(p.h.view()), ['> One']);
  p.say('turn_started'); p.say('error', LIMIT);
  const next = p.h.view();
  assert.deepEqual([p.said(next), next.error, next.retry], [['> One'], 'usage limit', undefined]);
  p.drop(); p.keep('user', second); p.open();
  const back = p.h.view();
  assert.deepEqual([p.said(back), back.bubbles.map((b) => b.seq), back.error, back.retry], [['> One', '> ' + second], [1, 2], 'usage limit', undefined]);
});

test('a drop before the local start: its replayed row cannot supply the next phone turn with a retry', async (t) => {
  const p = await page(t, {asked: null});
  p.open(); await p.h.view().send('One');
  const key = p.h.view().bubbles[0].key;
  p.drop(); p.keep('user', 'One'); p.open();
  assert.deepEqual(p.h.view().bubbles.map((b) => [b.key, b.seq]), [[key, 1]]);
  p.begin(); p.say('error', LIMIT);
  const failed = p.h.view();
  assert.deepEqual([p.said(failed), failed.error, failed.retry], [['> One'], 'usage limit', undefined]);
});

for (const late of [false, true]) test(`Barkpark confirms a previous send ${late ? 'after' : 'before'} a phone turn fails: the replay has no new turn`, async (t) => {
  const posted = Promise.withResolvers(), answer = Promise.withResolvers();
  const p = await page(t, {asked: null, send: (_, words) => { posted.resolve(words); return answer.promise; }});
  p.open();
  const sent = p.h.view().send('One');
  try {
    assert.equal(await posted.promise, 'One');
    const replay = async () => { answer.resolve({replay: true}); await sent; p.h.view(); };
    if (!late) await replay();
    p.begin(); p.say('error', LIMIT);
    if (late) await replay();
    const v = p.h.view();
    assert.deepEqual([p.said(v), v.error, v.retry], [['> One'], 'usage limit', undefined]);
  } finally { answer.resolve({replay: true}); await sent; }
});

test('a local failure, its row replayed, and a double press before the next drawing send one copy', async (t) => {
  const sent = [], p = await page(t, {asked: null, send: async (_, words, refs) => { sent.push([words, refs]); return {accepted: true}; }});
  p.open(); await p.h.view().send('One', [{id: 'dot', name: 'dot.png', data: ''}]);
  const key = p.h.view().bubbles[0].key;
  p.say('turn_started'); p.say('error', LIMIT);
  assert.equal(typeof p.h.view().retry, 'function', 'start and failure before another drawing');
  p.drop(); p.keep('user', 'One', [{id: 'dot', media_type: 'image/png', name: 'dot.png'}]); p.open();
  const v = p.pass(4000);
  assert.deepEqual([v.error, v.bubbles.map((b) => [b.key, b.seq]), sent], ['usage limit', [[key, 1]], [['One', [{id: 'dot', name: 'dot.png'}]]]]);
  const n = sent.length;
  await Promise.all([v.retry(), v.retry()]);
  assert.deepEqual(sent.slice(n), [['One', [{id: 'dot', name: 'dot.png'}]]]);
  assert.equal(p.h.view().retry, undefined);
});

// A part of an answer can be stored while the bot works on (a message that got no turn of its own parts it). `half`: the page reads
// the first part, and has heard nothing of the turn. `once`: "replied" is said, once, and only with the last part on the page.
const half = async (t, more) => { const p = await page(t, more); p.keep('assistant', 'The first part.'); p.h.fleet('working'); p.open(); return p; };
const once = (p, ms, last = 'The rest.') => {
  let times = 0, was = '';
  for (let k = 0; k < ms; k += 20) { const v = p.pass(20), s = p.status(v); if (s === 'Ada replied') { assert.ok(p.said(v).includes(last), 'not before all of it is there'); if (s !== was) times++; } was = s; }
  assert.equal(times, 1, 'said once');
};
test('the first part of an answer is read, and the bot works: nobody says it replied; idle, the rest is read, and then it is said', async (t) => {
  const p = await half(t);
  assert.equal(p.status(p.pass(10_000)), '');
  p.keep('assistant', 'The rest.'); p.h.fleet('idle');
  once(p, 20_000);
});
test('the same, and its end is heard before the bot is said to be idle', async (t) => {
  const p = await half(t); p.pass(1000);
  p.keep('assistant', 'The rest.'); p.say('turn_completed');
  assert.equal(p.status(p.h.view()), '', 'only the first part is here');
  p.pass(100); p.h.fleet('idle');
  once(p, 20_000);
});
test('its end is heard, and all of it was read already; the bot is said to be idle long after: then it is said', async (t) => {
  const p = await half(t); p.part('the end of it.'); p.say('turn_completed');
  assert.equal(p.status(p.pass(8000)), '');
  p.h.fleet('idle');
  once(p, 20_000, 'The first part.');
});
test('the ask for the rest is cut off after the first part: that is not all, so it is asked again', async (t) => {
  const p = await half(t);
  p.keep('assistant', 'The rest.');
  p.h.fleet('idle');
  const s = p.h.streams.findLast((x) => !x.onopen); s.readyState = 1;
  for (const r of p.rows.slice(0, 2)) s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  s.readyState = 2; s.onerror();
  once(p, 20_000);
});
test('a message from the phone is stored under the answer and gets no turn of its own, and the ask is cut off after it: the answer is told all the same', async (t) => {
  const p = await half(t);
  p.keep('assistant', 'The rest.'); p.keep('user', 'And that one');
  p.h.fleet('idle');
  const s = p.h.streams.findLast((x) => !x.onopen); s.readyState = 1;
  for (const r of p.rows) s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  s.readyState = 2; s.onerror();
  once(p, 20_000);
});
// A turn that only the bot's state has told of (another device's, or one the page opened in and heard nothing of): it failed with
// the stream away, so its failure was said to nobody here.
const unheard = async (t, words, how) => {
  const p = await page(t);
  if (how === 'opened in it') p.h.fleet('working'), p.open(), p.pass(1000), p.drop();
  else p.keep('assistant', 'Tidied.'), p.h.fleet('idle'), p.open(), p.pass(1000), p.drop(), p.keep('user', 'From the phone'), p.pass(500), p.h.fleet('working');
  p.pass(500); if (words) p.keep('assistant', words);
  if (how !== 'said once it is back') p.h.fleet('unknown');
  p.pass(500); p.open(); p.pass(100);
  if (how === 'said once it is back') p.pass(5000), p.h.fleet('unknown');
  return p;
};
for (const how of ['begun in the drop', 'opened in it', 'said once it is back']) for (const words of ['Half of it.', '']) test(`a turn no word was heard of fails in a drop (${how}), ${words ? 'and a half answer is stored' : 'before it said anything'}: the page says the bot may have stopped, and not that it replied`, async (t) => {
  const p = await unheard(t, words, how);
  assert.equal(p.pass(9000).error, null, 'nothing yet: it may live');
  const v = p.pass(6000);
  assert.deepEqual([v.error, v.retry], [p.STOPPED_AWAY, undefined]);
  if (words) assert.deepEqual([p.said(v).at(-1), p.status(v)], [words, '']);
  assert.equal(p.pass(60_000).error, p.STOPPED_AWAY);
});
for (const late of [false, true]) test(`the same, but it lives, and its words are heard ${late ? 'after' : 'before'} the page has said so: ${late ? 'the line goes' : 'nothing is said'}, and it replies once`, async (t) => {
  const p = await unheard(t, 'The first part.', 'begun in the drop');
  assert.equal(p.pass(late ? 20_000 : 5000).error, late ? p.STOPPED_AWAY : null);
  p.part('The rest.'); p.h.fleet('working'); assert.equal(p.pass(30_000).error, null);
  p.keep('assistant', 'The rest.'); p.say('turn_completed'); p.h.fleet('idle');
  once(p, 20_000); assert.equal(p.h.view().error, null);
});
test('the same, and another whole turn is had in the drop: nothing says it may have stopped, and that it replied is said once', async (t) => {
  const p = await page(t); p.h.fleet('idle'); p.open(); p.pass(1000); p.drop();
  p.keep('user', 'From the phone'); p.h.fleet('working'); p.pass(500); p.keep('assistant', 'Half of it.'); p.h.fleet('unknown'); p.pass(500);
  p.keep('user', 'Again'); p.h.fleet('working'); p.pass(500); p.keep('assistant', 'The rest.'); p.h.fleet('idle'); p.pass(500); p.open();
  assert.equal(p.pass(60_000).error, null);
});
test('the same, and the person sends before the page has said so: nothing is said of the turn before', async (t) => {
  const p = await unheard(t, 'Half of it.', 'begun in the drop'); p.pass(4000); await p.h.view().send('And this');
  assert.equal(p.pass(60_000).error, null);
});
test('the same, but it lives: a word of it is heard at once, and then it is silent for long, still called unknown: nothing says it may have stopped', async (t) => {
  const p = await unheard(t, 'The first part.', 'begun in the drop'); p.pass(500); p.part('More.');
  assert.equal(p.pass(60_000).error, null);
});
test('the same, and the stream is away again before its rows have come: they come at last, and the page says it may have stopped', async (t) => {
  const p = await page(t); p.h.fleet('idle'); p.open(); p.pass(1000); p.drop(); p.h.fleet('working'); p.pass(500); p.h.fleet('unknown'); p.pass(500); p.open(); p.pass(500); p.drop(); p.pass(4000); p.drop(); p.pass(1000);
  p.keep('user', 'From the phone'); p.keep('assistant', 'Half of it.'); p.open();
  assert.equal(p.pass(20_000).error, p.STOPPED_AWAY);
});
test('the same, and its rows are slow to come: the page says so 10 s after them', async (t) => {
  const p = await page(t); p.h.fleet('idle'); p.open(); p.pass(1000); p.drop(); p.h.fleet('working'); p.pass(500); p.h.fleet('unknown'); p.pass(500); p.open(); p.pass(5000);
  p.keep('user', 'From the phone'); p.keep('assistant', 'Half of it.'); p.come();
  assert.equal(p.pass(9000).error, null);
  assert.equal(p.pass(5000).error, p.STOPPED_AWAY);
});
test('a turn is cut by a drop, that one and the next end in it, the next one badly, and all that is said of the bot comes once the stream is back: the page says it may have stopped', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('First.'); p.drop(); p.keep('assistant', 'First.'); p.keep('user', 'From the phone'); p.keep('assistant', 'Half of it.'); p.pass(500); p.open();
  for (const s of ['idle', 'working', 'unknown']) p.h.fleet(s);
  const v = p.pass(20_000);
  assert.deepEqual([p.said(v).at(-1), v.error, p.status(v)], ['Half of it.', p.STOPPED_AWAY, '']);
});
test('a page that can not connect yet is told that the bot works, and then that it is unknown: once it is there, it says the bot may have stopped', async (t) => {
  const p = await page(t); p.h.fleet('working'); p.pass(1000); p.keep('assistant', 'Half of it.'); p.h.fleet('unknown'); p.pass(1000); p.open();
  const v = p.pass(20_000);
  assert.deepEqual([p.said(v).at(-1), v.error, p.status(v)], ['Half of it.', p.STOPPED_AWAY, '']);
});
test('a page opened in a turn, a blink in which it fails, and that is said of the bot only once the stream is back: the page says it may have stopped', async (t) => {
  const p = await page(t); p.h.fleet('working'); p.open(); p.pass(1000); p.drop(); p.keep('assistant', 'Half of it.'); p.pass(500); p.open(); p.pass(1000); p.h.fleet('unknown');
  assert.equal(p.pass(20_000).error, p.STOPPED_AWAY);
});
test('turns from another device, and the last of several fails in a drop; the rows come one by one, and the page takes an earlier answer for the last: it says all the same that the bot may have stopped', async (t) => {
  const p = await page(t, {asked: ''}); p.open(); p.keep('user', 'One'); p.begin(); p.part('First.'); p.keep('assistant', 'First.'); p.h.fleet('idle'); p.say('turn_completed'); p.pass(5000);
  p.keep('user', 'Two'); p.begin(); p.drop(); p.keep('assistant', 'Second.'); p.h.fleet('idle'); p.pass(500);
  p.keep('user', 'Three'); p.h.fleet('working'); p.pass(500); p.keep('assistant', 'Half of it.'); p.h.fleet('unknown'); p.pass(500);
  const s = p.h.streams.findLast((x) => x.onopen); s.readyState = 1; s.onopen();
  for (const r of p.rows) s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)})), p.pass(40);
  const v = p.pass(20_000);
  assert.deepEqual([p.said(v).at(-1), v.error, p.status(v)], ['Half of it.', p.STOPPED_AWAY, '']);
});
test('the page has said so, and a whole new turn is had in the next drop: the line goes, and is not back', async (t) => {
  const p = await unheard(t, 'Half of it.', 'begun in the drop'); assert.equal(p.pass(20_000).error, p.STOPPED_AWAY);
  p.drop(); p.keep('user', 'Again'); p.keep('assistant', 'All of this.'); p.pass(500); p.open();
  assert.equal(p.pass(60_000).error, null);
});
test('a turn begun in a drop works on in silence: nothing says it may have stopped', async (t) => {
  const p = await page(t); p.h.fleet('idle'); p.open(); p.pass(1000); p.drop(); p.h.fleet('working'); p.pass(500); p.open();
  assert.equal(p.pass(60_000).error, null);
});
for (const from of ['before the page opened', 'on the open page']) test(`control: the bot is called unknown, at work since ${from}, and the connection was never away: nothing says that it was`, async (t) => {
  const p = await page(t); if (from.startsWith('on')) p.h.fleet('idle'), p.open(), p.pass(1000), p.h.fleet('working'); else p.h.fleet('working'), p.open();
  p.pass(1000); p.h.fleet('unknown');
  assert.equal(p.pass(60_000).error, null);
});
test('control: a page opened, or back from a drop, on a bot that was called unknown before it: nothing is known of how that answer ended, so nothing is said', async (t) => {
  const p = await page(t); p.keep('assistant', 'Of yesterday.'); p.h.fleet('unknown'); p.open();
  assert.equal(p.pass(60_000).error, null);
  p.drop(); p.pass(500); p.open();
  assert.equal(p.pass(60_000).error, null);
});

test('control: only the first part was read, its end is not heard, and each reading is cut off after that part: the rest may be missing, so the page says so', async (t) => {
  const p = await half(t, {rows: () => 'cut'}); p.pass(1000); p.h.fleet('idle');
  const v = p.pass(60_000);
  assert.deepEqual([v.error, p.status(v)], [p.NOT_READ, '']);
});
test('control: the rows were read when a turn seemed to have stopped, it ends well, and what is new can not be read: the page says so, and not that it replied', async (t) => {
  let given = true; const p = await page(t, {rows: () => given}); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open(); p.keep('assistant', 'Let me look.\n\nHalf of it.');
  assert.equal(p.said(p.pass(12_000)).at(-1), 'Half of it.');
  given = false; p.keep('assistant', 'The rest.'); p.h.fleet('idle');
  const v = p.pass(60_000);
  assert.deepEqual([v.error, p.status(v)], [p.NOT_READ, '']);
});

// One reading is enough where one is.
test('its end is heard, its answer comes with the rows, and the bot is idle in the same moment: it is told at once, and the rows are not asked for again', async (t) => {
  const p = await page(t); p.h.fleet('working'); p.open(); p.part('the end of it.'); p.keep('assistant', 'The start and the end of it.'); p.say('turn_completed'); p.h.view();
  const s = p.h.streams.findLast((x) => !x.onopen); s.readyState = 1; for (const r of p.rows) s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(r)}));
  p.h.fleet('idle');
  assert.deepEqual([p.status(p.pass(100)), p.extra()], ['Ada replied', 1]);
});
test('the first part is read, and the bot is said to be idle twice, with unknown between: the rows are asked for once', async (t) => {
  const p = await half(t); p.keep('assistant', 'The rest.'); p.h.fleet('idle'); p.h.fleet('unknown'); p.h.fleet('idle');
  assert.equal(p.extra(), 1);
  once(p, 20_000);
});
for (const known of [false, true]) test(`a first part is read, then a whole turn with its question ${known ? 'on the page' : 'missing'}: told at once with no further read at the end`, async (t) => {
  const p = await half(t); p.pass(1000);
  if (known) { p.keep('user', 'And this?'); p.come(); }
  assert.deepEqual([p.said(p.h.view()), p.extra()], [['> Tidy', 'The first part.', ...(known ? ['> And this?'] : [])], 0]);
  p.say('turn_started');
  assert.equal(p.extra(), 1, 'a question from the opening replay can belong to an earlier turn too');
  assert.notEqual(p.status(p.h.view()), 'Ada replied');
  p.part('The rest.'); p.keep('assistant', 'The rest.');
  assert.deepEqual(p.h.replies(p.h.view()), ['The first part.@2', 'The rest.']);
  p.say('turn_completed');
  assert.deepEqual([p.status(p.h.view()), p.extra()], ['Ada replied', 1]);
});

// A failed turn left just its question. The open stream never gets another user row.
for (const late of [false, true]) for (const same of [false, true]) test(`a phone question after a silent failure: ${same ? 'same words' : 'new words'}, lookup ${late ? 'after' : 'before'} the live reply`, async (t) => {
  const old = 'What is 2 + 2?', next = same ? old : 'What is 3 + 3?', answer = same ? '4' : '6';
  const p = await page(t, {asked: old, send: assert.fail});
  p.open();
  const start = p.h.view(), main = p.h.main();
  assert.deepEqual([start.ready, p.said(start), p.extra()], [true, ['> ' + old], 0]);
  p.keep('user', next);
  p.begin();
  const readsAtStart = p.extra();
  if (same) p.say('turn_started'); // an older host can repeat the start
  p.keep('assistant', answer); // the recorder may be ahead of the live stream
  if (!late) assert.deepEqual(p.said(p.pass(20)), ['> ' + old, '> ' + next]);
  else assert.deepEqual(p.said(p.h.view()), ['> ' + old]);
  p.say('text_delta', {native: {delta: answer}}); p.say('turn_completed');
  const live = p.h.view();
  assert.deepEqual(p.h.replies(live), [answer]);
  if (late) assert.equal(live.bubbles[0], start.bubbles[0]);
  const after = p.pass(20); // service any pending reads on the stand-in, without reopening
  assert.deepEqual(p.said(after), ['> ' + old, '> ' + next, answer]);
  assert.deepEqual(after.bubbles.map((b) => b.seq), [1, 2, undefined]);
  assert.equal(after.bubbles[0], start.bubbles[0]);
  assert.equal(after.bubbles[2].key, live.bubbles.at(-1).key);
  assert.deepEqual([readsAtStart, p.extra(), main.readyState, after.error], [1, 1, 1, null]);
  assert.equal(p.h.streams.filter((s) => s.onopen).length, 1);
});

// Deliver one specific read, even when a second one is already waiting for a card.
const replay = (p, stream, rows) => {
  assert.ok(rows.length && stream && !stream.onopen && stream.readyState === 0);
  stream.readyState = 1;
  for (const r of rows) stream.dispatchEvent(p.h.row(r));
};
const phone = async (t) => {
  const p = await page(t, {asked: 'One', send: assert.fail, answer: assert.fail});
  p.open();
  const start = p.h.view();
  assert.deepEqual([start.ready, p.said(start), start.error, start.ask, start.tools, p.extra()], [true, ['> One'], null, null, [], 0]);
  p.keep('user', 'Two'); p.begin();
  const live = p.h.view();
  assert.deepEqual([p.said(live), p.h.line(live), live.error, p.extra()], [['> One'], '', null, 1]);
  const lookup = p.h.streams.at(-1), rows = p.rows.slice();
  return {...p, question: () => replay(p, lookup, rows)};
};

for (const late of [false, true]) test(`wordless phone failure survives its question arriving ${late ? 'after' : 'before'} the error`, async (t) => {
  const p = await phone(t);
  if (!late) {
    p.question();
    assert.deepEqual(p.said(p.h.view()), ['> One', '> Two']);
  }
  assert.equal(p.h.view().error, null);
  p.say('error', LIMIT);
  const failed = p.h.view();
  assert.deepEqual([failed.error, p.h.replies(failed), p.extra()], ['usage limit', [], 1]);
  if (late) {
    assert.deepEqual(p.said(failed), ['> One']);
    p.question();
  }
  const queued = p.h.view({frames: false});
  assert.deepEqual(p.said(p.h.view()), ['> One', '> Two']); // run the effect that can retire the line
  const after = p.h.view();
  assert.deepEqual([after.error, after.retry, p.extra()], ['usage limit', undefined, 1]);
  assert.deepEqual([queued.error, queued.retry], ['usage limit', undefined], 'no retry of One while Two waits for a frame');
});

for (const when of ['before failure', 'late and drawn', 'late and still queued']) test(`the next phone turn reads its own question after a silent failure, row ${when}`, async (t) => {
  const p = await phone(t);
  const early = when === 'before failure';
  if (early) p.question();
  const initial = early ? ['> One', '> Two'] : ['> One'];
  assert.deepEqual(p.said(p.h.view()), initial);
  p.say('error', LIMIT);
  const failed = p.h.view();
  assert.deepEqual([p.said(failed), failed.error], [initial, 'usage limit']);
  if (!early) p.question();
  const drawn = when !== 'late and still queued';
  assert.deepEqual(p.said(p.h.view({frames: drawn})), drawn ? ['> One', '> Two'] : ['> One']);
  p.keep('user', 'Three');
  assert.equal(p.extra(), 1);
  p.say('turn_started');
  assert.equal(p.extra(), 2, 'a fresh lookup for Three');
  const next = p.h.view();
  assert.deepEqual([p.said(next), next.error, p.h.replies(next)], [['> One', '> Two'], null, []]);
  replay(p, p.h.streams.at(-1), p.rows);
  assert.deepEqual(p.said(p.h.view()), ['> One', '> Two', '> Three']);
  p.part('Third reply.'); p.say('turn_completed');
  const end = p.h.view();
  assert.deepEqual([p.said(end), end.bubbles.map((b) => b.seq), p.extra()], [['> One', '> Two', '> Three', 'Third reply.'], [1, 2, 3, undefined], 2]);
});

for (const when of ['before the ask', 'after completion', 'during the card read', 'after the card']) test(`a card answered elsewhere with no later words follows its phone question arriving ${when}`, async (t) => {
  const p = await phone(t);
  const shown = () => p.h.view().bubbles.map((b) => [b.seq, b.answered?.decision ?? b.text]);
  const one = [1, 'One'], two = [2, 'Two'], card = [3, 'allow'];
  if (when === 'before the ask') p.question();
  assert.deepEqual(shown(), when === 'before the ask' ? [one, two] : [one]);
  p.h.fleet('blocked'); p.say('approval_requested', ask); p.ask('pending');
  const waiting = p.h.view();
  assert.deepEqual([waiting.ask?.id, waiting.ask?.answering, p.extra()], ['ap', null, 1]);
  p.ask('allowed'); p.say('control_completed', allowed);
  assert.equal(p.h.view().ask, null);
  if (when === 'after completion') p.question();
  p.h.fleet('working');
  assert.equal(p.extra(), 1);
  p.say('turn_completed');
  assert.equal(p.extra(), 2, 'only the usual card read in addition to the question');
  if (when === 'during the card read') p.question();
  assert.deepEqual(shown(), when === 'after the card' ? [one] : [one, two]);
  replay(p, p.h.streams.at(-1), p.rows);
  if (when === 'after the card') {
    assert.deepEqual(shown(), [one, card]);
    p.question();
  }
  assert.deepEqual(shown(), [one, two, card]);
  assert.deepEqual([p.h.view().ask, p.extra()], [null, 2]);
});

test('tools heard before the phone lookup and before its drawing belong to the new question', async (t) => {
  const p = await phone(t);
  const tool = (id) => p.say('item_started', {native: {params: {item: {type: 'tool_use', id, name: 'Read'}}}});
  const tools = (v) => v.tools.map(({id, turn}) => [id, turn]);
  tool('first');
  assert.deepEqual(p.h.view().tools.map((t) => t.id), ['first']);
  p.question(); tool('second');
  const v = p.h.view();
  assert.deepEqual(p.said(v), ['> One', '> Two']);
  assert.deepEqual(tools(v), [['first', 'seq-2'], ['second', 'seq-2']]);
  p.part('Done.'); p.say('turn_completed');
  assert.deepEqual([tools(p.h.view()), p.extra()], [tools(v), 1]);
});

for (const drawn of [false, true]) test(`control: a local send ${drawn ? 'drawn' : 'before its first render'} needs no lookup after an unanswered row`, async (t) => {
  const sent = [], p = await page(t, {send: async (_, words) => { sent.push(words); return {accepted: true}; }});
  p.open();
  const start = p.h.view();
  assert.deepEqual([p.said(start), start.ready, sent, p.extra()], [['> Tidy'], true, [], 0]);
  assert.equal(await start.send('Here'), null);
  assert.deepEqual(sent, ['Here']);
  if (drawn) assert.deepEqual(p.said(p.h.view()), ['> Tidy', '> Here']);
  assert.equal(p.extra(), 0);
  p.say('turn_started'); p.part('Done.'); p.say('turn_completed');
  assert.deepEqual([p.said(p.h.view()), p.extra()], [['> Tidy', '> Here', 'Done.'], 0]);
  assert.deepEqual(sent, ['Here']);
});

test('control: a turn already running at open fails silently and Send again repeats its one question', async (t) => {
  const sent = [], p = await page(t, {send: async (_, words) => { sent.push(words); return {accepted: true}; }});
  p.h.fleet('working'); p.open(); p.say('status', {native: {label: 'Looking'}});
  assert.deepEqual([p.h.line(p.h.view()), p.extra()], ['Looking', 0]);
  p.say('error', LIMIT); p.h.fleet('unknown');
  const failed = p.pass(4000); // advance the mock clock past the post-turn hold
  assert.deepEqual([p.said(failed), failed.error, typeof failed.retry, sent], [['> Tidy'], 'usage limit', 'function', []]);
  const reads = p.extra();
  assert.equal(reads, 1, 'only the normal end-of-turn read');
  assert.equal(heldBy(failed.turn()), null);
  await failed.retry();
  assert.deepEqual(sent, ['Tidy']);
  assert.deepEqual([p.said(p.h.view()), p.h.view().retry], [['> Tidy', '> Tidy'], undefined]);
  p.begin(); p.part('All tidy.'); p.say('turn_completed');
  assert.deepEqual([p.said(p.h.view()), p.extra()], [['> Tidy', '> Tidy', 'All tidy.'], reads]);
  assert.deepEqual(sent, ['Tidy']);
});

test('control: a question on a reopened stream costs no extra read', async (t) => {
  const p = await page(t, {asked: null});
  p.open(); p.drop();
  assert.deepEqual([p.h.view().ready, p.said(p.h.view()), p.extra()], [false, [], 0]);
  p.keep('user', 'Tidy'); p.open();
  assert.equal(p.h.view().ready, true);
  assert.deepEqual([p.said(p.h.view()), p.extra()], [['> Tidy'], 0]);
  p.begin(); p.part('All tidy.'); p.say('turn_completed');
  assert.deepEqual([p.said(p.h.view()), p.extra()], [['> Tidy', 'All tidy.'], 0]);
});

test('control: a turn the bot starts with no question still lands once', async (t) => {
  const p = await page(t, {asked: null});
  p.open();
  assert.deepEqual([p.h.view().ready, p.said(p.h.view()), p.extra()], [true, [], 0]);
  p.begin();
  assert.deepEqual([p.extra(), p.h.replies(p.h.view())], [1, []]);
  p.part('A reminder.'); p.say('turn_completed');
  assert.deepEqual([p.said(p.pass(20)), p.extra()], [['A reminder.'], 1]);
  assert.equal(p.h.streams.at(-1).readyState, 1, 'the stand-in served the empty history');
});
/** How long until the page says that the bot may have stopped. */
const until = (p) => { let ms = 0; while (ms < 60_000 && p.pass(100).error !== p.STOPPED_AWAY) ms += 100; return ms; };
test('a turn may have stopped before it said anything, and the rows are read to their end meanwhile: that does not put off the word of it', async (t) => {
  const p = await page(t); p.keep('assistant', 'Tidied.'); p.keep('user', 'And this'); p.open(); p.begin(); p.drop(); p.h.fleet('unknown'); p.pass(500); p.open();
  const ms = until(p); assert.ok(ms < 23_000, `${ms} ms: 10 s with no row, 2 s after the last of them, and 10 s of silence`);
});
test('a turn heard from its start, whose bot is said to be at work in the drop and then stops: the page says so 10 s after its answer, no later', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.h.fleet('blocked'); p.drop(); p.h.fleet('working'); p.keep('assistant', 'Half of it.'); p.h.fleet('unknown'); p.pass(500); p.open();
  const ms = until(p); assert.ok(ms < 11_000, `${ms} ms`);
});
test('a page with no randomUUID (plain http, not localhost): a message goes, and a tool with no id is named', async (t) => {
  const own = Object.getOwnPropertyDescriptor(crypto, 'randomUUID') ?? {value: crypto.randomUUID, configurable: true, writable: true};
  Object.defineProperty(crypto, 'randomUUID', {value: undefined, configurable: true});
  t.after(() => Object.defineProperty(crypto, 'randomUUID', own));
  const p = await page(t); p.open();
  assert.equal(await p.h.view().send('And this'), null);
  p.begin(); p.say('item_started', {native: {params: {item: {type: 'tool_use', name: 'LS', input: {}}}}});
  assert.equal(p.h.line(p.h.view()), 'Listing files');
});

test('its failure is heard before the page has said anything: that line stays', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(1000); p.open(); p.pass(15_000);
  p.say('error', LIMIT);
  assert.equal(p.pass(30_000).error, 'usage limit');
});

test('its good end comes after the page has said it may have stopped: the line goes', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(1000); p.open();
  assert.equal(p.pass(30_000).error, p.STOPPED_AWAY);
  p.keep('assistant', 'Let me look.\n\nAll of it.'); p.say('turn_completed');
  const v = p.pass(1000);
  assert.equal(v.error, null);
  assert.deepEqual(p.said(v), ['> Tidy', 'Let me look.', 'All of it.']);
});

test('a turn fails in a drop and another begins and ends in it: nobody says it replied between the two answers', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop();
  p.keep('assistant', 'Let me look.'); p.h.fleet('unknown'); p.pass(500); p.h.fleet('working'); p.pass(500); p.h.fleet('idle'); p.pass(500);
  p.open(); // the rows come one by one: the first answer, and nothing after it yet
  assert.notEqual(p.status(p.pass(1000)), 'Ada replied', 'the second answer has not come');
});

test('a tail that ends well while the bot is still called unknown from before: nothing says it stopped', async (t) => {
  const p = await page(t); p.h.fleet('unknown'); p.open(); p.part('the end of it.'); p.keep('assistant', 'The start and the end of it.'); p.say('turn_completed');
  const v = p.pass(30_000);
  assert.deepEqual(p.said(v), ['> Tidy', 'The start and the end of it.']);
  assert.equal(v.error, null);
});

test('the rows come and there is no answer among them (the turn said nothing): they are not asked for again, and nothing is said', async (t) => {
  const p = await page(t); p.h.fleet('working'); p.open(); p.say('status', {native: {label: 'Looking'}}); p.h.fleet('idle'); p.say('turn_completed');
  const v = p.pass(90_000);
  assert.equal(p.extra(), 1);
  assert.equal(v.error, null);
});

test('the ask is refused, and the answer comes on the conversation\'s own stream: no more asks, and nothing is said', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p); p.pass(2000); p.drop(); p.open();
  const asked = p.extra(), v = p.pass(90_000);
  assert.deepEqual(p.said(v), ['> Tidy', 'The start and the end of it.']);
  assert.ok(p.extra() <= asked + 1);
  assert.equal(v.error, null);
});

test('the conversation is left while the rows are being asked for: nothing more is asked, and nothing is said in the next', async (t) => {
  const p = await page(t, {rows: () => false}); openedInAnAnswer(p); p.pass(500);
  p.h.pick('another'); const asked = p.extra();
  assert.equal(p.pass(90_000).error, null);
  assert.equal(p.extra(), asked);
});

test('the conversation is left while a turn may have stopped: nothing is said of it in the next', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.part('Let me look.'); p.drop(); p.h.fleet('unknown'); p.pass(1000); p.open(); p.pass(15_000);
  p.h.pick('another');
  assert.equal(p.pass(30_000).error, null);
});

test('another conversation is opened in the middle of a message: no half of it lands there', async (t) => {
  const p = await page(t); p.open(); p.begin(); p.say('text_delta', {native: {delta: 'Half a'}}); p.h.view();
  p.h.pick('another'); p.open(); p.say('turn_started'); p.say('turn_completed');
  assert.deepEqual(p.said(p.pass(1000)).filter((x) => x.startsWith('Half')), []);
});

// A turn that neither stream told of: both were away for all of it. Its answer is stored, so the next message is not held for it.
// Where that is not sure the next one waits (30 s at most): sent too early it may get no turn.
const FREE = 3500; // the rows have been quiet for long enough
const soon = async () => { for (let i = 0; i < 20; i++) await null; };
/** A page whose sends the test answers. */
const away = async (t) => {
  const posts = [], p = await page(t, {send: () => new Promise((ok) => posts.push(() => ok({accepted: true})))});
  p.open(); p.h.fleet('idle'); p.pass(100);
  const taken = async () => { posts.at(-1)(); await soon(); p.h.view(); };
  return Object.assign(p, {
    posts, taken, held: () => heldBy(p.h.view().turn()),
    /** One message, on its way; `go`: and Barkpark has it. */
    post: async (words, out = []) => { void p.h.view().send(words, out); await soon(); p.h.view(); },
    go: async (words, out) => { await p.post(words, out); await taken(); },
    /** One message and its whole turn, heard live: its rows are stored, and come only when a stream opens. */
    live: async (words, out) => { await p.go(words, out); p.begin(); p.part('First.'); p.say('turn_completed'); p.h.fleet('idle'); p.pass(4000); },
    back: (...rows) => { p.drop(); for (const r of rows) p.keep(...r); p.pass(1000); p.open(); },
  });
};
const ONE = ['user', 'one'], HELLO = ['assistant', 'Hello.'];

test('both streams away for a whole turn: its answer is stored, and the next message is free once the rows are quiet', async (t) => {
  const p = await away(t); await p.go('one'); p.back(ONE, HELLO);
  p.pass(2000); assert.equal(p.held(), 'ours', 'not at once: more rows may come');
  p.pass(1500); assert.equal(p.held(), null);
});
test('and what is sent then rests as after any turn', async (t) => {
  const p = await away(t); await p.go('one'); p.back(ONE, HELLO); p.pass(3000);
  assert.equal(p.held(), null);
  await p.post('two'); p.pass(2000); await soon();
  assert.equal(p.posts.length, 1, 'the bot has a moment to finish');
  p.pass(1500); await soon();
  assert.equal(p.posts.length, 2);
});
for (const [what, rows] of [
  ['only its own row is stored: the bot may be about to begin', [ONE]],
  ['what comes is the answer to an earlier message', [['assistant', 'Of before.'], ONE]],
  ['what comes is another message and its answer', [['user', 'two'], HELLO]],
  ['the same words of another tab come with their answer, then its own row', [ONE, HELLO, ONE]],
  ['another message stands under its answer: a turn of that may run', [ONE, HELLO, ['user', 'two']]],
]) test(`both streams away, and ${what}: the next is held`, async (t) => {
  const p = await away(t); await p.go('one'); p.back(...rows); p.pass(FREE);
  assert.equal(p.held(), 'ours');
});
test('the rows came before the send was answered: they may be of another tab\'s same words, so the next is held', async (t) => {
  const p = await away(t); await p.post('one'); p.back(ONE, HELLO); p.pass(FREE); await p.taken(); p.pass(FREE);
  assert.equal(p.held(), 'ours');
});
test('the stream opened before Barkpark had the message, and its rows come after: they may be of another tab\'s same words', async (t) => {
  const p = await away(t); await p.post('one'); p.back(); await p.taken(); p.keep(...ONE); p.keep(...HELLO); p.come(); p.pass(FREE);
  assert.equal(p.held(), 'ours');
});
test('the same words twice, and the first one\'s row is on the page already: the next row with them is the second\'s', async (t) => {
  const p = await away(t); await p.live('ok'); p.back(['user', 'ok'], ['assistant', 'First.']); p.pass(FREE);
  await p.go('ok'); p.back(['user', 'ok'], HELLO); p.pass(FREE);
  assert.equal(p.held(), null);
});
test('a message whose turn was never heard, and the next on its way as the first one\'s answer comes: that says nothing of the next', async (t) => {
  const p = await away(t); await p.go('one'); p.pass(31_000);
  await p.post('two'); p.back(ONE, HELLO); p.pass(FREE); await p.taken();
  assert.equal(p.held(), 'ours');
});

const PIC = (id) => [{id, name: `${id}.png`, data: ''}], SHOT = (id) => ['user', '', [{id, media_type: 'image/png', name: `${id}.png`}]];
const twice = {
  'the same words twice': [(p) => p.live('ok'), (p) => p.go('ok'), ['user', 'ok'], ['user', 'ok']],
  'two pictures without words': [(p) => p.live('', PIC('a')), (p) => p.go('', PIC('b')), SHOT('a'), SHOT('b')],
  'Send again': [async (p) => { await p.go('ok'); p.begin(); p.part('First.'); p.say('error', LIMIT); p.h.fleet('unknown'); p.h.fleet('idle'); p.pass(4000); },
    async (p) => { void p.h.view().retry(); await soon(); p.h.view(); assert.equal(p.posts.length, 2); await p.taken(); }, ['user', 'ok'], ['user', 'ok']],
};
for (const [what, [first, second, one, two]] of Object.entries(twice)) {
  test(`${what}, and all rows come at once: the first one's answer does not end the wait for the second's`, async (t) => {
    const p = await away(t); await first(p); await second(p); p.back(one, ['assistant', 'First.'], two); p.pass(FREE);
    assert.equal(p.held(), 'ours');
  });
  test(`${what}, and the second's row is long in coming: held till its own answer is there`, async (t) => {
    const p = await away(t); await first(p); await second(p); p.back(one, ['assistant', 'First.']); p.pass(FREE);
    assert.equal(p.held(), 'ours');
    p.back(two, HELLO); p.pass(FREE);
    assert.equal(p.held(), null);
  });
}

test('the bot is called unknown as the rows come: held; and free a moment after it is idle', async (t) => {
  const p = await away(t); await p.go('one'); p.h.fleet('unknown'); p.back(ONE, HELLO); p.pass(FREE);
  assert.equal(p.held(), 'ours');
  p.h.fleet('idle'); assert.equal(p.held(), 'ours');
  p.pass(FREE); assert.equal(p.held(), null);
});
test('the bot\'s state comes back after the conversation, and it works: the idle from before the drop frees nothing', async (t) => {
  const p = await away(t); await p.go('one'); p.back(ONE, HELLO);
  for (let ms = 0; ms < 2500; ms += 100) { p.pass(100); assert.equal(p.held(), 'ours', `${ms}`); }
  p.h.fleet('working'); p.pass(FREE);
  assert.equal(p.held(), 'bot');
});
test('the stream drops again before the rows are quiet: held; and free a moment after it is back', async (t) => {
  const p = await away(t); await p.go('one'); p.back(ONE, HELLO); p.pass(1000); p.drop(); p.pass(FREE);
  assert.equal(p.held(), 'ours');
  p.open(); p.pass(FREE);
  assert.equal(p.held(), null);
});
