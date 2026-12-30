// How long the working line stands after the reply (QUALITY.md: gone within 250 ms). Gate B times it
// in a real browser, so a busy machine's late timers are in its number; here the clock is stepped by
// hand and only the app's own waits count: ~100 ms after the reply, then a 140 ms exit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './lib/conversation-hook.mjs';

const item = (o) => ({ native: { params: { item: o } } });
const text = (h, words) => { h.say('item_started', item({ type: 'text' })); h.say('text_delta', { native: { delta: words } }); };
const tool = (h) => h.say('item_started', item({ type: 'tool_use', name: 'Bash', input: { command: 'ls' } }));
const turns = {
  'an ordinary answer': (h) => text(h, 'Hi.'),
  'an answer after a tool': (h) => { tool(h); text(h, 'Done.'); },
  'an answer of several parts': (h) => { text(h, 'First.'); h.textEnds(); tool(h); text(h, 'Then.'); },
};

for (const [name, upToTheEnd] of Object.entries(turns)) test(`the working line is gone 240 ms after ${name}`, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const h = await harness(t);
  const replies = () => h.view().bubbles.filter((b) => b.role === 'assistant').length;
  h.fleet('working');
  h.say('turn_started');
  upToTheEnd(h);
  t.mock.timers.tick(3000); // a long think: nothing left waiting from the turn's start
  const before = replies();
  assert.ok(h.view().working, 'the line stands while the bot answers');
  assert.equal(h.view().working.leaving, false);
  h.textEnds();
  h.say('turn_completed');
  assert.equal(replies(), before + 1, 'the reply is on the page before the line starts to go');
  let leaving, gone;
  for (let ms = 1; ms <= 400 && gone === undefined; ms++) {
    t.mock.timers.tick(1);
    const w = h.view().working;
    if (w?.leaving) leaving ??= ms;
    if (!w) gone = ms;
  }
  assert.deepEqual({ leaving, gone }, { leaving: 100, gone: 240 });
});

const build = { type: 'tool_use', id: 'build', name: 'Bash', input: { description: 'Checking build' } };
const read = { type: 'tool_use', id: 'read', name: 'Read', input: { file_path: '/work/notes.txt' } };
const search = { type: 'tool_use', id: 'search', name: 'Grep' };

async function running(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const h = await harness(t);
  h.fleet('working');
  let since;
  const line = (words) => {
    const w = h.view().line;
    assert.ok(w && !w.held && !w.ended && !w.leaving, 'the working line is visible');
    assert.equal(w.label, words);
    assert.equal(w.since, since, 'the clock still counts from the start of this turn');
  };
  const begin = () => {
    const old = h.view().working;
    assert.ok(old === null || old.ended, 'no live line from an earlier turn');
    since = Date.now();
    h.say('turn_started');
    line('');
  };
  const start = (step, words) => {
    t.mock.timers.tick(17);
    h.say('item_started', item(step));
    line(words);
  };
  const finish = (id, words, is_error = false) => {
    t.mock.timers.tick(17);
    h.say('item_completed', item({ type: 'tool_use', id, is_error }));
    line(words);
  };
  begin();
  start(build, 'Checking build');
  start(read, 'Reading notes.txt');
  return { h, line, begin, start, finish };
}

test('the older step ends first and is gone when the newer one ends', async (t) => {
  const p = await running(t);
  p.finish('build', 'Reading notes.txt');
  p.finish('read', '');
});

for (const failed of [false, true]) test(`the read ${failed ? 'fails' : 'finishes'} first and the build is still running`, async (t) => {
  const p = await running(t);
  p.finish('read', 'Checking build', failed);
  p.finish('build', '');
});

test('a completion without a start leaves the newest step and both earlier ones in order', async (t) => {
  const p = await running(t);
  p.start({ type: 'tool_use', id: 'list', name: 'LS' }, 'Listing files');
  p.finish('unseen', 'Listing files');
  p.finish('list', 'Reading notes.txt');
  p.finish('read', 'Checking build');
  p.finish('build', '');
});

