// Many random orders of a turn's events, drops and sends (app/src/chat/useConversation.ts): whatever the order, in the end
// the working line is gone, no ask is left up, every answer is on the page (once and under its own question, when all was
// sent from here), and nobody ever said "replied" of a turn the page knew of before its answer was there. What was sent from
// here stands below everything older, all the time, and each stored row is taken by its own bubble. Many messages, and
// many answers, are the same short word. Sends take their time, and some hang, fail or have no answer, there or not. A
// message goes when the page says it may (routes/index.tsx waits for `ready` and `rowsIn`). The stand-in Barkpark says a turn's events only to the streams open
// at the time, sends stored rows only as a stream opens (all of them to a new one, those after the last heard to a
// reconnect), all read at once a while after it has opened, one after another and at its own pace, and tells the bot's state
// on another stream, a little late.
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
  const haste = any(3) === 0; // a story that begins with a hurried message, on a slow stream
  const slow = haste ? 600 : one([5, 60, 600]); // the most a row or an event takes on its way, ms
  let net = true, n = 0;
  const rows = [], turns = [], conns = [], fleet = [{at: 0, s: 'idle'}];
  let turn = null; // the turn that runs
  // How a send goes, and whether it reaches Barkpark; the messages it has, by their keys; those the page has back in its box.
  let fate = null, sending = null, posts = 0, hung = false;
  const took = new Map(), box = [], unsure = []; // and the words of those with no answer
  const may = () => { const v = h.view(); return v.ready && v.rowsIn && !v.stopped; };
  const wait = async () => { for (let k = 0; k < 400 && !may(); k++) await pass(20); return may(); };
  const post = async (words, how = ['ok', true], m = {id: `id-${++n}`, key: `key-${n}-000000000000`}) => {
    fate = how; sending = `local-sent-${++posts}`;
    const done = h.view().send(words, [], undefined, m, undefined, sending);
    void done.then((why) => { if (why && /may have been sent/.test(why)) box.push({words, m}); });
    for (let k = 0; k < 8; k++) await null;
    h.view();
  };
  const words = () => (any(2) ? 'ok' : `q${++n}`);
  const row = (role, words) => { rows.push({seq: rows.length + 1, role, source_markdown: words, inserted_at: AT, metadata: {}}); };
  const emit = (kind, more = {}) => { for (const c of conns) if (c.open) (c.readAt === null ? c.queue : c.live).push({kind, more, of: turns.at(-1)}); };
  const bot = (s) => fleet.push({at: now + any(80), s});
  const begin = (words) => { row('user', words); turn = {words, q: rows.length, said: []}; turns.push(turn); if (any(2)) { bot('working'); emit('turn_started'); } else { emit('turn_started'); bot('working'); } };
  const h = await harness(t, {auto: false, send: async (_, words, refs, key) => {
    const later = (x) => new Promise((ok) => setTimeout(ok, any(3) ? any(1500) : 0, x)), mark = sending;
    // Sent again, and it had gone: Barkpark says so, and nothing runs twice.
    if (took.has(key)) { say(`${words} again: it had gone`); took.get(key).key = mark; return later({accepted: true, replay: true}); }
    const [how, reaches] = fate;
    say(`the page sends ${words}${how === 'ok' ? '' : ` (${how}${reaches ? '' : ', never there'})`}`);
    // Sent before the page has heard the running turn begin: it cannot tell which of the two that turn answers.
    if (!reaches && turns.length && !turns.at(-1).heard) turns.at(-1).early = true;
    if (!reaches) unsure.push(words);
    if (!reaches && how === 'hangs') hung = true;
    if (!reaches && turn) turn.early = true; // it stands among that turn's words while it is on its way
    if (!reaches) return how === 'hangs' ? new Promise(() => {}) : later(how === 'fails' ? {failed: 'The computer is not there.'} : {unsure: 'x', again: 'safe'});
    // Sent while words of the turn before are still on their way: they come in under it, live, as if its own.
    const behind = conns.some((c) => c.s.onopen && c.queue.some((x) => x.of)); 
    const v = h.view(), waits = v.working !== null || v.awaited || conns.some((c) => !c.s.onopen && c.s.readyState !== 2 && (!c.open || c.queue.length)), lag = fleet.length > 0;
    begin(words); Object.assign(turn, {mine: !behind, waits, lag, key: mark}); took.set(key, turn); turn.known = how === 'ok'; turn.unsure = how !== 'ok';
    if (turn.unsure) unsure.push(words);
    // The page waited as long as it does for a stream's first row (1 s; 300 ms where the stream goes on after a drop), and
    // it had still not come: the page cannot know that it will, and matches it as ever.
    turn.blind = conns.some((c) => c.s.onopen && c.open && !c.gave && now - c.since >= (c.heard ? 300 : 1000) && rows.some((r) => r.seq > c.heard && r.seq < turn.q));
    return how === 'hangs' ? new Promise(() => {}) : later(how === 'ok' ? {accepted: true} : {unsure: 'x', again: 'safe'});
  }});
  const replies = (v) => v.bubbles.filter((b) => b.role === 'assistant' && !b.answered).map((b) => b.text).join('\n\n');
  // What stands under a question on the page: the parts, up to the next question.
  // (A message that never got there is no question: a turn's words go on under it.)
  const isOf = (x, b) => b.role === 'user' && (b.seq === undefined ? b.key === x.key : b.seq === x.q);
  const under = (v, x) => { const out = [], at = v.bubbles.findIndex((b) => isOf(x, b)); for (const b of v.bubbles.slice(at + 1)) { if (b.role === 'user' && (b.seq !== undefined || turns.some((y) => isOf(y, b)))) break; if (b.role === 'user') continue; if (!b.answered) out.push(...b.text.split('\n\n')); } return at < 0 ? null : out; };
  const count = (list, m) => list.filter((x) => x === m).length;
  const parts = (v) => replies(v).split('\n\n');
  // Its last part, under its own question; with another tab's messages about, whose place the page learns late, as
  // many of those words as were said.
  const there = (v, x) => { const m = x.said.at(-1); return turns.every((y) => y.mine && !y.unsure) && !(hung && twin(x.words)) && under(v, x) ? under(v, x).includes(m) : count(parts(v), m) >= count(turns.flatMap((y) => y.said), m); };
  const status = (v) => statusLine('Ada', {ask: v.ask, working: v.working, bubbles: v.bubbles, live: true, openedAt: 0, turned: true, awaited: v.awaited});
  // What was sent from here stands below every older row, and its own row is on it and no other.
  // The same words, from another tab or with no answer: whose row it is cannot be told, so they may stand for each other.
  const twin = (words) => unsure.includes(words) || turns.some((y) => (y.mine === undefined || y.blind) && y.words === words);
  const order = (v) => {
    for (const x of turns.filter((x) => x.mine && !x.unsure && !x.blind)) {
      const at = v.bubbles.findIndex((b) => b.key === x.key), b = v.bubbles[at];
      if (!b) continue;
      // (One that had no answer was taken back: its row, when it comes, is nobody's. What another tab sent meanwhile is
      // said to no stream: its row comes with the next one.)
      const older = v.bubbles.slice(at + 1).find((y) => y.seq < x.q && !turns.some((z) => (z.unsure || z.mine === undefined) && (z.q === y.seq || z.seq === y.seq)) && !twin(y.text) && !(hung && y.role === 'assistant'));
      assert.ok(!older, `«${older?.text}» (row ${older?.seq}) stands under «${x.words}» (row ${x.q})`);
      if (!twin(x.words)) assert.ok(b.seq === undefined || b.seq === x.q, `row ${b.seq} is on the bubble of row ${x.q}, «${x.words}»`);
    }
  };
  const look = () => {
    const v = h.view(), s = status(v);
    order(v);
    // Of a turn the page knows of (it sent the message, or heard the turn), whatever it showed of the one before.
    const last = turns.at(-1);
    const own = turns.every((x) => x.mine);
    if (last?.known && !last.unsure && !last.blind && !(last.mine === undefined && unsure.length) && s === 'Ada replied' && (own || last.mine === undefined)) {
      if (own) assert.ok(!turn, `"replied" while «${last.words}» is being answered`);
      if (last.said.length && !last.failed) assert.ok(there(v, last), `"replied" before «${last.said.at(-1)}» is there`);
    }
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
            c.open = true; c.s.readyState = 1; say(`          a stream opens, from row ${c.heard}`); c.s.onopen?.(); c.s.dispatchEvent(new Event('open'));
            c.gave = false; c.since = now; c.readAt = now + (any(2) ? 0 : any(700)); c.live = [];
          } else { c.s.readyState = any(2) ? 0 : 2; c.at = now + 500 + any(3000); c.s.onerror?.(); }
        }
        // Barkpark has opened it, and reads the rows now: what was said live meanwhile follows them.
        if (c.open && c.readAt !== null && c.readAt <= now) { c.queue = [...rows.filter((r) => r.seq > c.heard).map((r) => ({r})), ...c.live]; c.readAt = null; }
        for (let k = 0; c.open && c.queue.length && k < (slow > 60 ? 1 : 5); k++) {
          if (rand() > 40 / slow) break;
          const x = c.queue.shift();
          say(`          heard: ${x.r ? `row ${x.r.seq} ${x.r.source_markdown.replaceAll('\n\n', ' / ')}` : x.kind}`);
          if (x.kind === 'turn_started' && c.s.onopen) x.of.heard = true;
          if (x.of && c.s.onopen) x.of.known = true; // the conversation's own stream, not the extra one that asks for rows
          // The extra stream can bring a turn's answer while its words are still on their way to the page.
          if (x.r && !c.s.onopen) for (const y of turns) if (y.seq === x.r.seq && conns.some((d) => d.s.onopen && d.queue.some((z) => z.of === y && !z.r))) y.early = true;
          // Another stream, opened after the message went, runs ahead of the one it went on with rows older than it.
          if (x.r && !c.s.onopen) for (const y of turns) if (y.mine && x.r.seq < y.q && conns.some((d) => d.s.onopen && d.queue.some((z) => z.r?.seq === x.r.seq))) y.blind = true;
          // A second's pause among the rows is taken for their end.
          if (x.r && c.gave && now - c.last > 1000) for (const y of turns) if (y.mine && x.r.seq < y.q) y.blind = true;
          if (x.r) c.last = now;
          if (x.r) { c.gave = true; c.heard = Math.max(c.heard, x.r.seq); c.s.dispatchEvent(new MessageEvent('message', {data: JSON.stringify(x.r)})); }
          else c.s.dispatchEvent(new MessageEvent('runtime', {data: JSON.stringify({kind: x.kind, ...x.more})}));
        }
      }
      while (fleet.length && fleet[0].at <= now) { const {s} = fleet.shift(); say(`          the bot is ${s}`); h.fleet(s); }
      look();
      await null;
    }
  };
  const cut = () => {
    say('drop');
    // Sent after 3 s of older rows, with more to come, and then the stream drops: they come on another, and nothing tells them.
    for (const x of turns) if (x.mine && conns.some((c) => c.s.onopen && c.open && c.queue.some((y) => y.r && y.r.seq < x.q))) x.blind = true;
    for (const c of conns) if (c.open && c.s.readyState !== 2) { c.open = false; c.queue = []; c.s.readyState = any(3) ? 0 : 2; c.at = now + 200 + any(slow * 5); c.s.onerror?.(); }
  };
  const finish = () => {
    turn.failed = any(8) === 0;
    say(`the turn ${turn.failed ? 'fails' : 'ends'}, said ${turn.said.length}`);
    if (turn.half) turn.half = null; // stopped in the middle of a message: it is not stored
    if (turn.said.length) row('assistant', turn.said.join('\n\n')), (turn.seq = rows.length);
    const words = [turn.failed ? () => emit('turn_failed', {native: {error: 'it broke'}}) : () => emit('turn_completed'), () => bot('idle')];
    if (any(2)) words.reverse();
    words.forEach((f) => f());
    turn = null;
  };
  // A short answer lost in a drop, and the next message sent before it has come.
  const hasty = async () => {
    const send = async () => { if (await wait()) await post(words()); };
    const word = () => { emit('item_started', text); emit('text_delta', {native: {delta: 'Done.'}}); emit('item_completed', text); turn.said.push('Done.'); };
    const back = async () => { for (let k = 0; k < 400 && !h.view().ready; k++) await pass(20); };
    await send(); if (!turn) return;
    await pass(any(1200)); cut();
    word();
    if (any(2)) await back(), await pass(any(1500)); // its end is heard; else it ends in the drop too
    finish(); await back(); await pass(any(600));
    await send(); if (!turn) return;
    await pass(any(200)); word(); await pass(any(400));
  };
  const act = async () => {
    let what = turn ? one(['words', 'words', 'half', 'tool', 'label', 'ask', 'end', 'end', 'drop', 'net', 'wait', 'stray']) : one(['send', 'send', 'odd', 'again', 'parked', 'other', 'drop', 'net', 'wait', 'wait']);
    if ((what === 'ask' || what === 'half') && turn.half) what = 'words'; // a bot asks between its messages, never in one
    if (what === 'drop') return cut();
    if (what === 'net') { net = !net; say(`net ${net}`); if (!net) cut(); return; }
    if (what === 'wait') return pass(any(6000));
    if (what === 'other') return say('another tab sends'), begin(words());
    if (what === 'send') return may() ? post(words()) : undefined;
    // One that hangs or has no answer, there or not; one that fails for good.
    if (what === 'odd') return may() ? post(words(), one([['hangs', true], ['hangs', false], ['has no answer', true], ['has no answer', false], ['fails', false]])) : undefined;
    // One more message while the bot is at work, that never gets there.
    if (what === 'stray') return may() ? post(words(), one([['hangs', false], ['has no answer', false], ['fails', false]])) : undefined;
    if (what === 'again') { if (!box.length || !may()) return; const it = box.shift(); return post(it.words, undefined, it.m); }
    // Written while the stream was down: it goes when the page says it may.
    if (what === 'parked') { cut(); net = true; return (await wait()) && !turn ? post(words()) : undefined; }
    if (turn.asks && what !== 'end') { turn.asks = false; say('answered'); bot('working'); return emit('control_completed', {native: {operation: 'answer_approval'}}); }
    if (what === 'end') return finish();
    say(what);
    if (what === 'half') { turn.half ??= `m${++n} `; emit('item_started', text); return emit('text_delta', {native: {delta: turn.half}}); }
    if (what === 'words') { const m = !turn.half && turn.mine !== undefined && !any(3) ? 'Done.' : `${turn.half ?? `m${++n} `}whole.`; if (!turn.half) emit('item_started', text), emit('text_delta', {native: {delta: m}}); else emit('text_delta', {native: {delta: 'whole.'}}); emit('item_completed', text); turn.half = null; turn.said.push(m); return; }
    if (what === 'tool') return emit('item_started', {native: {params: {item: {type: 'tool_use', name: 'LS', input: {}}}}});
    if (what === 'label') return emit('status', {native: {label: 'Tidying'}});
    if (what === 'ask') { turn.asks = true; bot('blocked'); emit('approval_requested', {approval_id: `ap-${++n}`, native: {tool_name: 'Bash', input: {command: 'pwd'}}}); }
  };
  try {
    // Older messages, whose rows are on their way as the page opens.
    for (let k = any(2) * (1 + any(6)); k; k--) row('user', words()), row('assistant', any(3) ? `old m${++n}.` : 'Done.');
    if (any(3) === 0) { begin(words()); say('the page opens mid-turn'); if (any(2)) turn.said.push(`m${++n} before.`); }
    await pass(any(3) ? 3000 : any(200));
    if (!turn && haste && any(2)) await hasty();
    // A message sent in a hurry, as the older ones come.
    else if (!turn && haste) { if (await wait()) await post(words()); await pass(any(600)); }
    for (let k = 12 + any(20); k; k--) { await act(); await pass(any(4) ? any(300) : any(2500)); }
    say('— in the end —');
    if (turn) finish();
    net = true;
    for (let k = 0; k < 8; k++) { await pass(15_000); if (h.view().stopped) h.view().listen?.(); }
    // What had no answer shows once the stream opens again.
    if (turns.some((x) => x.unsure)) { cut(); for (let k = 0; k < 4; k++) { await pass(15_000); if (h.view().stopped) h.view().listen?.(); } }
    const v = h.view();
    assert.equal(v.working, null, 'the line is gone');
    assert.equal(v.ask, null, 'no ask is left up');
    // (What another tab sent is stored and said to nobody: the page shows it at its next open.)
    for (const x of turns) {
      const stands = v.bubbles.filter((b) => isOf(x, b)).length;
      if (x.mine !== undefined) assert.ok(stands === 1 || (twin(x.words) && v.bubbles.some((b) => b.role === 'user' && b.text === x.words)), `${x.words} (row ${x.q}) stands once, not ${stands}`);
    }
    const every = turns.flatMap((x) => x.said);
    for (const m of new Set(every)) assert.ok(count(parts(v), m) >= count(every, m), `the answer ${m} is on the page, ${count(every, m)} of them`);
    // Each part once, in its order, where the page can tell whose it is: all sent from here, none while words
    // of the turn before were on their way. (Half a message of a stopped turn is stored nowhere, and stays.)
    // (One that hangs stands in the conversation for 80 s, where the answers around it are looked for.)
    if (!hung && turns.every((x) => x.mine && !x.unsure && !x.blind)) {
      // A message sent while the answer before it is still awaited, or an answer stored before its words were heard: in
      // doubt it may stand there twice, never less.
      for (const [k, x] of turns.entries()) {
        const got = under(v, x).filter((m) => every.includes(m));
        if (!turns[k + 1]?.waits && !x.early) assert.deepEqual(got, x.said, `under «${x.words}» each part of its answer, once, in order`);
        else assert.ok(got.every((m) => x.said.includes(m)) && x.said.every((m) => got.includes(m)), `under «${x.words}» all of its answer and nothing else: ${got} for ${x.said}`);
      }
      // (A bot's state that lags behind a new message can leave the page unsure: then it says nothing.)
      if (turns.at(-1)?.said.length && !turns.at(-1).failed && turns.every((x) => !x.lag && !x.waits && !twin(x.words))) assert.equal(v.awaited, false, 'nothing is awaited any more');
    }
    return v;
  } catch (e) {
    e.message = `SEED=${seed} (slow ${slow}): ${e.message}\n${ONE === null ? '' : `${log.join('\n')}\nThe page:\n${h.view().bubbles.map((b) => `  ${b.role === 'user' ? '>' : ' '} ${b.text.replaceAll('\n\n', ' / ')} ${b.seq ?? b.key}`).join('\n')}`}`;
    throw e;
  }
}

for (const seed of ONE === null ? Array.from({length: RUNS}, (_, i) => i + 1) : [ONE]) test(`order ${seed}`, async (t) => {
  t.mock.timers.enable({apis: ['setTimeout', 'Date'], now: Date.parse(AT)});
  t.mock.method(performance, 'now', () => Date.now()); // the page has one clock
  await story(t, seed);
});
