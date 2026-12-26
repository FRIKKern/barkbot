// What the tests of the line that is handed on share (line-handed-on, line-handed-on-room and line-handed-on-way .test.mjs), on lib/tabs.mjs's `writer`: the real
// modules, a box for each tab. They are three files as Node lets go of no module it has loaded, and each tab loads twenty of its own: all of these tests in one process
// ran out of memory. A new test goes in the file that opens the fewest tabs.
import assert from 'node:assert/strict';
import { W, server, writer, sleep, tick, reset, close } from './tabs.mjs';

export const FILE = (name) => ({ id: name, name, size: '3B', data: 'bm8=' }), ONE = FILE('one.txt'), TWO = FILE('two.txt');
export const MAY = /may have been sent/, NOT = /This message was not sent/, OTHER = /Some of this was written in another tab/, never = () => new Promise(() => {});
export const open = async (ses) => { const t = await writer('ada', false, ses); await tick(); return t; };
export const quiet = async () => { for (let calm = 0; calm < 3;) { const was = Object.values(W.dbs).map((d) => d.tail); await Promise.all(was); await tick(); await sleep(1); calm = W.tabs.every((t) => !t.open || !t.inbox.length) && Object.values(W.dbs).every((d, i) => d.tail === was[i]) ? calm + 1 : 0; } };
export const write = async (t, words, files) => { t.write(words, files); await quiet(); };
export const shut = async (...tabs) => { for (const t of tabs) { close(t); await tick(); } };
export const away = async (t) => { await t.show('bo'); await t.show('ada'); await quiet(); };
export const names = (t) => t.m.box.files.map((f) => f.name);
export const count = (kind) => Object.keys(W.disk).filter((k) => k.startsWith(`barkbot.${kind}.`)).length;
export const used = (o) => Object.keys(o).reduce((n, k) => n + k.length + o[k].length, 0);
export const room = (free) => { const max = used(W.disk) + free; W.quota = (k, v, t) => used(t.ls) - (Object.hasOwn(t.ls, k) ? k.length + t.ls[k].length : 0) + k.length + v.length > max; };
export const works = () => { W.idbMode = () => 'ok'; W.quota = () => false; };
export const STORES = { works: () => {}, 'is slow': () => { W.idbMode = (what) => (what === 'readwrite' ? { late: 40 } : 'ok'); }, refuses: () => { W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); } };
export const is = (t, words, files, line, why) => { assert.deepEqual([t.m.box.text, names(t)], [words, files.map((f) => f.name)], why); if (line) assert.match(t.says() ?? '', line, why); else assert.equal(t.says(), undefined, why); };
/** The next tab, and the one after it. */
export const later = async (words, files, line) => { for (const when of ['the next tab', 'and the next']) { const t = await open(); await quiet(); is(t, words, files, line, when); await shut(t); } };

export const SHORT = 'w4.', LONG = 'a longer letter to Ada about the summer house.';
/** Tab 1 has `words`, tab 3 wrote on, tab 5 wrote on from there (and tab 7 from that). Tab 1 sends, which ends as `end`, and is closed. Tab 3 is shown again and has the line, and is closed.
 *  `copy`: tab 5 is a copy of tab 3, with its session. `shows`: tab 5 only shows tab 3's draft till then. `store`: from the send on. */
export const chain = async ({ words = SHORT, files = [], end = 'lost', store = 'works', copy, shows, seven: more, kill, on = `${words} w5. w6.`, onFiles = files } = {}) => {
  const one = await open(); await write(one, words, files); const three = await open(); await write(three, `${words} w5.`);
  const five = await open(copy ? new Map(three.ses) : undefined); await quiet(); if (!shows) await write(five, on, onFiles); const seven = more && await open(); if (seven) await write(seven, `${on} w7.`);
  STORES[store](); if (end === 'never') void one.send(never), await sleep(20); else await one.send(end); await quiet(); close(one, kill); await tick();
  await away(three); is(three, `${words} w5.`, files, end === 'refuse' ? NOT : MAY, 'control: tab 3 has the line'); if (!kill) assert.equal(count('out'), 0, 'control: the message is let go of');
  close(three, kill); await tick(); if (shows) await write(five, on, onFiles); return { one, three, five, seven };
};

// The message's words stay in this page's own row while its bot is opened again.
export const NOROOM = { 'has no room for the message\'s own row': () => { W.quota = (k) => k.startsWith('barkbot.out.'); }, 'nor does the store of files take it': () => { W.quota = (k) => k.startsWith('barkbot.out.'); STORES.refuses(); } };
export const onItsWay = async (how, { files = [ONE], words = 'see this', locks } = {}) => {
  reset(); W.nolocks = locks; const A = await open(); await write(A, words, files); const B = await open(); await write(B, '', []); NOROOM[how](); let answer; server.next = [() => new Promise((ok) => { answer = ok; })]; const p = A.send(); for (let i = 0; i < 500 && !answer; i++) await sleep(2); await quiet();
  return { A, B, answer: async (x) => { answer(x); await p; await sleep(20); await quiet(); } };
};