test('a new turn cannot fall back to unfinished steps of the last one', async (t) => {
  const p = await running(t);
  p.h.say('turn_completed');
  assert.equal(p.h.view().line.ended, true);
  p.begin();
  p.start(search, 'Searching files');
  p.finish('search', '');
});

test('a newer status keeps the line even with the same words as the finished tool', async (t) => {
  const p = await running(t);
  p.h.say('status', { native: { label: 'Checking notes' } });
  p.line('Checking notes');
  p.h.say('status', { native: { label: 'Reading notes.txt' } });
  p.line('Reading notes.txt');
  p.finish(undefined, 'Reading notes.txt');
  p.finish('read', 'Reading notes.txt');
  p.finish('build', 'Reading notes.txt');
  p.start(search, 'Searching files');
  p.finish('search', '');
});

test('a tool ending under a newer text label leaves it alone', async (t) => {
  const p = await running(t);
  text(p.h, 'I found');
  p.line('Typing…');
  p.finish('read', 'Typing…');
  p.finish('build', 'Typing…');
  p.start(search, 'Searching files');
  p.finish('search', '');
});

function reconnect(p) {
  assert.equal(p.h.view().ready, true);
  p.h.drop();
  assert.equal(p.h.view().ready, false);
  p.h.reopen();
  assert.equal(p.h.view().ready, true);
}

test('a read that ended during a drop never returns when later steps end', async (t) => {
  const p = await running(t);
  reconnect(p); // Neither end was heard. The stream only replays stored messages.
  p.start(search, 'Searching files');
  p.finish('search', '');
  p.start({ type: 'tool_use', id: 'list', name: 'LS' }, 'Listing files');
  p.finish('list', '');
});

test('a step still running across a drop can end without displacing a new one', async (t) => {
  const p = await running(t);
  assert.equal(p.h.view().ready, true);
  p.h.drop();
  assert.equal(p.h.view().ready, false);
  p.line('');
  p.h.reopen();
  assert.equal(p.h.view().ready, true);
  p.line('');
  p.finish('read', '');
  p.start(search, 'Searching files');
  p.finish('build', 'Searching files');
  p.finish('search', '');
});

test('a newer status survives the drop and a late completion with the same words', async (t) => {
  const p = await running(t);
  p.h.say('status', { native: { label: 'Checking notes' } });
  p.line('Checking notes');
  p.h.say('status', { native: { label: 'Reading notes.txt' } });
  p.line('Reading notes.txt');
  reconnect(p);
  p.line('Reading notes.txt');
  p.finish('read', 'Reading notes.txt');
  p.finish('build', 'Reading notes.txt');
});

test('an exit without a turn end leaves no fallback in the next turn', async (t) => {
  const p = await running(t);
  p.h.main().dispatchEvent(new Event('exit'));
  assert.equal(p.h.view().line.ended, true);
  t.mock.timers.tick(100);
  assert.equal(p.h.view().line.leaving, true);
  t.mock.timers.tick(140);
  assert.equal(p.h.view().line, null);
  p.begin();
  p.start(search, 'Searching files');
  p.finish('search', '');
});

test('an exit removes the tool even during the fade and an immediate restart', async (t) => {
  const p = await running(t);
  p.h.main().dispatchEvent(new Event('exit'));
  const old = p.h.view().line;
  assert.deepEqual([old.ended, old.label], [true, '']);
  p.h.say('turn_started');
  const next = p.h.view().line;
  assert.ok(next && !next.held && !next.ended && !next.leaving);
  assert.equal(next.label, '');
});

test('a resumed tool can finish after the turn was taken for over', async (t) => {
  const p = await running(t);
  p.h.say('approval_requested', { approval_id: 'ap', native: { tool_name: 'Read' } });
  assert.equal(p.h.view().ask?.id, 'ap');
  p.h.say('turn_completed');
  assert.equal(p.h.view().line.ended, true);
  assert.equal(p.h.view().ask, null);
  p.h.say('control_completed', { native: { operation: 'answer_approval' } });
  assert.equal(p.h.view().ask, null);
  p.line('Reading notes.txt');
  p.finish('read', '');
});
