// Made orders of what a person does in two and three tabs of a bot, in a browser with room, nearly full, full, and that refuses every write: no step in one tab takes
// away words that another tab or a closed one has kept. The one place where the last that writes has it is the draft all tabs share (chat/draft-kept.ts).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reset} from './lib/tabs.mjs';
import {ROOMS, tabsOrder} from './lib/tabs-orders.mjs';

for (let seed = 0; seed < 40; seed++) test(`${ROOMS[seed % ROOMS.length]}, ${seed % 7 < 5 ? 'with' : 'without'} locks, order ${seed}`, async () => {
  reset();
  await tabsOrder(seed, {locks: seed % 7 < 5, after: ({what, was, now, dead, own, over}) => {
    const lost = [...was].filter((w) => !now.has(w) && !dead.has(w) && !own.has(w));
    if (!over) assert.deepEqual(lost, [], what);
  }});
});
