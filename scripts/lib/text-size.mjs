// Settings > General's Text size (Small, Default, Large) resizes the conversation's text and Prompt
// and is kept in this browser (chat/text-size.ts, localStorage). Before it every size was fixed and
// only browser zoom read larger, which also grew the rail. The live page against the stand-in
// Barkpark, a conversation holding one message and one reply. Control first: as it starts (Default)
// a reply bubble is 15 px and Prompt 14, as measured on the oracle.
const SID = '00000000-0000-4000-8000-0000000007e5';
const ROWS = [{ seq: 1, role: 'user', source_markdown: 'make it bigger' }, { seq: 2, role: 'assistant', source_markdown: 'Here it is.' }];

export async function textSize({ check, precondition, ev, open, base, click, wait, until, stub, clearPrompt, host, session, freshStore }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const openSettings = async () => {
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
    await clickOn('.overlay [data-test-settings]');
    await until(async () => !!(await ev(() => document.querySelector('.overlay [role=radiogroup][aria-label="Text size"]'))), 5000, 'Settings with Text size').catch(() => {});
  };
  const pick = async (label) => {
    await openSettings();
    const ok = await ev((l) => { const b = [...document.querySelectorAll('.overlay [role=radiogroup][aria-label="Text size"] [role=radio]')].find((r) => r.textContent.trim() === l); if (b) b.setAttribute('data-test-size', ''); return !!b; }, label);
    if (ok) await clickOn('.overlay [data-test-size]');
    const picked = await ev(() => document.querySelector('.overlay [role=radiogroup][aria-label="Text size"] [aria-checked=true]')?.textContent.trim() ?? null);
    await clickOn('.overlay button[aria-label="Close dialog"]');
    return picked;
  };
  const sizes = () => ev(() => {
    const px = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontSize : null; };
    const tile = document.querySelector('.rail-tile');
    return { reply: px('main .bubble-assistant'), prompt: px('main [role=textbox][aria-label="Prompt"]'), tile: tile ? `${tile.getBoundingClientRect().width}x${tile.getBoundingClientRect().height}` : null, kept: window.localStorage.getItem('barkbot.textSize') };
  });
  const load = async () => {
    stub.opened = [];
    await open(`${base}/`);
    await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {});
    await until(async () => !!(await ev(() => document.querySelector('main .bubble-assistant'))), 8000, 'the reply bubble').catch(() => {});
    await wait(500); await clearPrompt();
  };

  stub.hosts = host(true); stub.fleet = null; freshStore(); stub.sessions = [session(SID)]; stub.rows = ROWS; stub.rowsBy.set(SID, ROWS); stub.failShow.clear();
  await ev(() => window.localStorage.removeItem('barkbot.textSize')).catch(() => {});
  await load();
  const start = await sizes();
  precondition('the live page shows a reply bubble, Prompt and a rail tile', !!start.reply && !!start.prompt && !!start.tile, start);
  check('control: with no Text size kept (Default), a reply bubble is 15px and Prompt 14px, as before', start.reply === '15px' && start.prompt === '14px' && start.kept === null, start);

  const largePicked = await pick('Large');
  const large = await sizes();
  check('Large in Settings > General makes a reply bubble 18px and Prompt 18px, keeps it in this browser, and the rail tile size never changes', largePicked === 'Large' && large.reply === '18px' && large.prompt === '18px' && large.kept === 'large' && large.tile === start.tile, { largePicked, large, start });

  await load();
  const reloaded = await sizes();
  await openSettings();
  const shown = await ev(() => document.querySelector('.overlay [role=radiogroup][aria-label="Text size"] [aria-checked=true]')?.textContent.trim() ?? null);
  await clickOn('.overlay button[aria-label="Close dialog"]');
  check('a reload keeps Large: the reply bubble and Prompt are still 18px and Settings shows Large picked; the rail tile is unchanged', reloaded.reply === '18px' && reloaded.prompt === '18px' && shown === 'Large' && reloaded.tile === start.tile, { reloaded, shown });

  const defaultPicked = await pick('Default');
  const back = await sizes();
  check('Default puts a reply bubble back to 15px and Prompt to 14px, and keeps nothing', defaultPicked === 'Default' && back.reply === '15px' && back.prompt === '14px' && back.kept === null && back.tile === start.tile, { defaultPicked, back });

  await clearPrompt();
  await ev(() => window.localStorage.removeItem('barkbot.textSize')).catch(() => {});
  stub.sessions = []; stub.rows = []; stub.rowsBy.delete(SID); freshStore();
}
