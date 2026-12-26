// Words and files that may have been sent keep the line that says so, also when they were written on with in one tab after the other (app/src/chat/draft-kept.ts
// `handed`): the draft that is left out, as a later one has all of it, gives its line to that one. And what a page still has on its way stays in its own row while
// its bot is opened again (`rowStays`), each file once (`each`). On lib/tabs.mjs's `writer`: the real modules, a box for each tab.
// This is the first of three files, each a process of its own (lib/line-handed-on.mjs says why): every way a send can end, and the room a second tab has.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { W, server, sleep, reset } from './lib/tabs.mjs';
import { LONG, MAY, NOT, ONE, SHORT, STORES, away, chain, count, is, later, open, quiet, shut, used, works, write } from './lib/line-handed-on.mjs';

const alive = setInterval(() => {}, 1000); after(() => clearInterval(alive));

for (const end of ['lost', '500', 'never', 'refuse']) for (const words of [SHORT, LONG]) for (const files of [[], [ONE]]) for (const store of Object.keys(STORES)) for (const where of ['a new tab', 'tab 5 shown again'])
  test(`${end}; ${words === SHORT ? 'short' : 'long'} words ${files.length ? 'and a file' : 'alone'}; the store ${store}; ${where}: once, with the line`, async () => {
    for (const how of [{}, { copy: true }, { shows: true }, { seven: true }]) {
      if (how.shows && where !== 'a new tab') continue; // it has the line from tab 3 then, or not: asked below
      reset(); const { five, seven } = await chain({ end, words, files, store, ...how }), line = end === 'refuse' ? NOT : MAY, last = seven ?? five, its = `${words} w5. w6.${seven ? ' w7.' : ''}`;
      if (where !== 'a new tab') { if (seven) await shut(five); await away(last); await away(last); is(last, its, files, line, 'shown again'); await shut(last); } else await shut(five, ...(seven ? [seven] : []));
      works(); await quiet(); await later(its, files, line); assert.equal(count('own'), 1);
    }
  });

test('the message has a row of its own, and there is no room for the last word of it: the second tab has as much room for its words as before', async () => {
  // 671: 968 letters in all, the least that held B's words before tab 1's file was kept too. The mark of a bot with files (barkbot.waiting) gives them its place.
  for (const end of ['closed', '500']) for (const free of [671, 680, 691, 700, 800, 1000, 1200]) {
    reset(); const A = await open(); await write(A, 'mmmmmmmm', [ONE]); const B = await open(); await write(B, '', []); W.idbMode = (what, _t, name) => (what === 'readwrite' && name === 'barkbot-waiting' ? 'fail' : 'ok'); const max = used(W.disk) + free; W.quota = (k, v) => used(W.disk) - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + String(v).length > max; let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); for (let i = 0; i < 500 && !answer; i++) await sleep(2); await quiet();
    await away(A); await write(B, 'typed in B'); if (end === '500') answer(end), await p, await quiet(); works(); await shut(A, B); const t = await open(); await quiet(); for (const x of ['mmmmmmmm', 'typed in B']) assert.ok(t.m.box.text.includes(x), `${end}, room ${free}: ${t.m.box.text}`); assert.match(t.says(), MAY);
  }
});
