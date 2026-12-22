// A message's actions (app/src/components/MessageActions.tsx), as the real app shows them on 1.11.1: point at
// a message, or reach it with Alt+Up and Tab, and its buttons fade in beside the bubble, centred on its height.
// The bot's: react, reply and more to the right. Your own: reply and more to the left. Cards and pictures too;
// a picture has its own two on a pill inside it. More opens Copy and Copy request ID; Reply quotes the message
// in Prompt; React says it is not in BarkBot yet. Everything is driven by real pointer and key events, and no
// bubble moves by a pixel. Control: with no pointer on a message and no focus in one, no button is visible.
// Run inside the stand-in's open conversation (behaviour.mjs, after quoteSelection), at 1042 x 760, then 390.
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const ALT = 1, SHIFT = 8;
const VK = { Tab: 9, ArrowUp: 38, ArrowDown: 40, End: 35 };
export const REPLY = ['It says **hi** from the check:', '', '- one', '- two'].join('\n');
const OWN = 'Before you answer, ask me one multiple-choice question: which tree do I prefer, maple, cedar or birch? Wait for my choice.';
const QUESTION = 'Which tree do you prefer?';
const NAMES = ['red.png', 'green.png', 'blue.png', 'yellow.png', 'purple.png'];
const RGB = [[220, 30, 30], [31, 163, 60], [24, 36, 124], [190, 190, 50], [130, 50, 130]];

/** An 8 x 8 PNG of one colour. */
function png([r, g, b]) {
  const crc = (buf) => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); const n = Buffer.alloc(4), s = Buffer.alloc(4); n.writeUInt32BE(data.length); s.writeUInt32BE(crc(t)); return Buffer.concat([n, t, s]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(8, 0); head.writeUInt32BE(8, 4); head.set([8, 2, 0, 0, 0], 8);
  const line = Buffer.from([0, ...Array.from({ length: 8 }, () => [r, g, b]).flat()]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(8).fill(line)))), chunk('IEND', Buffer.alloc(0))]);
}

/** The conversation the rule reads: words from both, five pictures, an answered question. */
export function conversation(stub, session, reply = REPLY) {
  const at = '2026-12-20T08:21:00Z';
  const ids = NAMES.map((n) => createHash('sha256').update(`message actions ${n}`).digest('hex'));
  ids.forEach((id, i) => stub.pictures.set(`${session}/${id}`, { data: png(RGB[i]).toString('base64'), media_type: 'image/png' }));
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'What does this file say?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opening it now.' },
    { seq: 3, role: 'assistant', source_markdown: reply },
    { seq: 4, role: 'user', source_markdown: 'Name the colour of each square in one line.', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: 80, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) },
    { seq: 5, role: 'assistant', source_markdown: 'Red, green, blue, yellow, purple.' },
    { seq: 6, role: 'user', source_markdown: OWN },
    { seq: 7, role: 'question', source_markdown: '', metadata: { request_id: 'ask-tree', tool_name: 'AskUserQuestion', approval_status: 'allowed', input: { questions: [{ question: QUESTION, header: '', multiSelect: false, options: [{ label: 'Maple' }, { label: 'Cedar' }, { label: 'Birch' }] }] }, answers: { [QUESTION]: 'Cedar' } } },
    { seq: 8, role: 'assistant', source_markdown: 'Cedar it is, a classic for good reason!' },
  ].map((r) => ({ inserted_at: at, ...r }));
}
export const shown = (ev) => ev(() => document.querySelectorAll('.bubble').length === 7 && !!document.querySelector('.turn-card .qcard') && [...document.querySelectorAll('.tile-open img')].filter((i) => i.complete && i.naturalWidth).length === 3 && !!document.querySelector('.prompt'));

