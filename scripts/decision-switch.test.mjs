// A bot switch replaces Home (key={botId}). Keep the page and transport, remount the hook.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, harness} from './lib/conversation-hook.mjs';

for (const decision of ['allow', 'deny']) test(`${decision} stays locked across bot switches until confirmed or refused`, async t => {
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: Date.parse(AT)});
  const held = Promise.withResolvers(), calls = [], id = `switch-${decision}`;
  const other = decision === 'allow' ? 'deny' : 'allow';
  const h = await harness(t, {auto: false, answer: async (...args) => {
    calls.push(args);
    return calls.length === 1 ? held.promise : {answered: true};
  }});
  const {reset} = await import('react');
  const row = status => ({seq: 1, role: 'approval', inserted_at: AT, metadata: {
    request_id: id, approval_status: status, tool_name: 'Bash', input: {command: 'ls'},
  }});
  const visit = session => {
    reset();
    h.pick(session);
    h.reopen();
    h.fleet('blocked');
    h.main().dispatchEvent(h.row(row('pending')));
    const {ask} = h.view();
    assert.equal(ask?.id, id);
    return ask.answering;
  };
  assert.equal(visit('Ada'), null);
  const first = h.view().answer(decision);
  assert.equal(h.view().ask.answering, decision);
  assert.equal(visit('Bea'), null, 'same request id in another session is independent');
  const back = visit('Ada');
  if (!back) await h.view().answer(other); // the other button is enabled
  assert.deepEqual(calls, [['Ada', id, decision]], 'switching bots must not send the opposite answer');
  assert.equal(back, decision);
  await h.view().answer(decision);
  assert.equal(calls.length, 1);

  if (decision === 'deny') {
    held.resolve({notDelivered: true});
    await first;
    assert.equal(h.view().ask.answering, null);
    assert.equal(calls.length, 1, 'no automatic retry');
    await h.view().answer(other);
    assert.deepEqual(calls[1], ['Ada', id, other]);
  } else {
    held.resolve({answered: true});
    await first;
    assert.equal(h.view().ask.answering, decision);
    visit('Bea');
    assert.equal(visit('Ada'), decision, 'the call alone does not close the card');
  }
  h.main().dispatchEvent(h.row(row('allowed')));
  assert.equal(h.view().ask, null);
  assert.deepEqual(h.view().bubbles.map(b => b.answered?.decision), ['allow']);
});
