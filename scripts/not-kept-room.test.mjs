// A person in ordinary use never sees that the browser can't keep what they write (not-kept.test.mjs): made orders, always the same ones, with room.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reset} from './lib/tabs.mjs';
import {order, times} from './lib/kept-orders.mjs';

for (let seed = 0; seed < 40; seed++) test(`with room, order ${seed}: it is never said`, async () => {
  reset(); const {me, all} = await order(seed);
  assert.equal(all.reduce((n, x) => n + times(x), 0) + times(me.box.line), 0);
});