/** The boxes the pointer goes to, by name. Read from the bubbles, cards and tiles alone, so main has them too. */
export const boxes = (ev) => ev(() => {
  const box = (e) => { const r = e?.getBoundingClientRect(); return r ? { l: r.left, r: r.right, t: r.top, b: r.bottom, x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; };
  const b = [...document.querySelectorAll('.bubble')];
  const tiles = [...document.querySelectorAll('.tile')];
  return { bot: box(b[2]), own: box(b[5]), last: box(b[6]), card: box(document.querySelector('.turn-card .qcard')), pic1: box(tiles[0]), pic3: box(tiles[2]), prompt: box(document.querySelector('.prompt')) };
});

export async function messageActions({ check, precondition, ev, open, base, until, wait, key, stub, page, windowFocus, session }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
  // Nothing is measured on the move: no fade, slide or entry still running (one that never ends, as the asleep face's, is no wait).
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity));
  });
  const move = async (x, y, ms = 350) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(ms); await settled(); };
  const press = async (x, y) => {
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await wait(150);
  };
  const chord = async (k, modifiers = 0) => {
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: VK[k], modifiers });
    await wait(250);
  };
  const away = async () => { const { prompt } = await boxes(ev); await move(prompt.x, prompt.y); };
  // Every message action that can be seen now: what it is called, its size, its centre and its ground.
  const seen = () => ev(() => [...document.querySelectorAll('.msg-action')].flatMap((b) => {
    let o = 1;
    for (let e = b; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    if (o < 0.01) return [];
    const r = b.getBoundingClientRect(), s = getComputedStyle(b);
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return [{ name: b.getAttribute('aria-label'), title: b.title, words: b.textContent, o: Math.round(o * 100) / 100, w: r.width, h: r.height, x: r.x + r.width / 2, y: r.y + r.height / 2, bg: s.backgroundColor, radius: parseFloat(s.borderRadius), tile: !!b.closest('.tile'), hit: hit === b }];
  }));
  const focused = () => ev(() => { const a = document.activeElement; return { name: a?.getAttribute('aria-label') ?? null, key: a?.getAttribute('data-key') ?? null, prompt: !!a?.matches('.prompt') }; });
  const menu = () => ev(() => {
    const m = document.querySelector('[role=menu]');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return { items: [...m.querySelectorAll('[role=menuitem]')].map((i) => { const q = i.getBoundingClientRect(); return { text: i.textContent.trim(), x: q.x + q.width / 2, y: q.y + q.height / 2 }; }), l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width };
  });
  const prompt = () => ev(() => { const p = document.querySelector('.prompt'); return { text: p.innerText.trim(), focused: document.activeElement === p }; });
  const clear = () => ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); document.activeElement?.blur?.(); window.getSelection().removeAllRanges(); });
  const near = (a, b) => Math.abs(a - b) <= 0.51;
  // The seen buttons beside `box`: names in order from the bubble outwards, 24 square, at `at` from its edge, centred on its height.
  const beside = (list, box, side, names, at = side === 'r' ? [18, 44, 70] : [18, 44]) => {
    const row = list.filter((a) => !a.tile).sort((a, b) => (side === 'r' ? a.x - b.x : b.x - a.x));
    return row.length === names.length && row.every((a, i) => names[i].test(a.name) && a.o === 1 && a.hit && a.w === 24 && a.h === 24 && !a.title && !a.words.trim()
      && near(side === 'r' ? a.x - box.r : box.l - a.x, at[i]) && near(a.y, (box.t + box.b) / 2));
  };
  const BOT = [/^Add reaction$/, /^Reply to /, /^More message actions$/], MINE = BOT.slice(1);

  // The fade is what is drawn with motion on; the hosted Macs ask for less (panel-curve.mjs), so it is asked for here.
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  conversation(stub, session);
  try {
    await motion('no-preference');
    await size(1042);
    await open(`${base}/`);
    await windowFocus(true);
    await until(() => shown(ev), 30000, 'the stored conversation').catch(() => {});
    precondition('the live page shows the stored messages, pictures, answered card and Prompt', await shown(ev), {});
    await clear();
    await settled();
    await away();
    const rest = await boxes(ev);
    const atRest = await seen();
    check('control: with no pointer on a message and no focus in one, no action is visible', atRest.length === 0, atRest);

    // Each message in turn, and that no box moved meanwhile.
    const moved = [];
    const still = async (what) => { const now = await boxes(ev); for (const k of ['bot', 'own', 'last', 'card', 'pic1', 'pic3']) if (JSON.stringify(now[k]) !== JSON.stringify(rest[k])) moved.push({ what, k, was: rest[k], now: now[k] }); };
    await move(rest.bot.x, rest.bot.y);
    const bot = await seen();
    await still('bot');
    check("pointing at the bot's message shows react, reply and more to its right, 24 square, centred 18, 44 and 70 from it and on its height, no words or hints",
      beside(bot, rest.bot, 'r', BOT), { bot, box: rest.bot });
    await move(rest.own.x, rest.own.y);
    const own = await seen();
    await still('own');
    check('pointing at your own shows reply and more to its left, 18 and 44 from it; the bot message has let go of its own', beside(own, rest.own, 'l', MINE), { own, box: rest.own });
    await move(rest.card.x, rest.card.y);
    const card = await seen();
    await still('card');
    check('pointing at an answered card shows react, reply and more to its right', beside(card, rest.card, 'r', BOT), { card, box: rest.card });

    // Going from the bubble to a button keeps the row; the button under the pointer gets its ground.
    await move(rest.bot.x, rest.bot.y);
    await move(rest.bot.r + 44, rest.bot.y);
    const over = (await seen()).sort((a, b) => a.x - b.x);
    await still('button');
    check('the pointer goes on to reply: it alone gets a rounded ground, the three stay', over.length === 3 && over[1].bg !== over[0].bg && over[0].bg === over[2].bg && over[1].radius >= 6, over);
    const fade = await ev(() => { const g = document.querySelector('.msg-actions'); const s = g && getComputedStyle(g); return s && { of: s.transitionProperty, for: s.transitionDuration }; });
    await away();
    const gone = await seen();
    check('they fade in about 0.15 s, and leave with the pointer', fade?.of === 'opacity' && parseFloat(fade.for) >= 0.1 && parseFloat(fade.for) <= 0.2 && gone.length === 0, { fade, gone });

    // More, on the bot's message.
    await ev(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); }, write: async (i) => { window.__copied.push((await i[0].getType('image/png')).type); } } }); });
    const more = { x: rest.bot.r + 70, y: rest.bot.y };
    const openMenu = async () => { await move(rest.bot.x, rest.bot.y); await move(more.x, more.y); await press(more.x, more.y); return menu(); };
    const m = await openMenu();
    await still('menu');
    const words = (x) => JSON.stringify(x?.items.map((i) => i.text));
    check('more opens a 200 wide menu just under it: Copy, Copy request ID', words(m) === '["Copy","Copy request ID"]' && m.w === 200 && near(m.t, more.y + 12 + 4) && near(m.l, more.x - 12), m);
    if (m) await move(m.items[1].x, m.items[1].y);
    const during = await seen();
    check('… and the message keeps its actions while the pointer is in the menu', during.length === 3, during);
    await key('Escape');
    await wait(250);
    const esc = { menu: await menu(), at: await focused(), panel: await ev(() => !!document.querySelector('aside.details button[aria-label^="Close"]')) };
    check('Escape closes the menu alone and gives the focus back to more', !esc.menu && esc.at.name === 'More message actions' && esc.panel, esc);
    const pick = async (n) => { const o = await openMenu(); if (!o) return; await move(o.items[n].x, o.items[n].y); await press(o.items[n].x, o.items[n].y); await wait(250); };
    await pick(0);
    const said = await ev(() => document.querySelector('[role=tooltip]')?.textContent ?? null);
    await pick(1);
    const copied = await ev(() => window.__copied);
    check("Copy puts the message's exact markdown on the clipboard and says Copied; Copy request ID puts the message's own id", JSON.stringify(copied) === JSON.stringify([REPLY, 'seq-3']) && said === 'Copied', { copied, said });
    await openMenu();
    await press(more.x, more.y);
    const twice = await menu();
    await openMenu();
    await press(rest.last.x, rest.last.y);
    const outside = await menu();
    check('a second press on more, or a press elsewhere, closes the menu', !twice && !outside, { twice, outside });

    // React says it is not here yet and sends nothing.
    const sent0 = stub.sent.length + stub.other.length;
    await move(rest.bot.x, rest.bot.y);
    await move(rest.bot.r + 18, rest.bot.y);
    await press(rest.bot.r + 18, rest.bot.y);
    await wait(200);
    const react = await ev(() => ({ tip: document.querySelector('[role=tooltip]')?.textContent ?? null, status: [...document.querySelectorAll('[role=status]')].map((s) => s.textContent) }));
    const NOT = 'Add reaction is not in BarkBot yet';
    check('react says it is not in BarkBot yet, on screen and to a screen reader, and sends nothing', react.tip === NOT && react.status.includes(NOT) && stub.sent.length + stub.other.length === sent0, react);

    // Reply, on both sides and on a picture.
    const reply = async (over, x, y) => { await clear(); await move(over.x, over.y); await move(x, y); await press(x, y); await wait(200); return prompt(); };
    const a = await reply(rest.bot, rest.bot.r + 44, rest.bot.y);
    const b = await reply(rest.own, rest.own.l - 18, rest.own.y);
    const c = await reply(rest.card, rest.card.r + 44, rest.card.y);
    const quote = REPLY.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
    check('reply puts the whole message in Prompt as a quote, the focus there: the bot\'s, your own and a card\'s question and answer',
      a.text === quote && a.focused && b.text === `> ${OWN}` && b.focused && c.text === `> ${QUESTION}\n> Cedar`, { a, b, c });
    await clear();

    // A picture: a little brighter, its own two on a pill at 6, 13 inside it, the message's own beside the row.
    const bright = () => ev(() => [...document.querySelectorAll('.tile-open')].map((t) => getComputedStyle(t).filter));
    const dim = await bright();
    await move(rest.pic1.x, rest.pic1.y);
    const pic = { all: await seen(), lit: await bright(), pill: await ev(() => { const t = document.querySelector('.tile'), p = t.querySelector('.msg-actions'); if (!p) return null; const a = t.getBoundingClientRect(), q = p.getBoundingClientRect(); return [q.x - a.x, q.y - a.y, q.width, q.height]; }) };
    await still('picture');
    check("pointing at a picture brightens it and shows its own two on a 56 x 30 pill at 6, 13 inside it, and the message's own two to the left of the row",
      dim[0] === 'none' && /^brightness/.test(pic.lit[0]) && pic.lit[1] === 'none' && JSON.stringify(pic.pill) === '[6,13,56,30]' && pic.all.filter((x) => x.tile && x.o === 1 && x.hit).length === 2 && beside(pic.all, { ...rest.pic1 }, 'l', MINE), pic);
    const inPill = pic.all.filter((x) => x.tile).sort((p, q) => q.x - p.x);
    const picReply = inPill.length === 2 ? await reply(rest.pic1, inPill[0].x, inPill[0].y) : null;
    await clear();
    if (inPill.length === 2) { await move(rest.pic1.x, rest.pic1.y); await move(inPill[1].x, inPill[1].y); await press(inPill[1].x, inPill[1].y); await wait(100); await key('Enter'); await until(() => ev(() => window.__copied.length === 3), 3000, 'the picture copied').catch(() => {}); }
    const picCopy = await ev(() => window.__copied.at(-1));
    const viewer = await ev(() => !!document.querySelector('.viewer'));
    check("a picture's reply quotes its name and its Copy copies the picture; neither opens the viewer", picReply?.text === '> red.png' && picCopy === 'image/png' && !viewer, { picReply, picCopy, viewer });
    check('through all of it, no bubble, card or picture moved by a pixel', moved.length === 0, moved);

    // The keyboard: Alt+Up to your own message, Tab to reply, Tab to more, Enter, Escape.
    await clear();
    await away();
    await ev(() => document.querySelector('.transcript').focus({ preventScroll: true }));
    await chord('End', ALT);
    await chord('ArrowUp', ALT);
    await chord('ArrowUp', ALT);
    const rowAt = { at: await focused(), all: await seen(), ring: await ev(() => { const s = getComputedStyle(document.querySelectorAll('.bubble')[5]); return { style: s.outlineStyle, width: s.outlineWidth }; }) };
    check('Alt+Up to your own message rings its bubble and shows its actions', rowAt.at.key === 'seq-6' && rowAt.all.length === 2 && rowAt.ring.style === 'solid' && parseFloat(rowAt.ring.width) === 2, rowAt);
    await chord('Tab');
    const t1 = { at: await focused(), n: (await seen()).length };
    await chord('Tab');
    const t2 = { at: await focused(), n: (await seen()).length };
    await key('Enter');
    await wait(150);
    const byKey = await menu();
    await key('Escape');
    await wait(200);
    const back = await focused();
    check('Tab goes to its reply, then more; Enter opens the menu and Escape gives the focus back; the actions stay shown',
      /^Reply to /.test(t1.at.name ?? '') && t1.n === 2 && t2.at.name === 'More message actions' && t2.n === 2 && words(byKey) === '["Copy","Copy request ID"]' && back.name === 'More message actions', { t1, t2, byKey, back });
    await chord('Tab', SHIFT);
    await key('Enter');
    await wait(200);
    const typed = await prompt();
    check('Enter on reply quotes it in Prompt', typed.text === `> ${OWN}` && typed.focused, typed);
    await clear();

    // 390 wide: a bubble leaves room for its actions, so they sit beside it inside the window.
    await size(390);
    await wait(500);
    await settled();
    const phone = [];
    for (const [k, side, names] of [['bot', 'r', BOT], ['own', 'l', MINE], ['card', 'r', BOT], ['last', 'r', BOT]]) {
      await ev((n) => { const b = [...document.querySelectorAll('.bubble')]; (n === 'card' ? document.querySelector('.turn-card .qcard') : b[{ bot: 2, own: 5, last: 6 }[n]]).scrollIntoView({ block: 'center' }); }, k);
      await wait(150);
      const at = (await boxes(ev))[k];
      await move(at.x, at.y);
      const list = await seen();
      phone.push({ k, ok: beside(list, at, side, names) && list.every((q) => q.x - 12 >= 0 && q.x + 12 <= 390), at, list });
    }
    check('at 390 px every message, a wide one too, has its actions beside it and inside the window', phone.every((p) => p.ok), phone.filter((p) => !p.ok));

    // Touch: a tap on the message shows them.
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await away();
    await clear();
    await ev(() => document.querySelectorAll('.bubble')[5].scrollIntoView({ block: 'center' }));
    await wait(200);
    await settled();
    const touch0 = await seen();
    const to = (await boxes(ev)).own;
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: to.x, y: to.y }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(400);
    await settled();
    const touch1 = await seen();
    check('on touch, a tap on the message shows its actions', touch0.length === 0 && touch1.length === 2, { touch0, touch1 });
  } finally {
    await motion('').catch(() => {});
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.send('Emulation.clearDeviceMetricsOverride');
    // Nothing left for the next rule: no words, focus or selection, and the pointer on nothing.
    await clear().catch(() => {});
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    stub.rows = [];
  }
}
