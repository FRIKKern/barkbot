// Same tab, same request id and identical questions. Only the session differs.
// The app reads these picks when mounting a card and clears them on Send.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepPicks, readPicks } from '../app/src/chat/askPicks.ts';

function tab(t) {
  const data = new Map();
  globalThis.window = { sessionStorage: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  } };
  t.after(() => { delete globalThis.window; });
  return data;
}

test('O3: the same request in a second session starts blank and Send leaves the first draft intact', t => {
  tab(t);
  const ask = '1';
  const a = { 'Which bag?': ['rucksack'] };
  const b = { 'Which bag?': ['tote'], 'Which shoes?': ['boots'] };

  keepPicks(ask, a, 'A');
  assert.deepEqual(readPicks(ask, 'A'), a);
  assert.deepEqual(readPicks(ask, 'B'), {}, 'B must not restore A’s choice');
  assert.deepEqual(readPicks('01', 'A'), {}, 'a different request in A starts blank');

  keepPicks(ask, b, 'B');
  assert.deepEqual(readPicks(ask, 'B'), b);
  assert.deepEqual(readPicks(ask, 'A'), a);
  keepPicks(ask, null, 'B');
  assert.deepEqual(readPicks(ask, 'B'), {});
  assert.deepEqual(readPicks(ask, 'A'), a);
});

test('an old request-only draft has no known owner and cannot be restored', t => {
  const data = tab(t);
  data.set('barkbot.picks.1', JSON.stringify({ 'Which bag?': ['rucksack'] }));
  assert.deepEqual(readPicks('1', 'A'), {});
  assert.deepEqual(readPicks('1', 'B'), {});
});

test('without a session the card cannot leave picks for another card', t => {
  const data = tab(t);
  keepPicks('1', { 'Which bag?': ['rucksack'] }, undefined);
  assert.equal(data.size, 0);
  assert.deepEqual(readPicks('1', undefined), {});
});
