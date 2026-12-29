// A conversation that gave up is tried once more by itself when the browser is back online or the tab is shown
// (app/src/chat/useConversation.ts). Till that try is answered the page says so, as after Listen again: the line, the busy
// button, one connection. A press meanwhile is that try's. Node only: no browser, no Barkpark, no model.
// The button itself: find-open.test.mjs. Both in a browser: scripts/lib/stream-reopen.mjs.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AT, harness} from './lib/conversation-hook.mjs';

const STOPPED = 'The conversation stopped listening for replies. Listen again, or reload the page to hear them.';
const TRYING = 'Listening for replies again…';
const STILL = 'The conversation is still not listening for replies. Listen again, or reload the page to hear them.';
const RECONNECTING = 'Reconnecting to the conversation… replies will show once it is back';
const WAKES = {'the browser is back online': () => window.dispatchEvent(new Event('online')), 'the tab is shown': () => document.dispatchEvent(new Event('visibilitychange'))};

/** The page with its stream open. `lines`: every line it has shown, each time it changed. */
async function opened(t) {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  const h = await harness(t, {auto: false, answer: async () => ({unsure: 'Bad Gateway'})});
  const own = () => h.streams.filter((s) => s.onopen), lines = [];
  const see = () => { const v = h.view(); if (v.error !== lines.at(-1)) lines.push(v.error); return v; };
  const p = {
    h, see, lines,
    /** The connections made so far, and how many of them are not closed. */
    made: () => own().length, live: () => own().filter((s) => s.readyState !== 2).length,
    pass: (ms) => { for (let k = 0; k < ms; k += 20) { t.mock.timers.tick(20); see(); } return see(); },
    up: () => { const s = own().at(-1); s.readyState = 1; s.onopen(); return see(); },
    refuse: () => { const s = own().at(-1); s.readyState = 2; s.onerror(); return see(); },
    /** Refused six times: it stops, and nothing tries again. */
    stop: () => {
      const before = p.made();
      for (let i = 0; i < 6; i++) { p.refuse(); p.pass(1000 * 2 ** i + 100); }
      assert.deepEqual([p.made() - before, p.live(), ...p.says()], [5, 0, STOPPED, false, 'function'], 'control: five tries after the first refusal, and then it has stopped');
      lines.splice(0, lines.length, STOPPED);
    },
    /** The line, is the button busy, and is it there. */
    says: () => { const v = see(); return [v.error, v.trying, typeof v.listen]; },
  };
  p.up();
  assert.deepEqual([p.made(), p.live(), ...p.says()], [1, 1, null, false, 'undefined'], 'control: it listens');
  return p;
}

for (const [what, wake] of Object.entries(WAKES)) {
  test(`it had stopped, and ${what}: it says once that it is listening again, the button is busy, and there is one connection however often it is asked`, async (t) => {
    const p = await opened(t); p.stop();
    const before = p.made();
    wake();
    assert.deepEqual([p.made() - before, p.live()], [1, 1], 'control: it is tried again');
    assert.deepEqual(p.says(), [TRYING, true, 'function']);
    for (const again of Object.values(WAKES)) again(), p.see();
    p.see().listen(); p.see().listen(); p.pass(5000);
    assert.deepEqual([p.made() - before, p.live(), ...p.says()], [1, 1, TRYING, true, 'function']);
    assert.deepEqual(p.lines, [STOPPED, TRYING], 'the line came once');
  });
  test(`it had stopped, ${what}, and it opens: line and button go, and nobody pressed, so the focus is not asked for`, async (t) => {
    const p = await opened(t); p.stop(); wake();
    assert.equal(p.see().trying, true);
    const v = p.up();
    assert.deepEqual([...p.says(), v.stopped, v.ready, v.relistened], [null, false, 'undefined', false, true, 0]);
    assert.deepEqual([p.pass(5000).error, p.lines], [null, [STOPPED, TRYING, null]]);
  });
  test(`it had stopped, ${what}, Listen again is pressed meanwhile, and it opens: the press is answered`, async (t) => {
    const p = await opened(t); p.stop();
    const before = p.made();
    wake(); p.see().listen();
    assert.deepEqual([p.made() - before, p.see().relistened], [1, 0], 'control: no second connection, and no answer yet');
    assert.deepEqual([p.up().relistened, ...p.says()], [1, null, false, 'undefined']);
  });
  test(`it had stopped, ${what}, and it is refused again: that is said, the button can be pressed, and nothing tries by itself`, async (t) => {
    const p = await opened(t); p.stop();
    wake(); p.see().listen(); p.refuse();
    assert.deepEqual([...p.says(), p.live()], [STILL, false, 'function', 0]);
    const before = p.made();
    p.pass(60_000);
    assert.deepEqual([p.made(), ...p.says()], [before, STILL, false, 'function'], 'one refusal is enough: it stays stopped');
    // The press was of the try that is over: the next one, not pressed for, does not ask for the focus.
    wake(); assert.deepEqual([p.made() - before, ...p.says()], [1, TRYING, true, 'function']);
    assert.equal(p.up().relistened, 0);
  });
  test(`it had stopped, and ${what} while another line stands: that line stays, with the button busy, till the try is answered and after`, async (t) => {
    const p = await opened(t), say = (kind, more) => p.h.say(kind, more);
    p.h.fleet('blocked'); say('turn_started'); say('approval_requested', {approval_id: 'ask-1', native: {tool_name: 'Bash', input: {command: 'ls'}}});
    assert.equal(p.see().ask?.id, 'ask-1', 'control: the bot asks');
    p.stop();
    await p.see().answer('allow');
    const line = p.see().error;
    assert.match(line, /^Your answer may have reached the bot \(/, 'control: the other line');
    wake();
    assert.deepEqual(p.says(), [line, true, 'function']);
    p.up(); assert.deepEqual(p.says(), [line, false, 'undefined']);
  });
  test(`control: ${what} with the stream open, or while it waits between its tries: no new line, no busy button, no connection`, async (t) => {
    const p = await opened(t);
    wake(); assert.deepEqual([p.made(), ...p.says()], [1, null, false, 'undefined']);
    p.refuse(); wake(); assert.deepEqual([p.made(), ...p.says()], [1, null, false, 'undefined']);
    p.pass(1100); assert.equal(p.made(), 2, 'its own first try');
    p.refuse(); p.pass(1500); assert.equal(p.made(), 2);
    wake(); assert.deepEqual([p.made(), ...p.says()], [2, RECONNECTING, false, 'undefined']);
    p.pass(600); assert.deepEqual([p.made(), p.live()], [3, 1], 'its own second try');
    assert.deepEqual([p.up().relistened, p.lines], [0, [null, RECONNECTING, null]]);
  });
}
test('control: Listen again pressed on the stop line, and nothing else: the same line, one connection, and the press is answered', async (t) => {
  const p = await opened(t); p.stop();
  const before = p.made();
  p.see().listen(); p.see().listen();
  assert.deepEqual([p.made() - before, p.live(), ...p.says()], [1, 1, TRYING, true, 'function']);
  assert.equal(p.up().relistened, 1);
  assert.deepEqual([...p.says(), p.lines], [null, false, 'undefined', [STOPPED, TRYING, null]]);
});
