// A message's actions (app/src/components/MessageActions.tsx), as the real app shows them on 1.11.1: point at
// a message, or reach it with Alt+Up and Tab, and its buttons fade in beside the bubble, centred on its height.
// The bot's: reply and more to the right. Your own: the same two to the left. Cards, files and pictures too;
// a picture has its own two on a pill inside it. More opens Copy and Copy request ID, a picture's Download and Copy; Reply quotes the message
// in Prompt; no button stands there that does nothing. Everything is driven by real pointer and key events, and no
// bubble moves by a pixel. Control: with no pointer on a message and no focus in one, no button is visible.
// Run inside the stand-in's open conversation (behaviour.mjs, after quoteSelection), at 1042 x 760, then 390.
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { waitForStored } from './share-status.mjs';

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

export async function messageActions({ check, precondition, ev, open, base, until, key, stub, page, windowFocus, session }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
  // Nothing is measured on the move: no fade, slide or entry still running (one that never ends, as the asleep face's, is no wait).
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity));
  });
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await settled(); };
  // Until it is so, 3 s at most; the check after it says what was there instead.
  const till = (fn) => until(fn, 3000, 'it').catch(() => {});
  const press = async (x, y) => {
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await settled();
  };
  const chord = async (k, modifiers = 0) => {
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: VK[k], modifiers });
    await settled();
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
  const beside = (list, box, side, names, at = [18, 44]) => {
    const row = list.filter((a) => !a.tile).sort((a, b) => (side === 'r' ? a.x - b.x : b.x - a.x));
    return row.length === names.length && row.every((a, i) => names[i].test(a.name) && a.o === 1 && a.hit && a.w === 24 && a.h === 24 && !a.title && !a.words.trim()
      && near(side === 'r' ? a.x - box.r : box.l - a.x, at[i]) && near(a.y, (box.t + box.b) / 2));
  };
  const TWO = [/^Reply to /, /^More message actions$/];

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
    // Every line that says something is missing, whenever it comes: none may, beside a message.
    await ev(() => { window.__notYet = []; new MutationObserver(() => { for (const e of document.querySelectorAll('[role=tooltip], [role=status]')) if (/not in BarkBot yet/.test(e.textContent)) window.__notYet.push(e.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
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
    check("pointing at the bot's message shows exactly two, reply and more, to its right, 24 square, centred 18 and 44 from it and on its height, no words or hints",
      beside(bot, rest.bot, 'r', TWO), { bot, box: rest.bot });
    await move(rest.own.x, rest.own.y);
    const own = await seen();
    await still('own');
    check('pointing at your own shows reply and more to its left, 18 and 44 from it; the bot message has let go of its own', beside(own, rest.own, 'l', TWO), { own, box: rest.own });
    await move(rest.card.x, rest.card.y);
    const card = await seen();
    await still('card');
    check('pointing at an answered card shows reply and more to its right', beside(card, rest.card, 'r', TWO), { card, box: rest.card });

    // Going from the bubble to a button keeps the row; the button under the pointer gets its ground.
    await move(rest.bot.x, rest.bot.y);
    await move(rest.bot.r + 18, rest.bot.y);
    const over = (await seen()).sort((a, b) => a.x - b.x);
    await still('button');
    check('the pointer goes on to reply: it alone gets a rounded ground, both stay', over.length === 2 && over[0].bg !== over[1].bg && over[1].bg === 'rgba(0, 0, 0, 0)' && over[0].radius >= 6, over);
    const fade = await ev(() => { const g = document.querySelector('.msg-actions'); const s = g && getComputedStyle(g); return s && { of: s.transitionProperty, for: s.transitionDuration }; });
    await away();
    const gone = await seen();
    check('they fade in about 0.15 s, and leave with the pointer', fade?.of === 'opacity' && parseFloat(fade.for) >= 0.1 && parseFloat(fade.for) <= 0.2 && gone.length === 0, { fade, gone });

    // More, on the bot's message.
    await ev(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); }, write: async (i) => { window.__copied.push((await i[0].getType('image/png')).type); } } }); });
    const more = { x: rest.bot.r + 44, y: rest.bot.y };
    const openMenu = async () => { await move(rest.bot.x, rest.bot.y); await move(more.x, more.y); await press(more.x, more.y); return menu(); };
    const m = await openMenu();
    await still('menu');
    const words = (x) => JSON.stringify(x?.items.map((i) => i.text));
    check('more opens a 200 wide menu just under it: Copy, Copy request ID', words(m) === '["Copy","Copy request ID"]' && m.w === 200 && near(m.t, more.y + 12 + 4) && near(m.l, more.x - 12), m);
    if (m) await move(m.items[1].x, m.items[1].y);
    const during = await seen();
    check('… and the message keeps its actions while the pointer is in the menu', during.length === 2, during);
    await key('Escape');
    await till(async () => !(await menu()) && (await focused()).name === 'More message actions');
    const esc = { menu: await menu(), at: await focused(), panel: await ev(() => !!document.querySelector('aside.details button[aria-label^="Close"]')) };
    check('Escape closes the menu alone and gives the focus back to more', !esc.menu && esc.at.name === 'More message actions' && esc.panel, esc);
    const pick = async (n) => { const o = await openMenu(); if (!o) return; const n0 = await ev(() => window.__copied.length); await move(o.items[n].x, o.items[n].y); await press(o.items[n].x, o.items[n].y); await till(() => ev((c) => window.__copied.length > c && !!document.querySelector('[role=tooltip]'), n0)); };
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

    // Reply, on both sides and on a picture.
    const reply = async (over, x, y) => { await clear(); await move(over.x, over.y); await move(x, y); await press(x, y); await until(async () => { const p = await prompt(); return p.text && p.focused; }, 10000, 'the quote in Prompt'); return prompt(); };
    const a = await reply(rest.bot, rest.bot.r + 18, rest.bot.y);
    const b = await reply(rest.own, rest.own.l - 18, rest.own.y);
    const c = await reply(rest.card, rest.card.r + 18, rest.card.y);
    const quote = REPLY.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
    check('reply puts the whole message in Prompt as a quote, the focus there: the bot\'s, your own and a card\'s question and answer',
      a.text === quote && a.focused && b.text === `> ${OWN}` && b.focused && c.text === `> ${QUESTION}\n> B. Cedar`, { a, b, c });
    await clear();

    // A picture: a little brighter, its own two on a pill at 6, 13 inside it, the message's own beside the row.
    const bright = () => ev(() => [...document.querySelectorAll('.tile-open')].map((t) => getComputedStyle(t).filter));
    const dim = await bright();
    await move(rest.pic1.x, rest.pic1.y);
    const pic = { all: await seen(), lit: await bright(), pill: await ev(() => { const t = document.querySelector('.tile'), p = t.querySelector('.msg-actions'); if (!p) return null; const a = t.getBoundingClientRect(), q = p.getBoundingClientRect(); return [q.x - a.x, q.y - a.y, q.width, q.height]; }) };
    await still('picture');
    check("pointing at a picture brightens it and shows its own two on a 56 x 30 pill at 6, 13 inside it, and the message's own two to the left of the row",
      dim[0] === 'none' && /^brightness/.test(pic.lit[0]) && pic.lit[1] === 'none' && JSON.stringify(pic.pill) === '[6,13,56,30]' && pic.all.filter((x) => x.tile && x.o === 1 && x.hit).length === 2 && beside(pic.all, rest.pic1, 'l', TWO), pic);
    const inPill = pic.all.filter((x) => x.tile).sort((p, q) => q.x - p.x);
    const picReply = inPill.length === 2 ? await reply(rest.pic1, inPill[0].x, inPill[0].y) : null;
    await clear();
    if (inPill.length === 2) { await move(rest.pic1.x, rest.pic1.y); await move(inPill[1].x, inPill[1].y); await press(inPill[1].x, inPill[1].y); await till(menu); }
    const picMenu = inPill.length === 2 ? await menu() : null;
    // Download is first, so Enter saves it; opened again, Down and Enter copy it.
    await ev(() => { window.__saved = []; window.__anchorClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__saved.push([this.getAttribute('href'), this.download]); }; });
    if (picMenu) { await key('Enter'); await till(() => ev(() => window.__saved.length === 1)); await press(inPill[1].x, inPill[1].y); await till(menu); await key('ArrowDown'); await key('Enter'); await till(() => ev(() => window.__copied.length === 3)); }
    const picSaved = await ev(() => { HTMLAnchorElement.prototype.click = window.__anchorClick; const s = document.querySelector('.tile img').getAttribute('src'); return window.__saved.map(([href, name]) => [href === s, name]); });
    const picCopy = await ev(() => window.__copied.at(-1));
    const viewer = await ev(() => !!document.querySelector('.viewer'));
    check("a picture's own menu is Download, then Copy, just under its button and as wide as a message's; Download saves that picture under its name (Copy and the message's Copy request ID before)",
      words(picMenu) === '["Download","Copy"]' && picMenu.w === 200 && near(picMenu.t, inPill[1].y + 12 + 4) && JSON.stringify(picSaved) === '[[true,"red.png"]]', { picMenu, picSaved });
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
    await till(menu);
    const byKey = await menu();
    await key('Escape');
    await till(async () => (await focused()).name === 'More message actions');
    const back = await focused();
    check('Tab goes to its reply, then more; Enter opens the menu and Escape gives the focus back; the actions stay shown',
      /^Reply to /.test(t1.at.name ?? '') && t1.n === 2 && t2.at.name === 'More message actions' && t2.n === 2 && words(byKey) === '["Copy","Copy request ID"]' && back.name === 'More message actions', { t1, t2, byKey, back });
    await chord('Tab', SHIFT);
    await key('Enter');
    await till(async () => { const p = await prompt(); return p.text && p.focused; });
    const typed = await prompt();
    check('Enter on reply quotes it in Prompt', typed.text === `> ${OWN}` && typed.focused, typed);
    await clear();

    // 390 wide: a bubble leaves room for its actions, so they sit beside it inside the window.
    await size(390);
    await till(() => ev(() => innerWidth === 390));
    await settled();
    const phone = [];
    for (const [k, side, names] of [['bot', 'r', TWO], ['own', 'l', TWO], ['card', 'r', TWO], ['last', 'r', TWO]]) {
      await ev((n) => { const b = [...document.querySelectorAll('.bubble')]; (n === 'card' ? document.querySelector('.turn-card .qcard') : b[{ bot: 2, own: 5, last: 6 }[n]]).scrollIntoView({ block: 'center' }); }, k);
      await settled();
      const at = (await boxes(ev))[k];
      await move(at.x, at.y);
      const list = await seen();
      phone.push({ k, ok: beside(list, at, side, names) && list.every((q) => q.x - 12 >= 0 && q.x + 12 <= 390), at, list });
    }
    check('at 390 px every message, a wide one too, has its actions beside it and inside the window', phone.every((p) => p.ok), phone.filter((p) => !p.ok));

    // Touch: a tap on the message shows them, a tap on more opens the menu and one on Copy copies.
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await away();
    await clear();
    await ev(() => document.querySelectorAll('.bubble')[5].scrollIntoView({ block: 'center' }));
    await settled();
    const touch0 = await seen();
    const to = (await boxes(ev)).own;
    const tap = async (x, y) => {
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await tap(to.x, to.y);
    await till(async () => (await seen()).length === 2);
    await settled();
    const touch1 = await seen();
    check('on touch, a tap on the message shows its actions', touch0.length === 0 && touch1.length === 2, { touch0, touch1 });
    const dots = touch1.find((q) => TWO[1].test(q.name));
    if (dots) await tap(dots.x, dots.y);
    await till(menu);
    const tapped = await menu();
    const had = await ev(() => window.__copied.length);
    if (tapped) await tap(tapped.items[0].x, tapped.items[0].y);
    await till(() => ev((n) => window.__copied.length > n, had));
    await till(async () => !(await menu()));
    const byTap = { copied: (await ev(() => window.__copied)).slice(had), menu: await menu() };
    check('… a tap on more opens its menu, and a tap on Copy there copies the message', words(tapped) === '["Copy","Copy request ID"]' && JSON.stringify(byTap.copied) === JSON.stringify([OWN]) && !byTap.menu, { tapped, byTap });
    const notYet = await ev(() => window.__notYet);
    check('nothing beside a message has said it is not in BarkBot yet', Array.isArray(notYet) && notYet.length === 0, notYet);

    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await size(1042);
    await answerCopies({ check, ev, open, base, until, key, stub, clear, prompt, session });

    // A file, and a reply so tall that its middle is out of sight at both ends; its actions are not. They stick (transcript.css):
    // Chrome counts the offset from inside the transcript's own padding, so -8 there is 68 from its top.
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'What does this file say?', attachments: [{ id: 'f'.repeat(64), media_type: 'text/plain', byte_size: 25, name: 'note.txt' }] },
      { seq: 2, role: 'assistant', source_markdown: Array.from({ length: 50 }, (_, i) => `Line ${i + 1} of a reply taller than the window.`).join('\n\n') },
    ].map((r) => ({ inserted_at: '2026-12-20T08:21:00Z', ...r }));
    await open(`${base}/`);
    const there = () => ev(() => !!document.querySelector('.file-card') && document.querySelectorAll('.bubble').length === 2);
    await until(there, 30000, 'the file and the tall reply').catch(() => {});
    precondition('the live page shows a file message and a tall reply', await there(), {});
    const at = (n) => ev((v) => { const t = document.querySelector('.transcript'); t.scrollTop = v ? t.scrollHeight : 0; }, n).then(settled);
    const frame = () => ev(() => { const b = (q) => { const r = [...document.querySelectorAll(q)].at(-1).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }; return { file: b('.file-card'), tall: b('.bubble'), head: b('.convo-head').b, foot: b('.composer-wrap').t }; });
    await at(0);
    const { file } = await frame();
    await move((file.l + file.r) / 2, (file.t + file.b) / 2);
    const files = await seen();
    check('pointing at a file shows its reply and more to its left, centred on it', beside(files, file, 'l', TWO), { files, file });
    const f = await reply({ x: (file.l + file.r) / 2, y: (file.t + file.b) / 2 }, file.l - 18, (file.t + file.b) / 2);
    check('… and its reply quotes the message sent with it', f.text === '> What does this file say?' && f.focused, f);
    await clear();
    const ends = [];
    for (const end of [0, 1]) {
      await at(end);
      const f = await frame();
      await move((f.tall.l + f.tall.r) / 2, (Math.max(f.tall.t, f.head) + Math.min(f.tall.b, f.foot)) / 2);
      const list = (await seen()).sort((p, q) => p.x - q.x);
      // Were its middle in sight, they would stand there with nothing sticking, and this would hold nothing.
      const middle = (f.tall.t + f.tall.b) / 2;
      precondition(`the reply's middle is ${end ? 'above the window' : 'under the composer'}`, end ? middle < f.head : middle > f.foot, { middle, f });
      ends.push({ ok: list.length === 2 && list.every((q, i) => TWO[i].test(q.name) && q.o === 1 && q.hit && near(q.x - f.tall.r, [18, 44][i]) && q.y - 12 >= f.head && q.y + 12 <= f.foot), f, list });
    }
    check('beside a reply taller than the window they stay in sight, pointed at in its upper and in its lower half', ends.every((e) => e.ok), ends);

    // A complete turn on one open stream. Accept the send without the stand-in's automatic empty turn.
    const question = 'Name a tree.', answer = 'A maple.';
    const prior = new Set(stub.streams);
    stub.rows = [];
    await open(`${base}/`);
    await windowFocus(true);
    const current = () => stub.streams.find((s) => s.sid === session && !prior.has(s) && !s.destroyed);
    await until(current, 30000, 'the new conversation stream').catch(() => {});
    const stream = current();
    precondition('the conversation is open with no replayed messages', !!stream && await ev(() => !!document.querySelector('.prompt') && !document.querySelector('.bubble')), {});
    const sent = stub.sent.length, previous = stub.afterTake;
    try {
      stub.afterTake = { status: 202, body: { accepted: true } };
      await ev(() => document.querySelector('.prompt').focus());
      await page.send('Input.insertText', { text: question });
      await key('Enter');
      await until(() => ev(() => !!document.querySelector('.turn-user .msg-action[data-act=more]')), 10000, 'the accepted send').catch(() => {});
    } finally {
      stub.afterTake = previous;
    }
    precondition('the stand-in accepted the question once on this stream', stub.sent.length === sent + 1 && stub.sent[sent].content === question
      && stub.to.at(-1) === session && current() === stream, { sent: stub.sent.slice(sent) });
    for (const event of [{ kind: 'turn_started' }, { kind: 'text_delta', native: { delta: answer } }, { kind: 'turn_completed' }]) {
      stream.write(`event: runtime\ndata: ${JSON.stringify(event)}\n\n`);
    }
    const liveRows = () => ev(() => [...document.querySelectorAll('.transcript .bubble')].map((bubble) => {
      const row = bubble.closest('.turn');
      return { role: bubble.dataset.role, id: row.dataset.key, text: bubble.querySelector('.bubble-text').textContent,
        more: !!row.querySelector('.msg-action[data-act=more]') };
    }));
    await till(async () => (await liveRows()).length === 2);
    const live = await liveRows();
    precondition('your send and the whole reply both have local keys and More before any stored row',
      current() === stream && live.length === 2 && live[0].role === 'user' && live[0].text === question && live[1].role === 'assistant' && live[1].text === answer
        && live.every((row) => row.more && /^local-/.test(row.id)), live);
    await ev(() => {
      window.__copied = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async (t) => { window.__copied.push(t); },
        write: async () => { window.__copied.push('write'); },
      } });
      document.execCommand = (cmd) => { if (cmd === 'copy') window.__copied.push(cmd); return false; };
    });
    // Wait for feedback and focus, never for a write. More can be opened before the stored number comes.
    const choose = async (row, action, whileOpen) => {
      const selector = `[data-key="${row.id}"] .msg-action[data-act=more]`;
      await ev((q) => { window.__copied = []; document.querySelector(q)?.focus(); }, selector);
      await key('Enter');
      await till(menu);
      const items = await menu();
      precondition('More offers Copy and Copy request ID', words(items) === '["Copy","Copy request ID"]', items);
      if (action === 'Copy request ID') await key('ArrowDown');
      if (whileOpen) await whileOpen();
      precondition(`${action} has the focus`, await ev((a) => document.activeElement?.textContent.trim() === a, action), items);
      await key('Enter');
      const read = () => ev((q) => ({
        note: document.querySelector('[role=tooltip]')?.textContent,
        status: document.querySelector('#barkbot-said')?.textContent,
        back: !document.querySelector('.msg-menu') && document.activeElement === document.querySelector(q),
        writes: window.__copied,
      }), selector);
      await till(async () => { const r = await read(); return r.note && r.note === r.status && r.back; });
      return read();
    };
    const opened = stub.opened.length;
    for (const row of live) {
      const r = await choose(row, 'Copy request ID');
      check(`the live ${row.role} has no ID yet: More gets focus, the note is announced and nothing is copied`,
        r.back && r.note === 'No ID available yet' && r.status === r.note && r.writes.length === 0, r);
    }
    check('looking for an ID does not reopen the stream', current() === stream && stub.opened.length === opened, { opened, now: stub.opened.length });
    const normal = await choose(live[0], 'Copy');
    check('control: Copy still copies the live message', normal.note === 'Copied' && normal.writes.length === 1 && normal.writes[0] === question, normal);
    await slowCopies({ check, ev, key, until }, live[0], live[1]);
    // A distinct third row shows that both matching rows have been processed before the key press.
    const replay = async () => {
      const stored = [...live.map((r, i) => ({ seq: 41 + i, role: r.role, source_markdown: r.text })),
        { seq: 43, role: 'user', source_markdown: 'Next question.' }];
      for (const row of stored) stream.write(`id: ${row.seq}\nevent: message\ndata: ${JSON.stringify(row)}\n\n`);
      await till(() => ev(() => !!document.querySelector('[data-key="seq-43"]')));
      const now = await liveRows();
      precondition('the two local rows kept their keys through replay with the menu still open', current() === stream
        && now.length === 3 && now[2].id === 'seq-43' && live.every((r, i) => now[i].id === r.id) && !!(await menu()), now);
    };
    for (const [i, row] of live.entries()) {
      const r = await choose(row, 'Copy request ID', i === 0 ? replay : undefined);
      check(`after replay the same ${row.role} row copies its stored ID, even when More opened earlier`,
        r.back && r.note === 'Copied' && r.status === r.note && r.writes.length === 1 && r.writes[0] === `seq-${41 + i}`, r);
    }

    // The bot confirms a live choice before any stored row gives the answered card a number.
    const runtime = (event) => stream.write(`event: runtime\ndata: ${JSON.stringify(event)}\n\n`);
    const askId = 'live-tree', choiceCount = stub.choices.length;
    runtime({ kind: 'turn_started' });
    runtime({ kind: 'approval_requested', approval_id: askId, native: { tool_name: 'AskUserQuestion',
      input: { questions: [{ question: QUESTION, multiSelect: false, options: ['Maple', 'Cedar'] }] } } });
    await until(() => ev(() => document.querySelectorAll('.turn-ask .ask-choice').length === 2), 10000, 'the live question');
    check('control: the open question offers choices and no message actions', await ev(() =>
      document.querySelectorAll('.turn-ask .ask-choice').length === 2 && !document.querySelector('.turn-ask .msg-action, .turn-card:not(.turn-ask)')), {});
    await ev(() => document.querySelector('.turn-ask .ask-choice')?.focus());
    await key('Enter');
    await till(() => stub.choices.length > choiceCount);
    const choice = stub.choices[choiceCount];
    precondition('the stand-in received the live choice once', stub.choices.length === choiceCount + 1
      && choice?.request_id === askId && choice.answers?.[QUESTION] === 'Maple', { choice });
    runtime({ kind: 'control_completed', native: { operation: 'answer_approval' } });
    const cardId = `answered-${askId}-0`;
    const confirmed = () => ev((id) => {
      const row = document.querySelector(`.turn-card[data-key="${id}"]`);
      return row?.querySelector('[aria-label="Your answer"] .ask-label')?.textContent === 'Maple' && !!row.querySelector('.msg-action[data-act=more]');
    }, cardId);
    await till(confirmed);
    precondition('the confirmed answer has More on the same stream without a stored card', current() === stream && await confirmed(), { cardId });
    const cardCopy = await choose({ id: cardId }, 'Copy request ID');
    check('a live answered card announces No ID available yet, returns focus to More and leaves the clipboard alone',
      cardCopy.note === 'No ID available yet' && cardCopy.status === cardCopy.note && cardCopy.back && cardCopy.writes.length === 0, cardCopy);
    runtime({ kind: 'turn_completed' });

    await ev(() => { navigator.clipboard.writeText = async () => { throw new Error('refused'); }; });
    const refused = await choose(live[1], 'Copy request ID');
    check('control: a stored ID whose copy is refused still says Could not copy',
      refused.back && refused.note === 'Could not copy' && refused.status === refused.note && refused.writes[0] === 'copy', refused);
  } finally {
    await motion('').catch(() => {});
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    // Nothing left for the next rule: no words, focus or selection, and the pointer on nothing.
    await clear().catch(() => {});
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    stub.rows = [];
  }
}

