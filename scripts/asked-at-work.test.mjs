// A bot left in the middle of its work and picked again, and a message sent before it is done (app/src/chat/left-words.ts, ranOn).
// The box holds a message while the bot works, but only till nothing has been heard of it for two minutes (bot-busy.ts): a long tool
// is as quiet as that. The bot's computer then gives the message no turn, and Barkpark stores three rows: the message, what the bot
// had said so far, and later the rest. Each word stands once. The real hook: no browser, no Barkpark, no model.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, harness, pause} from './lib/conversation-hook.mjs';
import {NO_TURN} from '../app/src/chat/run-failure.ts';
import {leftShowing, shownBefore} from '../app/src/components/shownBefore.ts';

const NONE = {native: {kind: 'terminal', terminal_state: 'error', error: {message: `session "session" ${NO_TURN}`}}};
const TOOL = {native: {params: {item: {type: 'tool_use', id: 'tool', name: 'Bash', input: {command: 'ls'}}}}};
const ASKED = 'Tidy the folder'; // the harness has stored it, as row 1
const words = (h) => h.view().bubbles.map((b) => b.text);
const row = (seq, role, source_markdown) => ({seq, role, source_markdown, inserted_at: AT, metadata: {}});

for (const [from, again] of [['here', 'Count the files'], ['here', ASKED], ['another device', 'Count the files'], ['another device', ASKED]]) test(`"${again}" is sent from ${from} while a bot picked again is still at work: each word stands once`, async (t) => {
  leftShowing('ada', {sessionId: 'session', hostId: 'h', startedAt: null, picture: () => null, bubbles: [{key: 'seq-1', role: 'user', text: ASKED, seq: 1, at: AT}, {key: 'local-one', role: 'assistant', text: 'One.', turn: 1, at: AT}]});
  const h = await harness(t, {crosses: true, left: shownBefore('ada').bubbles, send: async () => ({accepted: true})});
  h.fleet('working');
  await pause(1000);
  assert.deepEqual(words(h), [ASKED, 'One.'], 'what it had said stands there');
  if (from === 'here') {
    assert.equal(await h.view().send(again), null);
    assert.deepEqual(words(h), [ASKED, 'One.', again]);
  }
  h.keep(row(2, 'user', again));
  h.keep(row(3, 'assistant', 'One.\n\nTwo.'));
  h.say('error', NONE);
  h.view();
  h.say('item_started', TOOL);
  h.view();
  h.keep(row(4, 'assistant', 'Three.'));
  h.say('turn_completed');
  h.fleet('idle');
  await pause(100);
  h.view();
  assert.deepEqual(words(h), [ASKED, 'One.', 'Two.', again, 'Three.']);
});
