// What a bot had said of a turn that ran as its person left it, and what becomes of it when they are back
// (app/src/chat/left-words.ts, on what components/shownBefore.ts keeps). Node only: made-up bubbles and rows.
import './lib/chat-server-fixture.mjs'; // reads the app's own TypeScript
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { leftTurns, withLeft, withOpen } = await import('../app/src/chat/left-words.ts');
const { withRow, withCards } = await import('../app/src/chat/stored-row.ts');
const { lastReply } = await import('../app/src/chat/status-line.ts');
const { caughtUp, leftShowing, shownBefore } = await import('../app/src/components/shownBefore.ts');

let n = 0;
const user = (text, seq) => ({ key: seq ? `seq-${seq}` : `local-${++n}`, role: 'user', text, ...(seq && { seq }) });
const live = (text, more = {}) => ({ key: `local-${++n}`, role: 'assistant', text, turn: 1, at: '2026-12-26T08:00:00.000Z', ...more });
const row = (seq, role, text) => ({ seq, role, text, at: '2026-12-26T08:05:00.000Z' });
const card = (seq) => ({ key: 'decided-x', role: 'assistant', text: '', answered: { question: 'run a command', letter: '', label: '', decision: 'allow' }, ...(seq && { seq }) });
const leave = (...bubbles) => { leftShowing('bot', { sessionId: 's', hostId: 'h', startedAt: null, picture: () => null, bubbles }); return shownBefore('bot'); };
// The rows read again, one by one, as the page's own hook puts them.
const put = (all, was, ...rows) => { const turns = leftTurns(was.bubbles); return rows.reduce((l, r) => { const now = withRow(l, r); return now === l ? l : withLeft(now, r.seq, turns); }, all); };
const words = (all) => all.map((b) => b.answered ? '[card]' : b.text);
const keys = (all) => all.map((b) => b.key);

test('at work still: the words stand under their question, with the keys they had, and are no reply', () => {
  const was = leave(user('hi', 1), live('Hello.', { key: 'seq-2', seq: 2 }), user('sort it'), live('One.'), live('Two.'));
  assert.deepEqual(was.bubbles.map((b) => b.rowless), [undefined, undefined, undefined, 'open', 'open']);
  const read = put([], was, row(1, 'user', 'hi'), row(2, 'assistant', 'Hello.'), row(3, 'user', 'sort it'));
  assert.deepEqual(words(read), ['hi', 'Hello.', 'sort it']);
  assert.equal(caughtUp(was, [...read, user('x', 8), user('y', 9)]), false, 'as many rows, but not those words');
  const now = withOpen(read, was.bubbles);
  assert.deepEqual(words(now), ['hi', 'Hello.', 'sort it', 'One.', 'Two.']);
  assert.deepEqual(keys(now).slice(3), keys(was.bubbles).slice(3));
  assert.ok(now.slice(3).every((b) => b.seq > 3 && b.seq < 4 && b.turn === undefined), 'a number says where they stand, so nothing takes them for a reply that comes now');
  assert.equal(lastReply(now).text, 'Hello.');
  assert.equal(withOpen(now, was.bubbles), now, 'once');

  const same = put(now, was, row(4, 'assistant', 'One.\n\nTwo.'));
  assert.deepEqual([words(same).slice(3), keys(same).slice(3)], [['One.', 'Two.'], keys(now).slice(3)]);
  assert.ok(same.slice(3).every((b) => b.seq === 4 && !b.rowless));
  const more = put(now, was, row(4, 'assistant', 'One.\n\nTwo.\n\nThree.'));
  assert.deepEqual([words(more).slice(3), keys(more).slice(3)], [['One.', 'Two.', 'Three.'], [...keys(now).slice(3), 'seq-4']]);
  assert.equal(lastReply(more).text, 'Three.');
  const other = put(now, was, row(4, 'assistant', 'Something else.'));
  assert.deepEqual(words(other).slice(3), ['Something else.'], 'the row says it all: nothing twice');
  assert.deepEqual(words(put(more, was, row(5, 'user', 'thanks'), row(6, 'assistant', 'One.'))).slice(3), ['One.', 'Two.', 'Three.', 'thanks', 'One.'], 'a later answer is its own');
});