// Hold the first write through the next choice. Keep one log through both presses, including any fallback.
async function slowCopies({ check, ev, key, until }, row, other) {
  const more = (r) => `[data-key="${r.id}"] .msg-action[data-act=more]`;
  const open = async (r, action) => {
    await ev((q) => { document.querySelector(q).focus({ preventScroll: true }); }, more(r));
    await key('Enter');
    const ready = (name) => ev((q, word) => document.querySelector(q).getAttribute('aria-expanded') === 'true'
      && document.activeElement.matches('.msg-menu [role=menuitem]') && document.activeElement.textContent.trim() === word
      && !document.querySelector('[role=tooltip]'), more(r), name);
    await until(() => ready('Copy'), 10000, 'Copy in the live message menu with the old note gone');
    if (action === 'Copy request ID') {
      await key('ArrowDown');
      await until(() => ready(action), 10000, action);
    }
  };
  const run = async (next, action, refuseSecond = false) => {
    await open(row, 'Copy');
    await ev((refuse) => {
      const prior = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      const log = window.__copied;
      const writes = [];
      const clip = {
        ...navigator.clipboard,
        writeText(text) {
          writes.push(text);
          if (writes.length === 1) return new Promise(resolve => { clip.release = resolve; });
          if (refuse) return Promise.reject(new Error('refused'));
          return Promise.resolve();
        },
        read(q) {
          const region = document.querySelector('#barkbot-said');
          return { said: Number(region.dataset.said), status: region.textContent, note: document.querySelector('[role=tooltip]')?.textContent,
            back: !document.querySelector('.msg-menu') && document.activeElement === document.querySelector(q), writes: [...writes] };
        },
        restore() {
          cancelAnimationFrame(clip.frame);
          clip.release?.();
          Object.defineProperty(navigator, 'clipboard', prior);
          window.__copied = log;
        },
      };
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clip });
      window.__copied = writes;
    }, refuseSecond);
    try {
      const read = () => ev(q => navigator.clipboard.read(q), more(next ?? row));
      const start = await read();
      await key('Enter');
      await until(() => ev(q => !!navigator.clipboard.release && navigator.clipboard.read(q).back, more(row)), 10000, 'Copy held with focus back on More');
      if (next) await open(next, action);
      const held = await read();
      check('only the first text write is waiting, with no feedback yet', start.writes.length === 0 && held.writes.length === 1
        && held.writes[0] === row.text && !held.note && held.said === start.said, { start, held });
      // Watch in the page before the press, so a slow trip back to the runner cannot outlast the note.
      await ev((q, count, again, separate) => {
        const clip = navigator.clipboard;
        const frame = fn => { clip.frame = requestAnimationFrame(fn); };
        const watch = () => {
          const r = clip.read(q);
          if (!r.back || !r.note || !r.status || r.said <= count) return frame(watch);
          if (!clip.first) {
            clip.first = r;
            if (again) clip.release();
            // Cross the write's promise callbacks, then both frames of said.ts for the one
            // possible late announcement, even when its words are identical.
            return frame(() => frame(() => frame(watch)));
          }
          if (separate && (r.said === clip.first.said || r.note !== r.status)) return frame(watch);
          clip.result = { first: clip.first, last: r, count };
        };
        frame(watch);
        if (!again) clip.release();
      }, more(next ?? row), held.said, !!next, next === other);
      if (next) await key('Enter');
      await until(() => ev(() => !!navigator.clipboard.result), 10000, 'fresh feedback on More and the released write');
      return await ev(() => navigator.clipboard.result);
    } finally {
      await ev(() => { navigator.clipboard.restore(); });
    }
  };
  const says = (r, text, n, writes) => r.back && r.note === text && r.status === text && r.said === n
    && JSON.stringify(r.writes) === JSON.stringify(writes);
  const once = await run();
  check('control: Copy alone speaks once when the write finishes',
    says(once.last, 'Copied', once.count + 1, [row.text]), once);
  const id = await run(row, 'Copy request ID');
  check('a late Copy leaves No ID available yet on the button and in the live region',
    says(id.first, 'No ID available yet', id.count + 1, [row.text]) && says(id.last, 'No ID available yet', id.count + 1, [row.text]), id);
  const twice = await run(row, 'Copy');
  check('two copies on the same message both write, only the newer one says Copied',
    says(twice.first, 'Copied', twice.count + 1, [row.text, row.text]) && says(twice.last, 'Copied', twice.count + 1, [row.text, row.text]), twice);
  const failed = await run(row, 'Copy', true);
  check('a late success leaves the newer refusal in place after both clipboard methods fail',
    says(failed.first, 'Could not copy', failed.count + 1, [row.text, row.text, 'copy']) && says(failed.last, 'Could not copy', failed.count + 1, [row.text, row.text, 'copy']), failed);
  const apart = await run(other, 'Copy request ID');
  check('control: a choice on another message leaves the first Copy free to speak',
    says(apart.first, 'No ID available yet', apart.count + 1, [row.text]) && says(apart.last, 'Copied', apart.count + 2, [row.text]), apart);
}

