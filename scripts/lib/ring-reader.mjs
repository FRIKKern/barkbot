// The text reader's text lies flush with the window's right and bottom edges (cards.css .reader-text): Tab to it
// draws the keyboard's blue ring whole, inside those edges (base.css; the other surfaces: keyboard-ring.mjs).
// The live window round it is walked first: only there does a message have its actions, and only there does Jump to
// latest come, when the conversation is scrolled up. From the message box it is Shift+Tab: Tab from a message goes through
// every one after it and scrolls the conversation down again.
// Run inside the stand-in's open conversation (behaviour.mjs, after reader-find).
import { createHash } from 'node:crypto';
import { BLUE, LIGHT_BLUE, keyboard, wrong } from './keyboard-ring.mjs';

const FILE = Buffer.from('one\ntwo\nthree\n');

export async function ringReader({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, session }) {
  const id = createHash('sha256').update(FILE).digest('hex');
  const { tab, settled, stop, walk, missed } = keyboard({ ev, page, wait });
  const card = () => ev(() => { const r = document.querySelector('.turn-attached .file-card')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  const reader = () => ev(() => !!document.querySelector('.text-reader .reader-line'));
  stub.pictures.set(`${session}/${id}`, { data: FILE.toString('base64'), media_type: 'text/plain' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read this', inserted_at: '2026-11-15T09:00:00Z', attachments: [{ id, media_type: 'text/plain', byte_size: FILE.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'ring.txt' }] },
    { seq: 2, role: 'assistant', inserted_at: '2026-11-15T09:01:00Z', source_markdown: 'Read it: [the page](https://example.com/).\n\n```js\nconst a = 1\n```' }];
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(async () => !!(await card()), 30000, 'the ring.txt card').catch(() => {});
    // The live window first: here a message has its actions, a reply its link and Copy.
    await until(() => ev(() => !!document.querySelector('.turn-assistant .code-copy')), 15000, 'the reply').catch(() => {});
    // Activity's Turns: rows the class of which is a message's too, and which the ring once skipped for it.
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(() => ev(() => !!document.querySelector('aside.details button.row.turn')), 5000, 'a Turns row').catch(() => {});
    await ev(() => document.activeElement?.blur?.());
    // One message at a time is in Tab's way (one-message.mjs): the newest first, then the one with the file.
    const newest = await walk(), left = await missed();
    await ev(() => document.querySelector('.transcript')?.focus());
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Home', code: 'Home', windowsVirtualKeyCode: 36, modifiers: 1 });
    await settled();
    const all = [...newest, ...(await walk(6))], has = (c) => all.some((s) => s.cls.split(' ').includes(c));
    check('Tab through a live conversation: every control it reaches, message actions, a file, a link and Copy too, draws one whole blue ring', has('msg-action') && has('file-card') && has('code-copy') && all.some((s) => s.name === 'the page') && !left.length && !wrong(all, BLUE).length, { stops: all.map((s) => s.name), missed: left, wrong: wrong(all, BLUE) });
    const row = all.filter((s) => s.cls === 'row turn');
    check("Tab reaches a row of Activity's Turns, and it draws one whole blue ring", row.length === 1 && !row[0].message && !wrong(row, BLUE).length, row);
    const { root } = await page.send('DOM.getDocument', { depth: 0 }), { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.turn-attached[data-key]' });
    const { nodes } = await page.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false }), name = nodes.find((n) => !n.ignored)?.name?.value ?? '';
    check('a message with a file and words is named by who said it, the file and the words, each once', name.replace(/\s+/g, ' ').trim() === 'You: ring.txt read this', { name });
    const at = await card();
    if (at) await click(...at);
    await until(reader, 15000, 'the reader to show ring.txt').catch(() => {});
    precondition('the text reader shows ring.txt', await reader(), {});
    let on = null;
    for (let i = 0; i < 12 && on?.cls !== 'reader-text'; i++) { await tab(); await settled(); on = await stop(); }
    check('Tab to the text reader\'s text draws one whole blue ring, inside the window\'s edges', on?.cls === 'reader-text' && on.ring === `solid 2px ${BLUE}` && on.cut === null && on.reads >= 3, on);
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => !(await reader()), 5000, 'the reader to close').catch(() => {});

    stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
    await open(`${base}/`); await windowFocus(true);
    await until(() => ev(() => document.querySelectorAll('.bubble').length >= 30), 30000, 'the thirty rows').catch(() => {});
    const there = () => ev(() => !!document.querySelector('.jump-latest'));
    await ev(() => document.querySelector('.prompt')?.focus()); await settled();
    const end = await there();
    // Scrolled by the wheel until it is there: the page may still be settling at its end after the load.
    for (let i = 0; i < 10 && !(await there()); i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 400, deltaX: 0, deltaY: -400 }); await wait(150); }
    await settled();
    const up = await there();
    check('control: Jump to latest is not there at the end of a conversation, and comes when the wheel scrolls it up', !end && up, { end, up });
    for (const [theme, colour] of [['dark', BLUE], ['light', LIGHT_BLUE]]) {
      if (theme === 'light') await ev(() => { window.__theme = document.documentElement.getAttribute('data-theme'); document.documentElement.setAttribute('data-theme', 'light'); });
      await ev(() => document.querySelector('.prompt')?.focus());
      const passed = [];
      let jump = null;
      for (let i = 0; i < 4 && !jump; i++) { await tab(true); await settled(); const s = await stop(); if (s?.cls.includes('jump-latest')) jump = s; else passed.push(s?.name ?? null); }
      check(`${theme}: Shift+Tab from the message box reaches Jump to latest, its ring whole, on its rim`, !!jump && !wrong([jump], colour).length && / 0px 0px 0px 4px$/.test(jump.shadow), { there: await there(), passed, jump });
    }
  } finally {
    await ev(() => { if ('__theme' in window) { if (window.__theme === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', window.__theme); } });
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => !(await reader()), 5000, 'the reader to close').catch(() => {});
    await ev(() => document.activeElement?.blur?.());
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
