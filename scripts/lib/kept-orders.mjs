// What scripts/not-kept*.test.mjs share: a storage that is full, every line a box had, and made orders of what a person does.
import {W, server} from './tabs.mjs';
import {person} from './viewer-page.mjs';

export const CANT = "This browser can't keep what you write.", LINE = `${CANT} Send it before you load the page again.`;
export const LONG = 'I will be at the station at nine, and bring the drawings with me.', BIG = Array(12).fill(LONG).join(' '); // more than what gives way for it
export const used = () => Object.entries(W.disk).reduce((n, [k, v]) => n + k.length + v.length, 0);
/** The storage takes no more than this many letters over what it has now. */
export const full = (left = 0) => { const most = used() + left; W.quota = (k, v) => used() - (k in W.disk ? k.length + W.disk[k].length : 0) + k.length + String(v).length > most; };
export const roomy = () => { W.quota = () => false; };
/** Every line there was over a box, as the page was drawn. */
export const seen = (me) => {
  const all = [], {draw} = me.t.root;
  me.t.root.draw = () => { draw(); if (!me.t.root.busy) all.push(me.box?.line ?? '', me.viewer?.line ?? ''); };
  return all;
};
export const times = (line) => (line ?? '').split(CANT).length - 1;

// Made orders, always the same ones. The line is true: it stands if, and only if, a load now would not give all the words in the box.
export const dice = (seed) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
export const WORDS = ['see you', 'bring the drawings', LONG, 'and the keys to the back door', 'no, the other one'];
export async function order(seed, room) {
  const d = dice(seed + 1), pick = (all) => all[Math.floor(d() * all.length)], me = await person(), all = seen(me);
  if (room !== undefined) { await me.type(pick(WORDS)); full(room); }
  for (let i = 0; i < 5; i++) {
    const what = pick(['type', 'type', 'more', 'more', 'empty', 'bot', 'send', 'refused', 'written on']);
    if (what === 'type') await me.type(pick(WORDS));
    else if (what === 'more') await me.type(`${me.box.text}\n${pick(WORDS)}`.trim());
    else if (what === 'empty') await me.type('');
    else if (what === 'bot') { await me.open('bo'); await me.type(pick(WORDS)); await me.open('ada'); }
    else if (what === 'written on') { let go; server.next = [() => new Promise((r) => { go = () => r('refuse'); })]; await me.enter(false); await me.rest(); await me.type(pick(WORDS)); go?.(); server.next = []; await me.rest(15); }
    else { server.next = [what === 'send' ? 'ok' : 'refuse']; await me.enter(); server.next = []; }
    await me.rest();
  }
  return {me, all};
}