// The same question three times. The lists still tell us which rows were chosen.
// The stored string alone fits both answers, so that card has no letter.
async function answerCopies({ check, ev, open, base, until, key, stub, clear, prompt, session }) {
  const question = 'Which colours?';
  const colours = { question, multiSelect: true, options: ['Red', 'Blue', 'Red, Blue'] };
  const extra = [{ ...colours, question: 'Skip?' }, { ...colours, question: 'Other?' }, { ...colours, question: 'Favourite?', multiSelect: false }];
  const expected = [[question, 'A. Red', 'B. Blue'], [question, 'C. Red, Blue'], [question, 'Red, Blue'], ['Other?', 'Gold & silver'], ['Favourite?', 'B. Blue']];
  const before = stub.rows;
  try {
    stub.rows = [['Blue', 'Red'], ['Red, Blue'], 'Red, Blue'].map((answer, i) => ({
      seq: i + 1, role: 'question', source_markdown: 'AskUserQuestion', inserted_at: '2026-12-20T08:21:00Z',
      metadata: { request_id: `colours-${i}`, tool_name: 'AskUserQuestion', approval_status: 'allowed',
        input: { questions: i === 2 ? [colours, ...extra] : [colours] },
        answers: { [question]: answer, ...(i === 2 && { 'Other?': 'Gold & silver', 'Favourite?': 'Blue' }) } },
    }));
    await open(`${base}/`);
    await waitForStored(ev, until);
    await until(() => ev(() => document.querySelectorAll('.turn-card .msg-action[data-act=more]').length === 5), 30000, 'five answered cards');
    const shown = await ev(() => [...document.querySelectorAll('.turn-card')].map(card => [
      card.querySelector('.qcard-q').textContent, ...[...card.querySelectorAll('.qcard-row')].map(row =>
        (row.querySelector('.ask-letter') ? row.querySelector('.ask-letter').textContent + '. ' : '') + row.querySelector('.ask-label').textContent),
    ]));
    check('control: the five cards keep their rows, including free words and no card for the skipped question', JSON.stringify(shown) === JSON.stringify(expected), shown);
    await ev(() => {
      const writes = [];
      const prior = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writes, restore: () => prior ? Object.defineProperty(navigator, 'clipboard', prior) : delete navigator.clipboard,
        writeText: async text => { writes.push(text); },
        write: async ([item]) => { writes.push([await (await item.getType('text/plain')).text(), await (await item.getType('text/html')).text()]); },
      } });
    });
    try {
      const writes = () => ev(() => navigator.clipboard.writes);
      const focus = (i, act) => ev((n, a) => {
        const button = document.querySelectorAll('.turn-card')[n].querySelector(`[data-act="${a}"]`);
        button.focus({ preventScroll: true });
        if (document.activeElement !== button) throw new Error(`Cannot focus ${a} on card ${n + 1}`);
      }, i, act);
      // Finish using the menus before quotes start changing the height of Prompt.
      for (const [i, lines] of expected.entries()) {
        await focus(i, 'more');
        await key('Enter');
        await until(() => ev(() => document.activeElement.matches('.msg-menu [role=menuitem]') && document.activeElement.textContent.trim() === 'Copy'), 10000, 'Copy in More');
        const start = (await writes()).length;
        await key('Enter');
        await until(async () => (await writes()).length > start && await ev(() => !document.querySelector('.msg-menu')), 10000, 'a new card copy');
        const copy = (await writes()).slice(start);
        check(`Copy keeps each answer line on card ${i + 1}`, copy.length === 1 && copy[0] === lines.join('\n'), copy);
      }
      for (const [i, lines] of expected.entries()) {
        await clear();
        await focus(i, 'reply');
        await key('Enter');
        await until(async () => { const p = await prompt(); return p.focused && p.text; }, 10000, 'the new card quote');
        const quote = await prompt();
        check(`Reply quotes every line on card ${i + 1}`, quote.text === lines.map(line => '> ' + line).join('\n'), quote);
      }
      await clear();
      const start = (await writes()).length;
      await ev(() => document.querySelector('header.convo-head button.share').click());
      await until(async () => (await writes()).length > start, 10000, 'Share to write the conversation');
      const shared = (await writes()).slice(start);
      const [text, html] = shared[0];
      const blocks = expected.flatMap(([q, ...rows]) => [q, rows.join('\n')]);
      check('Share keeps each answer under its question in plain text', shared.length === 1 && Array.isArray(shared[0])
        && JSON.stringify(text.split('\n\n').map(b => b.split('\n').slice(1).join('\n'))) === JSON.stringify(blocks), shared);
      check('Share keeps the same rows in HTML, with free words escaped', Array.isArray(shared[0])
        && JSON.stringify(html.match(/<p>(?!<strong>).*?<\/p>/g)) === JSON.stringify(blocks.map(b => `<p>${b.replaceAll('&', '&amp;').replaceAll('\n', '<br>')}</p>`)), html);
      await mixedCopy({ check, ev, until, key, stub, prompt, session, writes });
    } finally {
      await ev(() => { navigator.clipboard.restore(); });
      await clear();
    }
  } finally {
    stub.rows = before;
  }
}

