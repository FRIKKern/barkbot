// Runtime and replay through the conversation hook, then the actual Transcript rows and Turns.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, harness} from './lib/conversation-hook.mjs';
import {pages} from './lib/home-page.mjs';

const question = {seq: 1, role: 'user', source_markdown: 'What did you find?', inserted_at: AT};
const first = 'I looked.', fragment = 'Here is the first half of', words = first + '\n\n' + fragment;
const end = Date.parse(AT) + 5000;
const row = (turn_outcome) => ({seq: 2, role: 'assistant', source_markdown: words, inserted_at: new Date(end).toISOString(), metadata: {turn_outcome}});
const open = async (t, now = end) => {
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now});
  const h = await harness(t, {auto: false});
  h.reopen();
  h.fleet('idle');
  h.stored(question);
  assert.deepEqual(h.view().bubbles.map((b) => b.text), [question.source_markdown]);
  return h;
};

// The two stand-ins share React's hook slots. Finish collecting the conversation states before mounting the transcript.
const reader = async (t) => {
  const {turns} = await import('../app/src/chat/turns.ts');
  (await import('react')).reset();
  const page = await pages(t);
  const transcript = await page.mount('components/Transcript.tsx');
  const nodes = (el) => Array.isArray(el) ? el.flatMap(nodes) : el?.props ? [el, ...nodes(el.props.children)] : [];
  return ({bubbles, line, awaited}) => {
    const {all} = transcript.draw({bot: 'Ada', of: {botId: 'ada', hostId: 'host'}, bubbles, working: line, awaited});
    const status = all.filter((x) => x.props?.className === 'sr-status').map((x) => x.props.children.props.children);
    const rows = all.filter((x) => x.props?.b).map((x) => {
      const parts = nodes(x.type(x.props));
      const text = parts.filter((p) => p.props.className === 'bubble-text');
      assert.equal(text.length, 1);
      return [text[0].props.children.props.text, ...parts.filter((p) => p.props.className === 'chat-note').map((p) => p.props.children)];
    });
    const activity = turns(bubbles, [], new Date(), !!line && !line.ended && !line.leaving);
    return {rows, status, took: activity.shown.map((x) => x.took)};
  };
};
const expected = (stopped, replay = false) => ({
  rows: [[question.source_markdown], ...(replay ? [] : [[first]]), [replay ? words : fragment, ...(stopped ? ['Stopped'] : [])]],
  status: [replay ? '' : stopped ? 'Ada stopped' : 'Ada replied'],
  took: [stopped ? 'Stopped' : 'replied in 5s'],
});

for (const [name, kind, state, outcome, stopped, marked] of [
  ['host stop', 'turn_completed', 'interrupted', 'interrupted', true, true],
  ['explicit stop', 'turn_interrupted', undefined, undefined, true, true],
  ['only the late row reports the stop', 'turn_completed', undefined, 'interrupted', false, true],
  ['control: completed', 'turn_completed', 'completed', 'completed', false, false],
  ['control: missing outcome', 'turn_completed', undefined, undefined, false, false],
  ['control: unknown outcome', 'turn_completed', 'other', 'other', false, false],
]) test(name + ' — the last bubble live and when one row claims both', async (t) => {
  const h = await open(t);
  h.fleet('working');
  h.say('turn_started');
  h.say('text_delta', {native: {delta: first}});
  h.textEnds();
  h.say('text_delta', {native: {delta: fragment}});
  const writing = h.view();
  assert.deepEqual(h.replies(writing), [first]);
  h.say(kind, {terminal_state: state});
  h.fleet('idle');
  const live = h.view();
  assert.deepEqual(h.replies(live), [first, fragment]);
  h.drop();
  assert.equal(h.view().ready, false);
  h.reopen();
  h.stored(row(outcome));
  const claimed = h.view();
  assert.deepEqual(h.replies(claimed), [first + '@2', fragment + '@2']);
  assert.deepEqual(claimed.bubbles.map((b) => b.key), live.bubbles.map((b) => b.key));
  const read = await reader(t);
  assert.deepEqual(read(writing), {rows: [[question.source_markdown], [first]], status: ['Ada is working'], took: ['Working']});
  assert.deepEqual(read(live), expected(stopped));
  assert.deepEqual(read(claimed), expected(marked));
});

for (const [name, stored, stopped] of [
  ['interrupted', row('interrupted'), true],
  ['interrupted on the row itself', {...row(), turn_outcome: 'interrupted'}, true],
  ['completed', row('completed'), false],
  ['unknown outcome', row('other'), false],
  ['no outcome', row(), false],
]) test('reload with ' + name + ' — old words stay silent', async (t) => {
  const h = await open(t, end + 1000);
  h.stored(stored);
  const replay = h.view();
  assert.deepEqual(h.replies(replay), [words + '@2']);
  const read = await reader(t);
  assert.deepEqual(read(replay), expected(stopped, true));
});

test('control: a stop before the first word adds nothing', async (t) => {
  const h = await open(t);
  h.fleet('working');
  h.say('turn_started');
  assert.notEqual(h.line(h.view()), null);
  h.say('turn_completed', {terminal_state: 'interrupted'});
  h.fleet('idle');
  const empty = h.view();
  assert.equal(h.line(empty), null);
  const read = await reader(t);
  assert.deepEqual(read(empty), {rows: [[question.source_markdown]], status: [''], took: ['no reply yet']});
});

test('a live failure stops the fragment, and only the successful retry counts as a reply', async (t) => {
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: Date.parse(AT)});
  const sent = [];
  const h = await harness(t, {auto: false, send: async (_, text) => { sent.push(text); return {accepted: true}; }});
  h.reopen();
  h.fleet('idle');
  assert.equal(await h.view().send(question.source_markdown), null);
  h.fleet('working');
  h.say('turn_started');
  h.say('text_delta', {native: {delta: first}});
  h.textEnds();
  h.say('text_delta', {native: {delta: fragment}});
  t.mock.timers.tick(5000);
  const writing = h.view();
  h.say('error', {error: 'Usage limit reached'});
  h.fleet('unknown');
  t.mock.timers.tick(4000);
  const failed = h.view();
  assert.deepEqual([sent.length, failed.error, typeof failed.retry], [1, 'Usage limit reached', 'function']);
  await failed.retry();
  assert.deepEqual(sent, [question.source_markdown, question.source_markdown]);
  h.fleet('working');
  h.say('turn_started');
  h.say('text_delta', {native: {delta: 'All done.'}});
  t.mock.timers.tick(5000);
  h.say('turn_completed');
  h.fleet('idle');
  const done = h.view();
  assert.deepEqual([done.error, done.retry], [null, undefined]);

  const read = await reader(t);
  assert.deepEqual(read(writing).status, ['Ada is working']);
  assert.deepEqual(read(failed), expected(true));
  assert.deepEqual(read(done), {
    rows: [...expected(true).rows, [question.source_markdown], ['All done.']],
    status: ['Ada replied'], took: ['replied in 5s', 'Stopped'],
  });
});