test('left once more, still at work, and after its row came: the bubbles are the same', () => {
  const was = leave(user('sort it', 1), live('One.'), live('Two.'));
  const now = withOpen(put([], was, row(1, 'user', 'sort it')), was.bubbles);
  const twice = leave(...now);
  assert.deepEqual(twice.bubbles.map((b) => b.rowless), [undefined, 'open', 'open']);
  const again = withOpen(put([], twice, row(1, 'user', 'sort it')), twice.bubbles);
  assert.deepEqual(words(again), ['sort it', 'One.', 'Two.']);
  const done = leave(...put(again, twice, row(2, 'assistant', 'One.\n\nTwo.')));
  assert.equal(new Set(keys(done.bubbles)).size, 3, 'two bubbles of one row have two keys');
  const last = put([], done, row(1, 'user', 'sort it'), row(2, 'assistant', 'One.\n\nTwo.'));
  assert.deepEqual([words(last), keys(last)], [['sort it', 'One.', 'Two.'], keys(done.bubbles)]);
  assert.equal(caughtUp(done, last), true);
});

test('over while the person was away: its row is the bubbles that stood there', () => {
  const was = leave(user('sort it'), live('One.'), live('Two.'));
  const read = put([], was, row(1, 'user', 'sort it'), row(2, 'assistant', 'One.\n\nTwo.'));
  assert.deepEqual([words(read), keys(read).slice(1)], [['sort it', 'One.', 'Two.'], keys(was.bubbles).slice(1)]);
  assert.equal(caughtUp(was, read), true);
  assert.equal(withOpen(read, was.bubbles), read);
});

test('no longer true: asked again, also in the same words, or answered since', () => {
  const was = leave(user('sort it', 1), live('One.'));
  for (const rows of [
    [row(1, 'user', 'sort it'), row(2, 'user', 'count it')],
    [row(1, 'user', 'sort it'), row(2, 'user', 'sort it')],
    [row(1, 'user', 'sort it'), row(2, 'assistant', 'No.')],
    [],
  ]) {
    const read = put([], was, ...rows);
    assert.equal(withOpen(read, was.bubbles), read, words(read).join('|'));
  }
  const over = leave(user('sort it', 1), live('One.', { whole: true }));
  const read = put([], over, row(1, 'user', 'sort it'));
  assert.equal(withOpen(read, over.bubbles), read, 'its end was heard before the bot was left');
});

test('the same question twice, the same answer twice: each has its own', () => {
  const was = leave(user('again', 1), live('Done.', { whole: true }), user('again', 3), live('Done.', { whole: true, turn: 2 }));
  const read = put([], was, row(1, 'user', 'again'), row(2, 'assistant', 'Done.'), row(3, 'user', 'again'), row(4, 'assistant', 'Done.'));
  assert.deepEqual([words(read), keys(read)], [['again', 'Done.', 'again', 'Done.'], keys(was.bubbles)]);
});

test('an answered card among the words stays where it stood', () => {
  const was = leave(user('sort it', 1), live('One.'), card(), live('Two.'));
  const read = withCards(put([], was, row(1, 'user', 'sort it')), [card(2)], 2);
  const now = withOpen(read, was.bubbles);
  assert.deepEqual(words(now), ['sort it', 'One.', '[card]', 'Two.']);
  assert.deepEqual(words(put(now, was, row(3, 'assistant', 'One.\n\nTwo.\n\nThree.'))), ['sort it', 'One.', '[card]', 'Two.', 'Three.']);
  assert.deepEqual(words(put(read, was, row(3, 'assistant', 'One.\n\nTwo.'))), ['sort it', 'One.', '[card]', 'Two.'], 'its row before all was read');
});