// No words: the whole message's Copy and Reply name the attachments. Use the same clipboard as Share above.
async function mixedCopy({ check, ev, until, key, stub, prompt, session, writes }) {
  const picture = png(RGB[0]), file = '%PDF-1.4\nPlan\n%%EOF';
  const id = bytes => createHash('sha256').update(bytes).digest('hex');
  const prior = { sent: stub.sent, to: stub.to, uploads: stub.uploads, pictures: stub.pictures, keyed: stub.keyed, idem: stub.idem };
  try {
    Object.assign(stub, { sent: [], to: [], uploads: [], pictures: new Map(prior.pictures), keyed: [], idem: new Map(prior.idem) });
    await ev((bytes, pdf) => {
      const p = document.querySelector('.prompt');
      if (p.innerText.trim() || document.querySelector('.composer-attachments, .turn-attached, .msg-menu')) throw new Error('Expected an empty box and no earlier attachments or menu');
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([Uint8Array.from(bytes)], 'map.png', { type: 'image/png' }));
      dataTransfer.items.add(new File([pdf], 'plan.pdf', { type: 'application/pdf' }));
      p.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
    }, [...picture], file);
    await until(() => ev(() => document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])').length === 2 &&
      !!document.querySelector('.composer .round[aria-label="Send message"]')), 10000, 'both attachments ready');
    await ev(() => document.querySelector('.prompt').focus());
    if (stub.sent.length || stub.uploads.length || (await prompt()).text) throw new Error('Expected no send, upload or words before Enter');
    await key('Enter');
    await until(() => stub.sent.length && ev(() => {
      const row = document.querySelector('.turn-user.turn-attached');
      return row?.querySelector('.tile-open img')?.naturalWidth && row.querySelector('.file-card') &&
        !!row.querySelector('.msg-actions:not(.pic-actions) [data-act=more]') && !row.getAnimations({ subtree: true }).some(a => a.animationName === 'bubble-in');
    }), 15000, 'the accepted picture and file with whole-message actions at rest');
    const [sent] = stub.sent, refs = sent.attachments;
    check('one wordless send names the picture first, then the file, each with its own bytes', stub.sent.length === 1 && stub.to[0] === session &&
      sent.content === '' && refs?.length === 2 && refs[0].name === 'map.png' && refs[0].id === id(picture) && refs[1].name === 'plan.pdf' && refs[1].id === id(file), sent);
    const names = refs.map(r => r.name);
    const drawn = await ev(() => {
      const row = document.querySelector('.turn-user.turn-attached');
      const tile = row.querySelector('.tile-open').getBoundingClientRect(), file = row.querySelector('.file-card').getBoundingClientRect();
      return { label: row.getAttribute('aria-label'), gap: file.top - tile.bottom, heights: [tile.height, file.height],
        names: [...row.querySelectorAll('.tile-open, .file-card')].map(e => e.getAttribute('aria-description')?.split(', ')[0] ?? e.querySelector('.file-name').textContent) };
    });
    check('the picture stands 6 px above the file in sent order, and the row names the picture count first',
      drawn.heights.every(h => h > 0) && Math.abs(drawn.gap - 6) < 0.5 && drawn.label === 'You: 1 picture, plan.pdf' &&
      JSON.stringify(drawn.names) === JSON.stringify(names), drawn);
    const focus = act => ev(a => {
      const buttons = document.querySelectorAll(`.turn-user.turn-attached .msg-actions:not(.pic-actions) [data-act="${a}"]`);
      if (buttons.length !== 1) throw new Error('Expected one whole-message action for ' + a);
      buttons[0].focus({ preventScroll: true });
      if (document.activeElement !== buttons[0]) throw new Error('Cannot focus ' + a);
    }, act);
    await focus('more');
    await key('Enter');
    await until(() => ev(() => document.activeElement.matches('.msg-menu [role=menuitem]') && document.activeElement.textContent.trim() === 'Copy'), 10000, 'whole-message Copy');
    const before = (await writes()).length;
    await key('Enter');
    await until(async () => (await writes()).length > before && await ev(() => !document.querySelector('.msg-menu')), 10000, 'a new attachment copy');
    const copy = (await writes()).slice(before);
    check('whole-message Copy names both attachments in sent order', copy.length === 1 && copy[0] === names.join('\n'), copy);
    const start = (await writes()).length;
    await ev(() => document.querySelector('header.convo-head button.share').click());
    await until(async () => (await writes()).length > start, 10000, 'a new Share with the attachments');
    const shared = (await writes()).slice(start), bracketed = names.map(n => `[${n}]`);
    check('Share names the same pair in plain text and HTML', shared.length === 1 && Array.isArray(shared[0]) &&
      shared[0][0].split('\n\n').at(-1).split('\n').slice(1).join('\n') === bracketed.join('\n') &&
      shared[0][1].endsWith(`<p>${bracketed.join('<br>')}</p>`), shared);
    await focus('reply');
    if ((await prompt()).text) throw new Error('Expected no earlier quote');
    await key('Enter');
    await until(async () => { const p = await prompt(); return p.focused && p.text; }, 10000, 'the attachment quote');
    const quote = await prompt();
    check('Reply quotes both names in sent order', quote.text === names.map(n => '> ' + n).join('\n'), quote);
  } finally {
    Object.assign(stub, prior);
    await ev(() => document.querySelectorAll('.composer-attachments .attach-pic-remove, .composer-attachments .attach-file-remove').forEach(b => b.click()));
  }
}
