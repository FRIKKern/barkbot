// Nothing on the page jumps, flashes or stands empty for a moment while a person does the ordinary things. Followed on every
// drawn frame, by place and size: the name pill, the newest messages, the message box, the panel and the bot list; and what
// is empty. Through the first opening, with a kept conversation and with none; a press on a bot not seen before, and on one
// seen; Enter with one line, five lines and a picture; an answer that begins, grows past the window's foot and ends; a
// picture that comes late; the panel closed and opened; the message box growing and shrinking. The stand-in is slow in each.
// It fails when something moves that nobody moved, moves there and back, or is empty and then full though its words were
// kept (jumps.mjs). It counts frames and places, never milliseconds: a slow machine draws fewer frames, not other ones.
// A name pill or a message box that is gone for a frame is a fault like any other, from the first frame that has either of them on.
//
// Movement that is meant, and why it is no jump:
//   the messages go up as something new comes under them    the conversation follows its end
//   a message that comes slides its last 12 up              recorded on 1.2.3 (moves.test.mjs); not one that was stored
//   the word under Bot's computer goes, and comes once      while a pick loads the next bot's is not known, and an old one is
//     on a pick                                               never shown as true; its card and its name stand meanwhile
//   the panel's width, and the pill in the middle with it   the panel slides for 0.3 s, as in the real app
//   the box's top, one way                                  it moves to its new height (boxMoves.ts), its foot stands
//   a bot never opened on this page is empty, then full     its words are not here yet; so is every bot on a fresh load
// Nothing goes down as the working line goes: it stands in the room at the foot, as in the real app's recorded turns (Transcript.tsx atFoot).
// The messages are measured from the box's top, which has rules of its own.
// BARKBOT_SHOTS=<folder>: still-frames.txt there names every jump with the frames about it, and a picture ends each part.
import { randomUUID } from 'node:crypto';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jumps, told } from './jumps.mjs';

// Runs in the page from before its first drawing. Reads right after each frame, in a task of its own, so what is read was drawn.
const WATCH = `(() => {
  if (window.top !== window) return;
  const r1 = (x) => Math.round(x * 10) / 10, kept = [], ch = new MessageChannel();
  let n = 0, was = '', stood = false;
  const rect = (q) => document.querySelector(q)?.getBoundingClientRect() ?? null;
  const read = () => {
    n++;
    const pill = rect('.bot-pill'), box = rect('.convo > .composer-wrap .composer'), panel = rect('aside.details');
    if (!stood && !pill && !box) return; // nothing of the page is drawn yet
    stood = true;
    const rows = {}, all = [...document.querySelectorAll('.transcript .turn')], work = rect('.transcript .working'), tile = [...document.querySelectorAll('.transcript .tile')].at(-1);
    for (const t of all.slice(-6)) {
      const b = t.querySelector('.bubble'), words = t.querySelector('.bubble-text')?.textContent.split('.')[0].concat('.') ?? 'pictures'; // its first sentence
      const drawn = b ?? t.querySelector('.picture-tiles, .file-stack');
      const at = t.getBoundingClientRect(), by = drawn ? getComputedStyle(drawn).transform : 'none';
      rows[words] = { top: r1(at.top), foot: r1(at.bottom), slid: by === 'none' ? 0 : r1(new DOMMatrix(by).m42) };
    }
    const card = rect('aside.details .computer'), said = rect('aside.details .computer-name');
    const img = tile?.querySelector('img'), tr = tile?.getBoundingClientRect();
    const now = {
      name: document.querySelector('.bot-pill [role=heading]')?.textContent ?? '', pill: pill && [r1(pill.left), r1(pill.top), r1(pill.width)],
      box: box && [r1(box.top), r1(box.bottom)], panel: panel && [r1(panel.right), r1(panel.width)], who: document.querySelector('.who-name')?.value ?? '',
      state: '=' + (document.querySelector('.computer-state')?.textContent ?? ''), turns: document.querySelectorAll('aside.details button.turn').length || null,
      rail: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => r1(t.getBoundingClientRect().top)).join(' '),
      card: card && said ? [r1(card.height), r1(said.top - card.top)].join(' ') : null,
      count: all.length, rows, work: work ? r1(work.height) : 0, clear: work && box ? r1(box.top - work.bottom) : null,
      tile: tr ? [r1(tr.width), r1(tr.height)].join(' x ') : null, drawn: !!img && img.complete && img.naturalWidth > 0,
      line: '=' + [...document.querySelectorAll('.composer-lines, .chat-note')].map((e) => e.textContent.trim()).filter(Boolean).join(' | '),
    };
    const s = JSON.stringify(now);
    if (s !== was && kept.length < 4000) kept.push({ n, ...now });
    was = s;
  };
  ch.port1.onmessage = read;
  const frame = () => { ch.port2.postMessage(0); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  // What was seen since last asked, the look it has now first in the next. to: the last frame that was looked at with it.
  window.__frames = () => { const out = kept.splice(0); if (out.length) (out.at(-1).to = n), kept.push(out.at(-1)); return out; };
})();`;

