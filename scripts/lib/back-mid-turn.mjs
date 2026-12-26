// A bot left in the middle of its work, after it has said something, and picked again before it is done: what it said stands
// there and stays (app/src/chat/left-words.ts). Before, those words stood about a second, till the stored rows were read
// again, then went, and the conversation dropped by their height; they came back with the answer.
//
// Read on every drawn frame for more than two seconds from the pick: each bubble's place from the transcript's top, how far
// the transcript is scrolled, and how often each of the words is there. Then the turn ends: its one stored row takes the
// bubbles as they are, and only what is new comes under them.
// The words go, and are not kept, when the turn was stopped while the person was away, and when somebody asked again.
// When the turn ended meanwhile, its words stand in the two bubbles they were heard in, on every frame.
// Asked twice in the same words, each answer stands under its own question, also where they differ in a space only: question, answer,
// question, answer on every frame.
// That words are NOT there is only said of her own page, with her questions on it, once her rows were read again: one stored row has other
// words by then, and they are seen.
// Control: the words are never in the other bot's conversation, and the watch sees a bubble taken away for a frame, the first question
// too, and a conversation that is empty in its first frames, or in the first after the watch was read. The other bot's page is not
// taken for hers. What the page is asked for (endsIn, always) is run on made-up pages in scripts/back-mid-turn.test.mjs.
//
// And where the conversation stands. What makes each of these red:
//   at its end        Bea's conversation is shorter, and stands at its end as she is left. The router gives the page it goes to the
//                     scroll places of the page it left, so Ada opened where Bea had stood, her newest words under the message box:
//                     without the name each conversation has for the router (Transcript.tsx, scrollRestorationId).
//   One, card, Two    the bot says one thing and asks leave; it is given when the person is back. The first words stay over the card as
//                     the answer's row comes: with the words put where the row is (left-words.ts, withLeft).
//   scrolled up       into words that have no row yet: it opens there again. Without `heardAs` (shownBefore.ts; Transcript.tsx, isAt).
// BARKBOT_SHOTS=<folder>: a picture of each part.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TEXT = { native: { params: { item: { type: 'text' } } } };
const TOOL = { native: { params: { item: { type: 'tool_use', name: 'Bash', input: { command: 'ls', description: 'Listing the shelf' } } } } };
const ASKED = 'Please sort the shelf of made-up books.';
const ONE = `First words. ${'The shelf has more books than it has room for, so the big ones go to the foot of it. '.repeat(3).trim()}`;
const TWO = 'Second words. The small ones are sorted by colour now.';
const THREE = 'Third words. All of it is done.';
const LONG = `First words. ${'The shelf goes on behind the door, and the books there have not been counted since the spring. '.repeat(60).trim()}`;
const ASK = { id: 'ask-left-mid-turn', tool: 'Bash', input: { command: 'ls the-shelf' } };

/** Whether a page is `bot`'s own and its conversation ends in just `foot`, from the top down, each message by its first sentence. It is not
 *  where the way back failed, nor where one of them is gone, is there twice, or stands in another place. */
export const endsIn = (at, bot, foot) => at.bot === bot.id && at.name === bot.name && at.words.slice(-foot.length).join(' | ') === foot.join(' | ');
/** Whether just those five ended it on every frame of the watch. */
export const always = (seen, five) => seen.length > 0 && seen.every((f) => f.last === five.join(' | '));

