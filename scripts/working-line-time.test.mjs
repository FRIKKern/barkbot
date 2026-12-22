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