// What stands on every page: its name, where it is in a frame, and how it may move (jumps.mjs).
const frame = [['the name pill', (f) => f.pill?.join(' '), 'still'], ['the box', (f) => f.box?.join(' '), 'still'], ['the panel', (f) => f.panel?.join(' '), 'still'], ['the bot list', (f) => f.rail, 'still']];
// As a page opens, the pill and the box count from the first frame that was looked at: one of them alone, and the other late, is a
// fault. scripts/still-frames.test.mjs runs these on made-up frames.
export const OPENING = frame.map(([thing, read, way], i) => (i < 2 ? [thing, read, way, { from: 0 }] : [thing, read, way]));

const PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TEXT = { native: { params: { item: { type: 'text' } } } };
const LONG = 'words enough to fill the line and go on to the next one, '.repeat(16);

export async function stillFrames({ check, precondition, ev, open, base, page, click, key, until, wait, tileOf, stub, say, flip, windowFocus, first, second, none }) {
  const folder = process.env.BARKBOT_SHOTS, file = folder && join(folder, 'still-frames.txt');
  const note = (words) => { if (file) appendFileSync(file, `${words}\n`); };
  const shot = async (name) => { if (folder) writeFileSync(join(folder, `still-frames-${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const kept = [first, second].map((b) => [b.session, stub.rowsBy.get(b.session)]), turned = stub.turns.get(first.session), delay = stub.readDelay, hold = stub.holdMs;
  const rows = (name) => Array.from({ length: 24 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `${name} row ${i + 1}. A line of made-up words.`, inserted_at: new Date(Date.UTC(2026, 10, 15, 9, i)).toISOString() }));
  const id = `${randomUUID()}${randomUUID()}`.replaceAll('-', ''); // the late picture's: 64 of 0-9 and a-f, as Barkpark's
  const NEWEST = (b) => `${b.name} row 24.`;
  const frames = () => ev(() => window.__frames());
  const foot = (id) => (f) => (f.rows[id] && f.box ? Math.round((f.rows[id].foot - f.box[0]) * 10) / 10 : null);
  // One part: each thing that was followed, every jump of it to the file, and one check for them all.
  const part = (what, seen, things) => {
    note(`\n${what}: ${seen.length} different frames`);
    const found = {};
    for (const [thing, read, way, more] of things) {
      const js = jumps(seen, read, way, more);
      if (js.length) found[thing] = js.slice(0, 4);
      for (const j of js.slice(0, 12)) note(`  ${thing}, frame ${j.n}: ${j.why}, ${JSON.stringify(j.from)} to ${JSON.stringify(j.to)}\n${told(seen, read, j)}`);
    }
    if (!Object.keys(found).length) note('  nothing jumped');
    check(what, !Object.keys(found).length, found);
  };
  const [PILL, BOX, SIDE, RAIL] = frame, LINE = ['the lines over the box', (f) => f.line, 'still'];
  const slides = (name) => ['a stored message slides', (f) => Math.max(0, ...Object.entries(f.rows).filter(([id]) => id.startsWith(`${name} row`)).map(([, r]) => Math.abs(r.slid))), 'still'];
  const ready = (id) => until(() => ev((id) => [...document.querySelectorAll('.transcript .bubble-text')].some((x) => x.textContent.startsWith(id)), id), 15000, id).catch(() => {});
  // A stream that answers late, as a page opens it.
  const slowly = () => { stub.holdMs = 700; stub.holdHeaders = 1; };
  const opened = async (bot) => { await open(`${base}/?bot=${bot.id}`); await windowFocus(true); await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 500, y: 300 }); };
  const type = async (words) => { await ev(() => document.querySelector('.convo .prompt').focus()); await page.send('Input.insertText', { text: words }); };
  const newLine = async () => {
    const send = (type, k, modifiers, vk, more = {}) => page.send('Input.dispatchKeyEvent', { type, key: k, code: k === 'Shift' ? 'ShiftLeft' : k, modifiers, windowsVirtualKeyCode: vk, ...more });
    await send('rawKeyDown', 'Shift', 8, 16); await send('rawKeyDown', 'Enter', 8, 13); await send('char', 'Enter', 8, 13, { text: '\r' }); await send('keyUp', 'Enter', 8, 13); await send('keyUp', 'Shift', 0, 16);
  };
  // Enter, and Barkpark's answer to the send half a second after it has it. Then the frames.
  const enter = async (id) => {
    await wait(500); await frames();
    stub.holdSend = true; await key('Enter');
    await until(() => stub.heldSends.length > 0, 10000, 'the message on its way').catch(() => {});
    const held = stub.heldSends.length;
    await wait(500); stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(true));
    await wait(700);
    const seen = await frames();
    precondition(`"${id}" was sent, slowly, and stands in the conversation`, held === 1 && !!seen.at(-1)?.rows[id], { held, last: seen.at(-1) });
    return seen;
  };
  const begin = async () => { flip(first.session, 'working'); say('turn_started'); await wait(500); };
  const answers = async (words) => { say('item_started', TEXT); for (const bit of words.match(/[\s\S]{1,200}/g)) { say('text_delta', { native: { delta: bit } }); await wait(60); } say('item_completed', TEXT); await wait(500); };
  const ends = async () => { say('turn_completed'); flip(first.session, 'idle'); await wait(1500); };

  await page.send('Page.enable'); // without it the watch never runs on the new page (turn-live.mjs)
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  try {
    note(`\n==== a run ====`);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); // the hosted macOS runner asks for less: then nothing slides, and nothing is seen
    stub.rowsBy.set(first.session, rows(first.name)); stub.rowsBy.set(second.session, rows(second.name));
    stub.turns.set(first.session, { ran: [], without: [], busy: false }); // its turns are this rule's

    // 1. The first opening.
    slowly(); await opened(first); await ready(NEWEST(first)); await wait(1500);
    let seen = await frames();
    precondition('the kept conversation came after the page', seen[0]?.count === 0 && seen.at(-1).count === 24, { first: seen[0], last: seen.at(-1) });
    await shot('1-opened');
    part('a fresh opening with a kept conversation: the page stands from its first frame, and the newest message from the frame it comes', seen, [...OPENING, LINE, ['the newest message', (f) => f.rows[NEWEST(first)]?.foot, 'still'], slides(first.name)]);

    // The control: the watch sees a box that goes 6 down for two frames and back.
    await ev(() => new Promise((done) => { const c = document.querySelector('.convo .composer'), f = requestAnimationFrame; c.style.transform = 'translateY(6px)'; f(() => f(() => f(() => { c.style.transform = ''; f(() => f(done)); }))); }));
    await wait(200);
    const nudged = jumps(await frames(), BOX[1], 'still');
    check('control: a box put 6 lower for two frames and back is seen to jump, twice', nudged.length === 2, nudged);
    // And it sees each of the two taken away for two frames: out of the watch's reach by its class, which React does not write again.
    const gone = {};
    for (const [what, sel, read] of [['the name pill', '.bot-pill', PILL[1]], ['the box', '.convo > .composer-wrap .composer', BOX[1]]]) {
      await frames();
      await ev((sel) => new Promise((done) => { const c = document.querySelector(sel), its = sel.split('.').at(-1), f = requestAnimationFrame; c.classList.remove(its); f(() => f(() => f(() => { c.classList.add(its); f(() => f(done)); }))); }), sel);
      await wait(200);
      gone[what] = jumps(await frames(), read, 'still').map((j) => j.why);
    }
    check('control: a name pill and a message box that are not there for two frames are each seen to go and to come back', Object.values(gone).every((why) => why[0] === 'gone' && why[1] === 'back again'), gone);

    await opened(none); await wait(1500);
    seen = await frames();
    precondition('the page with no conversation was looked at on more than one frame', seen.length > 0 && seen.at(-1).to > seen[0].n, { frames: seen.length, first: seen[0]?.n, to: seen.at(-1)?.to });
    part('a fresh opening with no conversation: the page stands from its first frame, and no message shows', seen, [...OPENING, LINE, ['messages', (f) => f.count, 'still', { is: 0 }]]);
    await shot('2-none');

    // 2. Another bot, not seen on this page, then the first again. The records are slow as well as the streams.
    await opened(first); await ready(NEWEST(first)); await wait(800);
    const place = (await frames()).at(-1).rows[NEWEST(first)]?.foot;
    stub.readDelay = 400;
    const pick = async (bot) => { slowly(); const at = await tileOf(bot.name); if (at) await click(...at); await until(() => ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, bot.name), 10000, bot.name).catch(() => {}); await ready(NEWEST(bot)); await wait(1800); return frames(); };
    const picked = [['the name in the pill', (f) => f.name, 'once'], ['the name pill', PILL[1], 'once'], ['the name in the panel', (f) => f.who, 'once'], BOX, SIDE, RAIL, LINE, ["the computer's card and its name", (f) => f.card, 'still'], ["the computer's word", (f) => f.state, 'still', { meant: (before, now) => before.state === '=' || now.state === '=' }]];
    // Gone once at most: a word that flickers is no pick that loads.
    const wordGoes = (seen) => seen.filter((f, i) => i > 0 && f.state === '=' && seen[i - 1].state !== '=').length;
    const other = (bot, not) => [`${not.name}'s words under ${bot.name}'s name`, (f) => (f.name === bot.name && Object.keys(f.rows).some((id) => id.startsWith(`${not.name} row`)) ? 'there' : 'none'), 'still', { is: 'none' }];
    seen = await pick(second);
    precondition(`${second.name} was not seen before and her words came late`, seen.some((f) => f.name === second.name && f.count === 0) && seen.at(-1).count === 24, { frames: seen.length, last: seen.at(-1) });
    await shot('3-picked');
    part('a press on a bot not seen before: its name comes at once and once, its words once, and all else stands', seen, [...picked, ['the newest message', (f) => f.rows[NEWEST(second)]?.foot, 'still'], slides(second.name), other(second, first)]);
    const goes = [wordGoes(seen)];

    seen = await pick(first);
    const from = seen.find((f) => f.name === first.name)?.n ?? 0;
    precondition(`${first.name} is open again`, from > 0 && seen.at(-1).name === first.name, { last: seen.at(-1) });
    await shot('4-back');
    part('a press on a bot seen before: its words are there from the first frame that has its name, where they stood, and stay', seen, [...picked, ['the newest message', (f) => f.rows[NEWEST(first)]?.foot, 'still', { from }], slides(first.name), other(first, second)]);
    check('and they stand where they stood when it was left', Math.abs((seen.find((f) => f.n >= from && f.rows[NEWEST(first)])?.rows[NEWEST(first)].foot ?? NaN) - place) <= 1, { place, now: seen.at(-1).rows[NEWEST(first)] });
    part("a press on a bot seen before: the panel's turns do not go and come", seen, [['turns', (f) => (f.turns ? 'there' : null), 'still', { from }]]);
    goes.push(wordGoes(seen));
    check("the computer's word goes at most once on each of the two picks, and is there at the end", goes.every((n) => n <= 1) && seen.at(-1).state !== '=', { goes, last: seen.at(-1).state });
    stub.readDelay = delay;

    // 3. Enter, and an answer. Each message's turn is played to its end, so the next one does not wait for it.
    const sent = (id) => [PILL, SIDE, RAIL, LINE, ["the box's foot", (f) => f.box?.[1], 'still'], ["the box's top", (f) => f.box?.[0], 'down', { near: 2 }], ['the message', foot(id), 'up'], ['the message before it', foot(NEWEST(first)), 'up']];
    await opened(first); await ready(NEWEST(first)); await wait(800);
    await type('One line sent.');
    part('Enter with one line: the message stands from the frame it comes, and what is over it goes up for it once', await enter('One line sent.'), sent('One line sent.'));
    await shot('5-one-line');

    await begin(); await answers(`Answer one. ${LONG}`); await answers(`Answer two. ${LONG}`); await answers(`Answer three. ${LONG}`); await ends();
    seen = await frames();
    precondition('the answer came in three, past the window, with a working line that went', seen.some((f) => f.work > 0) && seen.at(-1).work === 0 && !!seen.at(-1).rows['Answer three.'] && !(seen.at(-1).rows['One line sent.']?.top > 0), { last: seen.at(-1) });
    await shot('6-answered');
    part('an answer that begins, grows past the foot and ends: the conversation follows it one way, and the frame stands', seen, [...frame, LINE, ['the message', foot('One line sent.'), 'up'], ['the first of it', foot('Answer one.'), 'up'], ['the last of it', foot('Answer three.'), 'still']]);
    const alone = seen.filter((f) => !f.rows['Answer one.']), room = Math.min(...seen.filter((f) => f.work > 0).map((f) => f.clear));
    part('the working line comes before the answer, and the message over it does not move for it', alone, [['the message', foot('One line sent.'), 'still']]);
    check('and it stands clear of the box on every frame', alone.some((f) => f.work > 0) && room >= 0, { room });
    const lines = seen.filter((f, i) => f.work > 0 && !(seen[i - 1]?.work > 0)).length;
    check('and the working line comes once in the turn', lines === 1, { came: lines });

    for (const [i, words] of ['Five of them.', 'two', 'three', 'four', 'five'].entries()) { if (i) await newLine(); await type(words); }
    await wait(500);
    const five = 'Five of them.';
    seen = await enter(five);
    precondition('the box had five lines, and shrank', seen.at(-1).box?.[0] - seen[0].box?.[0] > 40, { from: seen[0].box, to: seen.at(-1).box });
    part('Enter with five lines: the box goes down to one line one way, its foot stands, and the message comes once', seen, sent(five).map((t) => (t[0] === 'the message before it' ? [t[0], foot('Answer three.'), 'up'] : t)));
    await shot('7-five-lines');
    await begin(); await answers('Short answer.'); await ends();

    await ev(async (data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), dt = new DataTransfer(); dt.items.add(new File([bytes], 'dot.png', { type: 'image/png' }));
      const input = document.querySelector('.composer-wrap input[type=file]'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    }, PICTURE);
    await until(() => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 1), 8000, 'the picture in the box').catch(() => {});
    await type('With a dot.'); await wait(600);
    stub.holdUpload = true;
    const stored = until(() => stub.heldUploads.length > 0, 10000, 'the upload').catch(() => {}).then(() => wait(500)).then(() => { stub.holdUpload = false; stub.heldUploads.splice(0).forEach((take) => take()); });
    seen = await enter('With a dot.'); await stored;
    part('Enter with a picture: its square and its words come once and stand, before and after it is stored', seen, [...sent('With a dot.').filter(([t]) => t !== 'the message before it'), ['its square', (f) => (f.rows['With a dot.'] ? f.tile : 'not yet'), 'once'], ['the square\'s row', foot('pictures'), 'up']]);
    await shot('8-picture');
    await begin(); await answers('Short again.'); await ends();

    // 4. A picture that comes late. Under an id of its own each time: the browser keeps a stored picture for a year, so in a second
    // try the one of the first was there from the first frame.
    let comes; const came = new Promise((ok) => (comes = ok));
    stub.pictures.set(`${first.session}/${id}`, { data: PICTURE, media_type: 'image/png', wait: () => came });
    stub.rowsBy.set(first.session, [...rows(first.name), { seq: 25, role: 'assistant', source_markdown: 'A late one.', inserted_at: '2026-11-15T09:30:00Z', attachments: [{ id, media_type: 'image/png', byte_size: 70, name: 'late.png', url: `/v1/chat/sessions/${first.session}/attachments/${id}` }] }]);
    await opened(first); await ready('A late one.'); await wait(800);
    const early = (await ev(() => window.__frames().at(-1)));
    comes(); await until(() => ev(() => { const i = [...document.querySelectorAll('.transcript .tile img')].at(-1); return !!i && i.complete && i.naturalWidth > 0; }), 10000, 'the late picture').catch(() => {}); await wait(500);
    seen = await frames();
    precondition('the picture was not there, and came', early?.drawn === false && seen.at(-1)?.drawn === true, { early, last: seen.at(-1) });
    part('a picture that comes late: its square had its size and its place, and nothing moves for it', seen, [...frame, ['its square', (f) => f.tile, 'still'], ['its words', (f) => f.rows['A late one.']?.foot, 'still'], ['the message over it', (f) => f.rows[NEWEST(first)]?.foot, 'still']]);
    await shot('9-late');

    // 5. The panel. Pressed without the mouse: under it the pill opens up for its mark, 16 wider (convo.css).
    stub.rowsBy.set(first.session, rows(first.name));
    await opened(first); await ready(NEWEST(first)); await wait(800); await frames();
    for (const [what, way] of [['closed', 'up'], ['opened', 'down']]) { // of the number: 'up' is narrower, 'down' wider
      await ev(() => document.querySelector('.bot-pill').click()); await wait(1000);
      seen = await frames();
      precondition(`the panel was ${what}`, Math.abs(seen.at(-1).panel[1] - seen[0].panel[1]) > 200, { from: seen[0].panel, to: seen.at(-1).panel });
      part(`the panel ${what}: it slides one way, the pill with it, and the newest message, the box and the bot list keep their height`, seen, [["the panel's width", (f) => f.panel[1], way], ["the pill's middle", (f) => f.pill && f.pill[0] + f.pill[2] / 2, 'one way'], ["the pill's top", (f) => f.pill?.[1], 'still'], ["the pill's width", (f) => f.pill?.[2], 'still'], BOX, RAIL, LINE, ['the newest message', (f) => f.rows[NEWEST(first)]?.foot, 'still']]);
      await shot(`10-panel-${what}`);
    }

    // 6. The message box, a line at a time, and emptied.
    for (const [i, words] of ['one', 'two', 'three', 'four', 'five'].entries()) { if (i) await newLine(); await type(words); await wait(450); }
    seen = await frames();
    precondition('the box grew', seen[0].box?.[0] - seen.at(-1).box?.[0] > 40, { from: seen[0].box, to: seen.at(-1).box });
    const grows = (way) => [PILL, SIDE, RAIL, LINE, ["the box's foot", (f) => f.box?.[1], 'still'], ["the box's top", (f) => f.box?.[0], way, { near: 2 }], ['the newest message, over the box', foot(NEWEST(first)), 'still']];
    part('the message box grows, line by line: its top goes up one way, its foot stands, the conversation keeps to it', seen, grows('up'));
    await shot('11-box');
    await ev(() => { const p = document.querySelector('.convo .prompt'); p.focus(); getSelection().selectAllChildren(p); }); await key('Backspace'); await wait(700);
    seen = await frames();
    precondition('the box shrank', seen.at(-1).box?.[0] - seen[0].box?.[0] > 40, { from: seen[0].box, to: seen.at(-1).box });
    part('the message box is emptied: its top goes down one way, its foot stands, the conversation keeps to it', seen, grows('down'));
  } finally {
    stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(true)); stub.holdUpload = false; stub.heldUploads.splice(0).forEach((take) => take());
    stub.holdHeaders = 0; stub.holdMs = hold; stub.readDelay = delay; stub.pictures.delete(`${first.session}/${id}`);
    for (const [session, was] of kept) was ? stub.rowsBy.set(session, was) : stub.rowsBy.delete(session);
    turned ? stub.turns.set(first.session, turned) : stub.turns.delete(first.session);
    flip(first.session, 'idle');
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
  }
}