export async function backMidTurn({ check, precondition, ev, open, base, page, click, until, wait, tileOf, stub, say, flip, first, second }) {
  const folder = process.env.BARKBOT_SHOTS;
  const shot = async (name) => { if (folder) writeFileSync(join(folder, `back-mid-turn-${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const kept = [first, second].map((b) => [b.session, stub.rowsBy.get(b.session)]), state = stub.stateBy.get(first.session), sent = [stub.answers.length, stub.to.length];
  const older = (name) => Array.from({ length: 24 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `${name} row ${i + 1}. A line of made-up words.`, inserted_at: new Date(Date.UTC(2026, 10, 15, 9, i)).toISOString() }));
  const row = (seq, role, source_markdown) => ({ seq, role, source_markdown, inserted_at: new Date().toISOString() });
  const message = (words) => { say('item_started', TEXT); say('text_delta', { native: { delta: words } }); say('item_completed', TEXT); };
  const replies = () => ev(() => [...document.querySelectorAll('.transcript .bubble[data-role="assistant"] .bubble-text')].map((x) => x.textContent.split('.')[0]).filter((x) => / words$/.test(x)));
  const named = (name) => until(() => ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name), 10000, name).catch(() => {});
  const has = (words) => until(() => ev((w) => [...document.querySelectorAll('.transcript .bubble-text')].some((x) => x.textContent.startsWith(w)), words), 10000, words).catch(() => {});

  // Reads after each frame, in a task of its own, so what is read was drawn. It starts before the pick, and keeps what it saw
  // from the first frame that has the bot's name, or its first words, for good: a frame with no words is kept too, first of all
  // or right after `frames`. Words that are not drawn (no box, or hidden) are not there.
  const watch = () => ev((name) => {
    window.__stopWatch?.();
    const seen = (window.__back = []), ch = new MessageChannel(), r1 = (x) => Math.round(x * 10) / 10;
    let on = true, n = 0, its = false;
    ch.port1.onmessage = () => {
      n++;
      const el = document.querySelector('.transcript');
      const top = el?.getBoundingClientRect().top ?? 0, tops = {}, times = {}, words = [];
      for (const t of el?.querySelectorAll('.turn') ?? []) {
        const w = t.querySelector('.bubble-text')?.textContent.split('.')[0];
        if (!w || !t.getClientRects().length || getComputedStyle(t).visibility === 'hidden') continue;
        words.push(w);
        times[w] = (times[w] ?? 0) + 1;
        tops[w] = r1(t.getBoundingClientRect().top - top);
      }
      its ||= !!times['First words'] || document.querySelector('.bot-pill [role=heading]')?.textContent === name;
      if (!its) return;
      if (seen.length < 3000) seen.push({ n, ms: Math.round(performance.now()), last: words.slice(-5).join(' | '), one: times['First words'] ?? 0, two: times['Second words'] ?? 0, three: times['Third words'] ?? 0, top1: tops['First words'] ?? null, top2: tops['Second words'] ?? null, asked: tops['Please sort the shelf of made-up books'] ?? null, scroll: el ? r1(el.scrollTop) : null, gap: el ? r1(el.scrollHeight - el.scrollTop - el.clientHeight) : null });
    };
    const frame = () => { if (on) ch.port2.postMessage(0), requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    window.__stopWatch = () => { on = false; };
  }, first.name);
  // For the control: the page is drawn empty for the first frames that have the bot's name, from the moment the name is there.
  const blankFirst = () => ev((name) => {
    const root = document.documentElement, f = requestAnimationFrame;
    const o = new MutationObserver(() => {
      if (document.querySelector('.bot-pill [role=heading]')?.textContent !== name) return;
      o.disconnect(); root.style.visibility = 'hidden';
      f(() => f(() => f(() => { root.style.visibility = ''; })));
    });
    o.observe(document.body, { childList: true, subtree: true, characterData: true });
  }, first.name);
  const frames = () => ev(() => window.__back.splice(0));
  // The frames that differ from the one before, the first of them: what a red one says.
  const turns = (seen) => seen.filter((f, i) => !i || ['last', 'one', 'two', 'three', 'top1', 'top2', 'asked', 'scroll', 'gap'].some((k) => f[k] !== seen[i - 1][k])).slice(0, 6);
  // Each of the two once on every frame, nothing moved by more than 1, and the conversation at its end: its newest words are seen.
  const still = (seen) => {
    const at = seen[0];
    return seen.length > 20 && seen.at(-1).ms - at.ms >= 2000 && seen.every((f) => f.gap < 2 && f.one === 1 && f.two === 1 && ['top1', 'top2', 'asked', 'scroll'].every((k) => f[k] !== null && Math.abs(f[k] - at[k]) <= 1));
  };

  const pick = async (bot) => { const at = await tileOf(bot.name); if (at) await click(...at); await named(bot.name); };
  /** How far the conversation is from its end, and where its first words stand. */
  const stands = () => ev(() => {
    const el = document.querySelector('.transcript'), row = [...el.querySelectorAll('.turn')].find((t) => t.querySelector('.bubble-text')?.textContent.startsWith('First words')), b = el.getBoundingClientRect(), r = row?.getBoundingClientRect();
    return { gap: el.scrollHeight - el.scrollTop - el.clientHeight, top: r ? r.top - b.top : null, bottom: r ? r.bottom - b.top : null, high: b.height };
  });
  // What stands under the question, from the top down: each message by its first sentence, and an answered card.
  const order = () => ev((asked) => {
    const all = [...document.querySelectorAll('.transcript .bubble-text, .transcript .decided')].map((x) => (x.matches('.decided') ? 'card' : x.textContent.split('.')[0]));
    return all.slice(all.lastIndexOf(asked) + 1).join(' | ');
  }, ASKED.split('.')[0]);
  // Whose page it is, and each message on it by its first sentence.
  const look = () => ev(() => ({ bot: new URLSearchParams(location.search).get('bot'), name: document.querySelector('.bot-pill [role=heading]')?.textContent ?? null, words: [...document.querySelectorAll('.transcript .bubble-text')].map((x) => x.textContent.split('.')[0]) }));
  const brief = (at) => ({ ...at, words: at.words.slice(-7) }); // what a red one says
  // Her stored row 24 has other words from here, no longer than they were. Till all her rows are read again her page has the words she was left with
  // (routes/index.tsx, `was`), so with the new ones on it it stands on what is stored now.
  const newWords = (when) => { const words = `${first.name} row 24, read ${when}`; stub.rowsBy.get(first.session)[23].source_markdown = `${words}.`; return words; };
  // Her page once those are seen, or as it is after ten seconds without them.
  const readAgain = async (words) => { await until(async () => (await look()).words.includes(words), 10000, words).catch(() => {}); return look(); };
  const QUESTION = ASKED.split('.')[0];
  const twoThings = async () => { message(ONE); message(TWO); say('item_started', TOOL); await has('Second words.'); };
  // Ada is asked, says two things (or does `work`), starts on a third, and is left for Bea.
  const leave = async (part, work = twoThings, said = ['First words', 'Second words'], away = async () => {}, since = [row(25, 'user', ASKED)]) => {
    stub.rowsBy.set(first.session, [...older(first.name), ...since]);
    stub.rowsBy.set(second.session, older(second.name));
    flip(first.session, 'idle');
    await open(`${base}/?bot=${first.id}`);
    await has(ASKED);
    await until(() => stub.streams.some((s) => s.sid === first.session), 15000, 'her stream').catch(() => {});
    await wait(1500);
    flip(first.session, 'working');
    say('turn_started'); await work(); await wait(600);
    const before = await replies(), { gap } = await stands();
    check(`${part}: the conversation stands at its end before anybody goes`, gap < 2, { gap });
    await away();
    await pick(second); await has(`${second.name} row 24.`); await wait(500);
    const other = await replies();
    precondition(`${part}: ${first.name} had said ${said.length === 1 ? 'one thing' : 'two things'} and was still at work when she was left for ${second.name}`, before.join('|') === said.join('|'), { before });
    check(`${part}: her words are not in ${second.name}'s conversation`, other.length === 0, { other });
  };
  const back = async (more = async () => {}) => { await watch(); await more(); await pick(first); await has(ASKED); await wait(3200); return frames(); };

  try {
    // 1. Still at work.
    await leave('still at work');
    let seen = await back();
    await shot('1-back');
    check(`${first.name} left in the middle of her work and picked again before the end: what she said is there once on every frame for two seconds, neither it nor the conversation moves, and the conversation stands at its end`, still(seen), { frames: seen.length, changes: turns(seen), last: seen.at(-1) });
    // The control: one of the two taken away for a frame is seen.
    await ev(() => new Promise((done) => { const t = [...document.querySelectorAll('.transcript .turn')].find((x) => x.querySelector('.bubble-text')?.textContent.startsWith('Second words')), f = requestAnimationFrame; if (!t) return done(); t.style.display = 'none'; f(() => f(() => { t.style.display = ''; f(() => f(done)); })); }));
    await wait(100);
    const gone = await frames();
    check('control: the watch sees the last bubble go for a frame', gone.some((f) => f.top2 === null || Math.abs(f.top2 - gone[0].top2) > 1), turns(gone));
    // And all of them not drawn from the moment the frames were taken out of the watch: its next frames are empty, and are kept.
    await ev(() => new Promise((done) => { const el = document.querySelector('.transcript'), f = requestAnimationFrame; window.__back.splice(0); el.style.visibility = 'hidden'; f(() => f(() => { el.style.visibility = ''; f(() => f(done)); })); }));
    await wait(100);
    const empty = await frames();
    check('control: the watch sees a conversation that is empty in the very next frames after it was read', empty[0]?.one === 0 && empty[0].two === 0 && empty.at(-1).one === 1, turns(empty));
    // The turn ends: one row for all three. The bubbles are the ones that stood there.
    await ev(() => { window.__stood = [...document.querySelectorAll('.transcript .turn')].filter((t) => /^(First|Second) words/.test(t.querySelector('.bubble-text')?.textContent ?? '')); });
    message(THREE);
    stub.rowsBy.get(first.session).push(row(26, 'assistant', `${ONE}\n\n${TWO}\n\n${THREE}`));
    say('turn_completed'); flip(first.session, 'idle');
    await has('Third words.'); await wait(1500);
    seen = await frames();
    const end = { words: await replies(), stood: await ev(() => [window.__stood.length, window.__stood.every((t) => t.isConnected)]), status: await ev(() => document.querySelector('.sr-status')?.textContent ?? null), line: await ev(() => !!document.querySelector('.working')) };
    await shot('2-answered');
    check('the turn ends: the two bubbles are the same ones, never gone and never twice, the rest comes under them, in sight, and she is said to have replied', end.words.join('|') === 'First words|Second words|Third words' && end.stood[0] === 2 && end.stood[1] && !end.line && / replied$/.test(end.status ?? '') && seen.length > 0 && seen.at(-1).gap < 2 && seen.every((f) => f.one === 1 && f.two === 1 && f.three <= 1), { ...end, changes: turns(seen) });

    // 2. Done while the person was away: the answer is one row, and stands as it was heard.
    await leave('done meanwhile');
    stub.rowsBy.get(first.session).push(row(26, 'assistant', `${ONE}\n\n${TWO}`));
    flip(first.session, 'idle');
    seen = await back();
    await shot('3-done-meanwhile');
    check('she was done while the person was away: her two bubbles stand as they were, once on every frame, at the end of the conversation, and do not become one', still(seen), { frames: seen.length, changes: turns(seen), last: seen.at(-1) });

    // The control: her page drawn empty in its first frames is no still one.
    await pick(second); await has(`${second.name} row 24.`); await wait(500);
    seen = await back(blankFirst);
    check(`control: the watch sees ${first.name}'s conversation empty in the first frames that have her name, and full after them, and does not call that still`, seen[0]?.one === 0 && seen[0].two === 0 && seen.at(-1).one === 1 && !still(seen), { frames: seen.length, changes: turns(seen) });

    // 3. Stopped while the person was away: no row will ever have those words.
    await leave('stopped meanwhile');
    // The control: a way back that failed leaves the person on the other bot's page, where none of her words are either.
    const other = await look(), its2 = other.words.slice(-2);
    check(`control: ${second.name}'s page is not taken for ${first.name}'s, whatever stands on it`, endsIn(other, second, its2) && !endsIn(other, first, its2), brief(other));
    flip(first.session, 'idle');
    let mark = newWords('again');
    await back();
    let now = await readAgain(mark);
    check('she was stopped while the person was away: her words of that turn are not kept', endsIn(now, first, [mark, QUESTION]) && (await replies()).length === 0, { ...brief(now), replies: await replies() });

    // 4. Asked again while the person was away (another device), and at work on that.
    for (const [how, again] of [['', 'Leave the shelf. Count the made-up chairs.'], [', in the same words', ASKED]]) {
      await leave(`asked again${how}`);
      stub.rowsBy.get(first.session).push(row(26, 'user', again));
      mark = newWords('again');
      await back();
      now = await readAgain(mark);
      await shot(`4-asked-again${how ? '-same-words' : ''}`);
      check(`somebody asked her again${how} while the person was away: her words to the message before are not kept`, endsIn(now, first, [mark, QUESTION, again.split('.')[0]]) && (await replies()).length === 0, { ...brief(now), replies: await replies() });
    }

    // 5. She says one thing and asks leave. It is given when the person is back.
    const said = ['First words'], asks = async () => {
      message(ONE);
      say('approval_requested', { approval_id: ASK.id, native: { kind: 'approval_requested', approval_id: ASK.id, tool_name: ASK.tool, input: ASK.input } });
      flip(first.session, 'blocked');
      await has('First words.');
      await allow();
    };
    // Where Allow stands, or null: no card came.
    const allow = async () => {
      const spot = () => ev(() => { const b = document.querySelector('.ask .ask-allow'); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await until(spot, 10000, 'the card').catch(() => {});
      return spot();
    };
    const its = (status) => ({ ...row(26, 'approval', ASK.tool), metadata: { request_id: ASK.id, tool_name: ASK.tool, input: ASK.input, approval_status: status } });
    await leave('leave asked for', asks, said, async () => stub.rowsBy.get(first.session).push(its('pending')));
    seen = await back();
    check('back at a bot that waits for leave: her words are there once, and she stands at the end of the conversation, with the card', seen.length > 20 && seen.every((f) => f.one === 1) && seen.at(-1).gap < 2 && !!(await allow()), { frames: seen.length, changes: turns(seen), last: seen.at(-1) });
    const at = await allow(), had = stub.answers.length;
    if (at) await click(...at);
    await until(() => stub.answers.length > had, 5000, 'the answer to reach the stand-in').catch(() => {});
    stub.rowsBy.get(first.session)[25] = its('allowed');
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    flip(first.session, 'working');
    await until(async () => (await order()).includes('card'), 5000, 'the answered card').catch(() => {});
    await wait(600);
    const pressed = await order();
    await shot('5-allowed');
    message(TWO);
    stub.rowsBy.get(first.session).push(row(27, 'assistant', `${ONE}\n\n${TWO}`));
    say('turn_completed'); flip(first.session, 'idle');
    await has('Second words.'); await wait(1500);
    const answered = await order(), { gap } = await stands();
    await shot('6-allowed-answered');
    check('leave given when the person is back: the first words stay over the answered card when the answer is stored, and the new ones come under it, in sight', pressed === 'First words | card' && answered === 'First words | card | Second words' && gap < 2, { sent: stub.answers.length - had, pressed, answered, gap });
    await pick(second); await has(`${second.name} row 24.`); await wait(500);
    await pick(first); await has('Second words.'); await wait(1800);
    const again = await order();
    check('and so they stand when she is left and picked once more', again === 'First words | card | Second words', { again });
    // The record: the card's row, then ONE row for the whole answer. Nothing in it says where in the answer she asked.
    await open(`${base}/?bot=${first.id}`);
    await has('First words.'); await wait(1500);
    const anew = await order(), whole = await ev(() => [...document.querySelectorAll('.transcript .bubble-text')].map((x) => x.textContent).filter((x) => /First words\.|Second words\./.test(x)));
    check('a page opened anew has what is stored: the card, then the whole answer as one message, each word once', anew === 'card | First words' && whole.length === 1 && whole[0].split('First words.').length === 2 && whole[0].split('Second words.').length === 2, { anew, bubbles: whole.length });

    // 6. The person had scrolled up into words that have no row yet.
    let read = null;
    await leave('scrolled up', async () => { message(LONG); say('item_started', TOOL); await has('First words.'); }, said, async () => {
      await ev(() => { document.querySelector('.transcript').scrollTop -= 150; });
      await wait(400);
      read = await stands();
    });
    precondition('scrolled up: the words with no row fill the conversation from its top down', read.gap > 100 && read.top < 0 && read.bottom > read.high, read);
    seen = await back();
    await shot('7-scrolled-up');
    // The place is set once more in the two frames after the first (Transcript.tsx, `restore`).
    check('left scrolled up in words that have no row yet: the conversation opens at the same line, and stays there', seen.length > 20 && seen.every((f) => f.one === 1) && seen.slice(3).every((f) => f.top1 !== null && Math.abs(f.top1 - read.top) <= 1), { read, changes: turns(seen), last: seen.at(-1) });

    // 7. The same question twice. The first answer is stored, and has the same letters as what she says to the second: only the
    // spaces differ. Each stands under its own question, on every frame, before the end and after it.
    const CLOSE = `${ONE}\n\n${TWO}`.replace('First words', 'Firstwords'), PAIR = [QUESTION, 'Firstwords', QUESTION, 'First words', 'Second words'];
    const each = (at) => endsIn(at, first, [mark, ...PAIR]) && at.words.filter((w) => w === 'Firstwords').length === 1;
    await leave('the same question twice', twoThings, undefined, undefined, [row(25, 'user', ASKED), row(26, 'assistant', CLOSE), row(27, 'user', ASKED)]);
    mark = newWords('again');
    seen = await back();
    now = await readAgain(mark);
    await shot('8-asked-twice');
    check('the same question twice, and she is at work on the second: the first keeps its own answer, and what she said to the second stands under that, once on every frame', still(seen) && always(seen, PAIR) && each(now), { now: brief(now), changes: turns(seen), last: seen.at(-1) });
    // The control: the first question not drawn for two frames. It keeps its room, so the conversation stays at its end.
    await frames();
    await ev((asked) => new Promise((done) => { const t = [...document.querySelectorAll('.transcript .turn')].find((x) => x.querySelector('.bubble-text')?.textContent.startsWith(asked)), f = requestAnimationFrame; if (!t) return done(); t.style.visibility = 'hidden'; f(() => f(() => { t.style.visibility = ''; f(() => f(done)); })); }), QUESTION);
    await wait(100);
    const without = await frames();
    check('control: the watch sees the first of the two questions go, with all under it as it was, and does not call that the whole pair', without.some((f) => f.last.endsWith(PAIR.slice(1).join(' | ')) && !always([f], PAIR)) && always(without.slice(-1), PAIR) && !always(without, PAIR), turns(without));
    stub.rowsBy.get(first.session).push(row(28, 'assistant', `${ONE}\n\n${TWO}`));
    say('turn_completed'); flip(first.session, 'idle'); await wait(2500);
    seen = await frames();
    now = await look();
    check('and so when that turn has ended', always(seen, PAIR) && each(now), { now: brief(now), changes: turns(seen) });
    await pick(second); await has(`${second.name} row 24.`); await wait(500);
    mark = newWords('once more');
    seen = await back();
    now = await readAgain(mark);
    check('and so when she is left and picked once more', still(seen) && always(seen, PAIR) && each(now), { now: brief(now), changes: turns(seen), last: seen.at(-1) });
  } finally {
    stub.answers.splice(sent[0]); stub.to.splice(sent[1]);
    await ev(() => window.__stopWatch?.()).catch(() => {});
    for (const [session, rows] of kept) if (rows) stub.rowsBy.set(session, rows); else stub.rowsBy.delete(session);
    flip(first.session, 'idle');
    if (state === undefined) stub.stateBy.delete(first.session); else flip(first.session, state);
  }
}
