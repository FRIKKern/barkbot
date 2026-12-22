// Many random orders of a turn's events, drops and sends (app/src/chat/useConversation.ts): whatever the order, in the end
// the working line is gone, no ask is left up, every answer is on the page (once, in order, when all was sent from here), and nobody ever said "replied" before
// the answer they had been waiting for was there. The stand-in Barkpark says a turn's events only to the streams open
// at the time, sends stored rows only as a stream opens (all of them to a new one, those after the last heard to a
// reconnect), one after another and at its own pace, and tells the bot's state on another stream, a little late.
// ORDERS=<n> runs more, SEED=<n> one alone with its story.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {statusLine} from '../app/src/chat/status-line.ts';
import {AT, harness} from './lib/conversation-hook.mjs';

const RUNS = Number(process.env.ORDERS ?? 300), ONE = process.env.SEED === undefined ? null : Number(process.env.SEED);
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const text = {native: {params: {item: {type: 'text'}}}};

async function story(t, seed) {
  let now = 0;
  const rand = dice(seed), any = (n) => Math.floor(rand() * n), one = (list) => list[any(list.length)];
  const log = [], say = (x) => log.push(`${String(now).padStart(6)}  ${x}`);
  const slow = one([5, 60, 600]); // the most a row or an event takes on its way, ms
  let net = true, n = 0;
  const rows = [], turns = [], conns = [], fleet = [{at: 0, s: 'idle'}];
  let turn = null; // the turn that runs
  const row = (role, words) => { rows.push({seq: rows.length + 1, role, source_markdown: words, inserted_at: AT, metadata: {}}); };
  const emit = (kind, more = {}) => { for (const c of conns) if (c.open) c.queue.push({kind, more}); };
  const bot = (s) => fleet.push({at: now + any(80), s});
  const begin = (words) => { row('user', words); turn = {words, said: [], seen: false}; turns.push(turn); if (any(2)) { bot('working'); emit('turn_started'); } else { emit('turn_started'); bot('working'); } };
  const h = await harness(t, {auto: false, send: async (_, words) => { say(`the page sends ${words}`); const busy = h.view().working !== null; begin(words); turn.mine = !busy; return {accepted: true}; }});
  const replies = (v) => v.bubbles.filter((b) => b.role === 'assistant' && !b.answered).map((b) => b.text).join('\n\n');
  const status = (v) => statusLine('Ada', {ask: v.ask, working: v.working, bubbles: v.bubbles, live: true, openedAt: 0, turned: true, awaited: v.awaited});
  const look = () => {
    const v = h.view(), s = status(v);
    // Seen: the page said Working of this very turn, not still of the one before.
    if (turn && !/ is working$/.test(s)) turn.fresh = true;
    else if (turn?.fresh) turn.seen = true;
    const last = turns.at(-1);
    if (!turn && last?.seen && last.said.length && s === 'Ada replied') assert.ok(replies(v).includes(last.said.at(-1)), `"replied" before «${last.said.at(-1)}» is there`);
    return v;
  };
  // Time passes: the streams connect, and what is on its way arrives, one stream's things in their order.
  const pass = async (ms) => {
    for (const end = now + ms; now < end;) {
      now += 20; t.mock.timers.tick(20);
      for (const s of h.streams) if (!conns.some((c) => c.s === s)) conns.push({s, at: now + any(slow), queue: [], open: false, heard: 0});
      for (const c of conns) {
        if (c.s.readyState === 2) { c.open = false; c.queue = []; continue; }
        if (!c.open && c.at <= now) {
          if (net) {
            c.open = true; c.s.readyState = 1; say(`          a stream opens, from row ${c.heard}`); c.s.onopen?.();
            c.queue = rows.filter((r) => r.seq > c.heard).map((r) => ({r}));
          } else { c.s.readyState = any(2) ? 0 : 2; c.at = now + 500 + any(3000); c.s.onerror?.(); }
        }
        for (let k = 0; c.open && c.queue.length && k < (slow > 60 ? 1 : 5); k++) {
          if (rand() > 40 / slow) break;
          const x = c.queue.shift();
          say(`          heard: ${x.r ? `row ${x.r.seq} ${x.r.source_markdown.replaceAll('\n\n', ' / ')}` : x.kind}`);
          if (x.r) { c.heard = Math.max(c.heard, x.r.seq); c.s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(x.r)})); }
          else c.s.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind: x.kind, ...x.more})}));
        }
      }
      while (fleet.length && fleet[0].at <= now) { const {s} = fleet.shift(); say(`          the bot is ${s}`); h.fleet(s); }
      look();
      await null;
    }
  };
  const cut = () => { say('drop'); for (const c of conns) if (c.open && c.s.readyState !== 2) { c.open = false; c.queue = []; c.s.readyState = any(3) ? 0 : 2; c.at = now + 200 + any(slow * 5); c.s.onerror?.(); } };
  const finish = () => {
    say(`the turn ends, said ${turn.said.length}`);
    if (turn.half) turn.half = null; // stopped in the middle of a message: it is not stored
    if (turn.said.length) row('assistant', turn.said.join('\n\n'));
    const words = [() => emit('turn_completed'), () => bot('idle')];
    if (any(2)) words.reverse();
    words.forEach((f) => f());
    turn = null;
  };
  const act = async () => {
    let what = turn ? one(['words', 'words', 'half', 'tool', 'label', 'ask', 'end', 'end', 'drop', 'net', 'wait']) : one(['send', 'send', 'other', 'drop', 'net', 'wait', 'wait']);
    if ((what === 'ask' || what === 'half') && turn.half) what = 'words'; // a bot asks between its messages, never in one
    if (what === 'drop') return cut();
    if (what === 'net') { net = !net; say(`net ${net}`); if (!net) cut(); return; }
    if (what === 'wait') return pass(any(6000));
    if (what === 'other') return say('another tab sends'), begin(`q${++n}`);
    if (what === 'send') { const v = h.view(); if (v.ready && !v.stopped) { await v.send(`q${++n}`); h.view(); } return; }
    if (turn.asks && what !== 'end') { turn.asks = false; say('answered'); bot('working'); return emit('control_completed', {native: {operation: 'answer_approval'}}); }
    if (what === 'end') return finish();
    say(what);
    if (what === 'half') { turn.half ??= `m${++n} `; emit('item_started', text); return emit('text_delta', {native: {delta: turn.half}}); }
    if (what === 'words') { const m = `${turn.half ?? `m${++n} `}whole.`; if (!turn.half) emit('item_started', text), emit('text_delta', {native: {delta: m}}); else emit('text_delta', {native: {delta: 'whole.'}}); emit('item_completed', text); turn.half = null; turn.said.push(m); return; }
    if (what === 'tool') return emit('item_started', {native: {params: {item: {type: 'tool_use', name: 'LS', input: {}}}}});
    if (what === 'label') return emit('status', {native: {label: 'Tidying'}});
    if (what === 'ask') { turn.asks = true; bot('blocked'); emit('approval_requested', {approval_id: `ap-${++n}`, native: {tool_name: 'Bash', input: {command: 'pwd'}}}); }
  };
  try {
    if (any(3) === 0) { begin(`q${++n}`); say('the page opens mid-turn'); if (any(2)) turn.said.push(`m${++n} before.`); }
    await pass(any(3) ? 3000 : any(200));
    for (let k = 12 + any(20); k; k--) { await act(); await pass(any(4) ? any(300) : any(2500)); }
    say('— in the end —');
    if (turn) finish();
    net = true;
    for (let k = 0; k < 8; k++) { await pass(15_000); if (h.view().stopped) h.view().listen?.(); }
    const v = h.view();
    assert.equal(v.working, null, 'the line is gone');
    assert.equal(v.ask, null, 'no ask is left up');
    // (What another tab sent is stored and said to nobody: the page shows it at its next open.)
    for (const x of turns) {
      if (x.mine !== undefined) assert.equal(v.bubbles.filter((b) => b.role === 'user' && b.text === x.words).length, 1, `${x.words} stands once`);
      for (const m of x.said) assert.ok(replies(v).includes(m), `the answer ${m} is on the page`);
    }
    // Each part once, in its order, where the page can tell whose it is: all sent from here, none while the page
    // still showed the turn before. (Half a message of a stopped turn is stored nowhere, and stays.)
    const every = turns.flatMap((x) => x.said);
    if (turns.every((x) => x.mine)) assert.deepEqual(replies(v).split('\n\n').filter((m) => every.includes(m)), every, 'each part of every answer once, in order');
    return v;
  } catch (e) {
    e.message = `SEED=${seed} (slow ${slow}): ${e.message}\n${ONE === null ? '' : log.join('\n')}`;
    throw e;
  }
}

for (const seed of ONE === null ? Array.from({length: RUNS}, (_, i) => i + 1) : [ONE]) test(`order ${seed}`, async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  await story(t, seed);
});
