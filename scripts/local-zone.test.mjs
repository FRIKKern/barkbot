// Leave a conversation open while travelling. The local day stays Monday in both places,
// but a message just after midnight in Helsinki was written on Sunday in London.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {harness} from './lib/conversation-hook.mjs';

test('coming back in another time zone updates both views, including turns already read today', async (t) => {
  const original = process.env.TZ;
  t.after(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });
  process.env.TZ = 'Europe/Helsinki';
  await harness(t);
  const {watchDay, dayWord, clockOf} = await import('../app/src/chat/when.ts');
  const {turns} = await import('../app/src/chat/turns.ts');
  const now = new Date('2027-01-04T12:00:00Z');
  const sent = new Date('2027-01-03T22:30:00Z');
  const row = {role: 'user', key: 'one', at: sent.toISOString(), text: 'Monday plan'};
  const read = (b) => turns([b], [], now).shown[0].when;
  const labels = () => [
    read(row), read({...row}), dayWord(sent, now), clockOf(sent),
    dayWord(new Date('2026-12-31T22:30:00Z'), now),
    dayWord(new Date('2026-12-22T22:30:00Z'), now),
  ].map((label) => label.replace(/\s/g, ' ')); // ICU versions differ in the space before AM and PM.
  const shown = new Set();
  const clock = {
    now: () => now, later: () => {}, cancel: () => {},
    onShown: (fn) => { shown.add(fn); return () => shown.delete(fn); },
  };
  const back = () => shown.forEach((fn) => fn());
  const day = now.toDateString();
  const views = [[day], [day]];
  for (const changes of views) t.after(watchDay((key) => changes.push(key), day, clock));
  const home = ['Today 12:30 AM', 'Today 12:30 AM', 'Today', '12:30 AM', 'Friday', 'Dec 23, 2026'];
  assert.deepEqual(labels(), home);
  process.env.TZ = 'Europe/London';
  assert.equal(now.toDateString(), day);
  back();
  back();
  assert.deepEqual(labels(), ['Yesterday 10:30 PM', 'Yesterday 10:30 PM', 'Yesterday', '10:30 PM', 'Thursday', 'Dec 22, 2026']);
  for (const changes of views) {
    assert.equal(changes.length, 2, 'each view updates just once');
    assert.notEqual(changes[1], day, 'the state changed even on the same Monday');
  }
  process.env.TZ = 'Europe/Helsinki';
  back();
  assert.deepEqual(labels(), home);
  for (const changes of views) {
    assert.equal(changes.length, 3);
    assert.notEqual(changes[2], changes[1]);
  }
});
