// Settings > General's Text size (app/src/chat/textSize.ts): Small, Default or Large resizes the
// conversation's text and Prompt, kept in this browser (localStorage barkbot.textSize) and applied on
// load. Before it every size was fixed (a bubble 15 px, Prompt 14 px) and only browser zoom read larger.
// The live page (/) against the stand-in Barkpark, with one stored exchange. The control first: as it
// starts, a reply bubble is 15 px and Prompt 14 px. Ends on Default, so the browser keeps no pick.
const SID = '00000000-0000-4000-8000-0000000005e3';
const KEY = 'barkbot.textSize';

export async function textSize({ check, precondition, ev, open, base, click, wait, until, stub, key, host, session, freshStore }) {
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
    await until(async () => !!(await ev(() => document.querySelector('.overlay [role=radiogroup][aria-label="Text size"]'))), 5000, 'the Text size row').catch(() => {});
  };
  const close = () => clickOn('.overlay button[aria-label="Close dialog"]');
  const radio = (label) => `.overlay [role=radiogroup][aria-label="Text size"] [role=radio]:nth-child(${['Small', 'Default', 'Large'].indexOf(label) + 1})`;
  const sizes = () => ev((k) => {
    const px = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontSize : null; };
    const tile = document.querySelector('.rail-tile');
    const group = document.querySelector('.overlay [role=radiogroup][aria-label="Text size"]');
    return {
      reply: px('.bubble[data-role="assistant"]'), mine: px('.bubble[data-role="user"]'), prompt: px('main [role=textbox][aria-label="Prompt"]'),
      tile: tile ? [Math.round(tile.getBoundingClientRect().width), Math.round(tile.getBoundingClientRect().height), getComputedStyle(tile).fontSize] : null,
      picked: group ? [...group.querySelectorAll('[role=radio]')].filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent) : null,
      kept: localStorage.getItem(k),
    };
  }, KEY);
  const load = async () => {
    stub.opened = [];
    await open(`${base}/`);
    await until(async () => !!(await ev(() => document.querySelector('.bubble[data-role="assistant"]') && document.querySelector('main [role=textbox][aria-label="Prompt"]'))), 15000, 'the stored reply and Prompt').catch(() => {});
    await wait(300);
  };

  stub.hosts = host(true); stub.fleet = null; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'make it bigger' }, { seq: 2, role: 'assistant', source_markdown: 'Some words to read.' }];
  await open(`${base}/`);
  await ev((k) => localStorage.removeItem(k), KEY);
  await load();
  const start = await sizes();
  precondition('the live page shows a stored reply, your message and Prompt, the rail has a tile, and no text size is kept', !!start.reply && !!start.mine && !!start.prompt && !!start.tile && start.kept === null, start);
  check('control: as it starts, a reply bubble and your message are 15px and Prompt 14px', start.reply === '15px' && start.mine === '15px' && start.prompt === '14px', start);

  // Large: the conversation and Prompt grow at once, and the rail tile does not.
  await openSettings();
  const shown = await sizes();
  precondition('Settings > General shows a Text size row with Default picked', JSON.stringify(shown.picked) === JSON.stringify(['Default']), shown);
  await clickOn(radio('Large'));
  const large = await sizes();
  await close();
  check('Large in Settings > General makes a reply bubble and your message 18px and Prompt 18px, keeps Large in this browser, and the rail tile size never changes', large.reply === '18px' && large.mine === '18px' && large.prompt === '18px' && large.kept === 'large' && JSON.stringify(large.picked) === JSON.stringify(['Large']) && JSON.stringify(large.tile) === JSON.stringify(start.tile), { start, large });

  // A reload keeps it, and Settings shows Large picked.
  await load();
  const reloaded = await sizes();
  await openSettings();
  const reopened = await sizes();
  check('a reload keeps Large: the reply bubble and Prompt are still 18px and Settings shows Large picked', reloaded.reply === '18px' && reloaded.prompt === '18px' && JSON.stringify(reopened.picked) === JSON.stringify(['Large']) && JSON.stringify(reloaded.tile) === JSON.stringify(start.tile), { reloaded, reopened });

  // The arrow keys walk the group: Left from Large picks Default and focuses it.
  await ev(() => document.querySelector('.overlay [role=radiogroup][aria-label="Text size"] [aria-checked="true"]')?.focus());
  await key('ArrowLeft');
  await wait(250);
  const walked = await ev(() => ({ focused: document.activeElement?.getAttribute('role') === 'radio' ? document.activeElement.textContent : null }));
  const back = await sizes();
  await close();
  check('ArrowLeft from Large picks and focuses Default, which puts 15px back on the reply bubble and 14px on Prompt and keeps nothing', walked.focused === 'Default' && JSON.stringify(back.picked) === JSON.stringify(['Default']) && back.reply === '15px' && back.prompt === '14px' && back.kept === null, { walked, back });

  // Small, then Default again by a click, so the browser ends with no pick.
  await openSettings();
  await clickOn(radio('Small'));
  const small = await sizes();
  await clickOn(radio('Default'));
  const end = await sizes();
  await close();
  check('Small makes the reply bubble and Prompt 13px; Default by a click puts 15px and 14px back', small.reply === '13px' && small.prompt === '13px' && small.kept === 'small' && end.reply === '15px' && end.prompt === '14px' && end.kept === null, { small, end });

  await ev((k) => localStorage.removeItem(k), KEY);
  stub.sessions = []; stub.rows = []; freshStore();
}