test('leave asked for before the bot was left and given after: the words stay over the card, and the new ones come under it', () => {
  const was = leave(user('sort it', 1), live('One.'));
  const back = withOpen(put([], was, row(1, 'user', 'sort it')), was.bubbles);
  const pressed = [...back, card(2)];
  const now = put(pressed, was, row(3, 'assistant', 'One.\n\nTwo.'));
  assert.deepEqual(words(now), ['sort it', 'One.', '[card]', 'Two.']);
  assert.deepEqual(keys(now), [...keys(pressed), 'seq-3'], 'the same bubbles, none moved');
  assert.ok(now.filter((b) => b.role === 'assistant' && !b.answered).every((b) => b.seq === 3 && !b.rowless));
  assert.deepEqual(words(put(pressed, was, row(3, 'assistant', 'One.'))), ['sort it', 'One.', '[card]'], 'nothing new: nothing comes');
  assert.deepEqual(words(put([...pressed, { ...card(4), key: 'decided-y' }], was, row(5, 'assistant', 'One.\n\nTwo.'))), ['sort it', 'One.', '[card]', '[card]', 'Two.']);
  assert.deepEqual(words(put([...back, card()], was, row(3, 'assistant', 'One.\n\nTwo.'))).sort(), ['One.', 'Two.', '[card]', 'sort it'].sort(), 'its card has no number yet: every word once');
  // Left once more and picked again: as it stood.
  const twice = leave(...now);
  const again = put(withCards(put([], twice, row(1, 'user', 'sort it')), [card(2)], 2), twice, row(3, 'assistant', 'One.\n\nTwo.'));
  assert.deepEqual([words(again), keys(again)], [words(now), keys(twice.bubbles)]);
  // A page opened anew has the rows alone. The answer is one row, stored after the card's: nothing says where in it the bot asked.
  const anew = withRow(withCards(withRow([], row(1, 'user', 'sort it')), [card(2)], 2), row(3, 'assistant', 'One.\n\nTwo.'));
  assert.deepEqual(words(anew), ['sort it', '[card]', 'One.\n\nTwo.']);
});

test('leave given on another device while the person was away: the card comes under the words that stood there', () => {
  const was = leave(user('sort it', 1), live('One.'));
  const read = withCards(put([], was, row(1, 'user', 'sort it')), [card(2)], 2);
  const now = withOpen(read, was.bubbles);
  assert.deepEqual(words(now), ['sort it', 'One.', '[card]']);
  assert.ok(now[1].seq > 1 && now[1].seq < 2);
  for (const all of [now, read]) assert.deepEqual(words(put(all, was, row(3, 'assistant', 'One.\n\nTwo.'))), ['sort it', 'One.', '[card]', 'Two.']);
  assert.deepEqual(words(put(now, was, row(3, 'assistant', 'No.'))), ['sort it', '[card]', 'No.'], 'another answer than what was heard stands alone');
});

test('a turn that was stopped, then asked again and answered in the same words: both stand', () => {
  const was = leave(user('sort it', 1), live('Done.'));
  const now = withOpen(put([], was, row(1, 'user', 'sort it')), was.bubbles);
  assert.deepEqual(words(put(now, was, row(2, 'user', 'and now?'), row(3, 'assistant', 'Done.'))), ['sort it', 'Done.', 'and now?', 'Done.']);
});

test('stopped, then asked again in the same words and answered in the same words: both stand, each under its own question', () => {
  const was = leave(user('sort it', 1), live('Done.'));
  const now = withOpen(put([], was, row(1, 'user', 'sort it')), was.bubbles);
  const same = put(now, was, row(2, 'user', 'sort it'), row(3, 'assistant', 'Done.'));
  assert.deepEqual(words(same), ['sort it', 'Done.', 'sort it', 'Done.']);
  assert.deepEqual(keys(same), [...keys(now), 'seq-2', 'seq-3'], 'the first words are the same bubble, not moved');
  assert.deepEqual(words(put(now, was, row(2, 'user', 'sort it'), row(3, 'assistant', 'Done.\n\nAll of it.'))), ['sort it', 'Done.', 'sort it', 'Done.\n\nAll of it.'], 'the second answer is whole');
  // Sent here in the same words, and the answer to the first is stored before it: that row is still the bubble that stood there.
  const waits = put([...now, user('sort it')], was, row(2, 'assistant', 'Done.'));
  assert.deepEqual([words(waits), keys(waits).slice(0, 2)], [['sort it', 'Done.', 'sort it'], keys(now)]);
});

test('a message sent since stands under the words', () => {
  const was = leave(user('sort it', 1), live('One.'));
  const now = withOpen([...put([], was, row(1, 'user', 'sort it')), user('and quickly')], was.bubbles);
  assert.deepEqual(words(now), ['sort it', 'One.', 'and quickly']);
});
