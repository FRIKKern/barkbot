// What stands in the message box after a reload (app/src/chat/draft-kept.ts, Composer.tsx), in a real browser: the order and
// the line breaks, the focus, and a picture of another conversation. On the live page with Ada (`first`), against the
// stand-in Barkpark. Helpers from keep-words.mjs.
//  a. two unsent messages, and one unsent message with a typed draft: in order, a line break between them and the blank line
//     the person wrote kept, and Enter sends just what stands there.
//  b. a kept draft whose store answers late: with nothing done meanwhile the box has the focus; after a click, a key or a
//     scroll it is left alone, and the words are there.
//  c. a message about the picture in the viewer that was not sent, and a bot that has another conversation after a reload:
//     its words stand once, and the line names the picture once.
import { hands } from './keep-words.mjs';

const DOT = { name: 'image.png', type: 'image/png', b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' };

export async function keepWordsBack(rule) {
  const { check, precondition, ev, until, wait, key, page, stub, rec, hostId, first } = rule;
  const kept = stub.rowsBy.get(first.session), record = stub.prefs.get(`barkbot.bot.${first.id}`);
  const { state, settle, go, attach, write, onItsWay, reloadNow, clear, forget } = hands(rule);
  const focus = () => ev(() => document.querySelector('.prompt')?.focus());
  const enter = async (hold) => { const h = stub.heldSends.length; if (hold) stub.holdSend = true; await focus(); await key('Enter'); return hold ? onItsWay(h) : true; };
  const release = () => { stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(false)); };
  const newLine = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8, ...(type === 'keyDown' && { text: '\r' }) }); await wait(60); };
  const on = () => ev(() => { const a = document.activeElement; return a?.matches('.prompt') ? 'Prompt' : a === document.body ? 'page' : a?.getAttribute('aria-label') ?? a?.tagName ?? null; });
  const rows = (...more) => stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: first.says }, ...more]);

  try {
    first.says = 'apples are for Ada';
    rows();
    await go(first);
    const start = await state();
    precondition(`${first.name}'s box is empty`, start.header === first.name && start.prompt === '' && !start.chips.length && !start.line, start);

    // a.
    const ALL = 'the first\n\nand more of it\nthe second';
    for (const [what, last] of [['a message on its way and one more behind it, Enter pressed', async () => { await write('the second'); await focus(); await key('Enter'); await wait(400); return true; }], ['an unsent message and a typed draft', async () => { await write('the second'); await wait(400); return true; }]]) {
      await write('the first'); await newLine(); await newLine(); await write('and more of it');
      const out = (await enter(true)) && (await last());
      await reloadNow(first);
      release();
      const back = await settle((s) => /second/.test(s.prompt ?? ''));
      const s0 = stub.sent.length;
      await enter();
      await until(() => stub.sent.length > s0, 8000, 'the words').catch(() => {});
      const empty = await settle((s) => s.prompt === '');
      const sent = stub.sent.slice(s0).map((m) => m.content);
      check(`${what}, and a reload: they stand in order, one line break between them, with the blank line the person wrote, and Enter sends just that, once`, out && back.prompt === ALL && JSON.stringify(sent) === JSON.stringify([ALL]) && empty.prompt === '', { prompt: back.prompt, line: back.line, sent });
      await clear();
    }

    // b.
    await write('kept words'); await wait(400);
    const slow = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const open = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { const r = open.apply(this, a); let f = null; Object.defineProperty(r, 'onsuccess', { get: () => f, set: (x) => { f = x; } }); r.addEventListener('success', (e) => setTimeout(() => f?.call(r, e), 6000)); return r; }; }` });
    const mouse = (type, more = {}) => page.send('Input.dispatchMouseEvent', { type, x: 520, y: 300, ...more });
    const seen = {};
    for (const [name, act] of [['nothing', async () => {}],
      ['a click', async () => { await mouse('mousePressed', { button: 'left', clickCount: 1 }); await mouse('mouseReleased', { button: 'left', clickCount: 1 }); }],
      ['a key', () => key('ArrowUp')],
      ['a scroll', () => mouse('mouseWheel', { deltaX: 0, deltaY: -60 })]]) {
      await ev(() => document.activeElement?.blur()); // who was in the box as the page went is in it again (type-early.mjs)
      await reloadNow(first);
      const early = (await state()).prompt;
      await act(); await wait(100);
      const before = await on();
      const then = await settle((s) => s.prompt === 'kept words', 12000); await wait(200);
      seen[name] = { early, before, after: await on(), prompt: then.prompt };
    }
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: slow.identifier });
    const same = ['a click', 'a key', 'a scroll'].every((n) => seen[n].early === '' && seen[n].before !== 'Prompt' && seen[n].after === seen[n].before && seen[n].prompt === 'kept words');
    check('a kept draft whose store answers late: with nothing done the box has the focus; after a click, a key or a scroll the focus stays where it was, and the words are there', seen.nothing.early === '' && seen.nothing.after === 'Prompt' && seen.nothing.prompt === 'kept words' && same, seen);
    await reloadNow(first); await settle((s) => s.prompt !== ''); await clear();

    // c.
    await attach(DOT, 1); await enter(); await wait(800);
    const id = stub.uploads.at(-1);
    rows({ seq: 2, role: 'user', source_markdown: 'a picture to ask about', inserted_at: new Date().toISOString(), attachments: [{ id, media_type: 'image/png', byte_size: 70, name: 'image.png' }] });
    await go(first);
    await ev(() => document.querySelector('.turn-attached .picture-tiles .tile-open')?.click());
    await until(() => ev(() => !!document.querySelector('[role=dialog].viewer .prompt')), 5000, 'the viewer').catch(() => {}); await wait(400);
    const h = stub.heldSends.length;
    stub.holdSend = true;
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: 'what is this' }); await key('Enter');
    const away = await onItsWay(h);
    release(); await wait(800);
    await ev(() => document.querySelector('[role=dialog].viewer button[aria-label="Back to chat"]')?.click());
    const inBox = await settle((s) => s.prompt === 'what is this' && s.chips.length === 1); await wait(500);
    const of = await ev((bot) => new Promise((ok) => { const r = indexedDB.open('barkbot-waiting'); r.onsuccess = () => { const g = r.result.transaction('waiting').objectStore('waiting').get(bot); g.onsuccess = () => { r.result.close(); ok((g.result?.pictures ?? []).map((p) => p.of ?? null)); }; }; r.onerror = () => ok('no store'); }), first.id);
    stub.prefs.set(`barkbot.bot.${first.id}`, rec(first.name, hostId, null));
    const after = [];
    for (const _ of ['once', 'twice']) { await reloadNow(first); const s = await settle((x) => x.prompt !== ''); await wait(500); after.push({ prompt: s.prompt, chips: s.chips, named: (s.line ?? '').match(/image\.png/g)?.length ?? 0, line: s.line }); }
    check('a message about the picture in the viewer that was not sent, and a reload after which its bot has another conversation: its words stand once, and the line names the picture once, also after one more reload', away && inBox.prompt === 'what is this' && inBox.chips.length === 1 && JSON.stringify(of) === JSON.stringify([first.session]) && after.every((s) => s.prompt === 'what is this' && !s.chips.length && s.named === 1), { inBox: [inBox.prompt, inBox.chips], of, after });
    await clear();
  } finally {
    release();
    if (record) stub.prefs.set(`barkbot.bot.${first.id}`, record);
    await forget();
    if (kept) stub.rowsBy.set(first.session, kept); else stub.rowsBy.delete(first.session);
  }
}
