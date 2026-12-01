// Settings > General's Desktop notifications switch, turned off, stops reply notifications and is
// kept for the account (barkbot.settings notify: false; app/src/chat/settings.ts). Before this every
// reply heard while BarkBot was away notified, and only the browser's site settings could stop it.
// Control: with the switch on (as it starts), a reply heard while the window lacks focus makes one
// notification. A stub Notification (granted), document.hidden false and document.hasFocus (read
// from window.__focused) go in before the page loads. Run inside the stand-in's open conversation
// (behaviour.mjs, beside replyNotify).
const KEY = 'barkbot.settings';
const LABEL = 'Desktop notifications';
const FAKE = `window.__notes = []; window.__focused = true;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.hasFocus = () => window.__focused;
  class Note { constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); } close() {} }
  Note.permission = 'granted'; Note.requestPermission = () => Promise.resolve('granted');
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });`;
const textItem = { native: { params: { item: { type: 'text' } } } };

export async function settingsNotify({ check, precondition, ev, open, base, click, until, wait, stub, say, page }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const notes = () => ev(() => window.__notes ?? null);
  const toggle = () => ev((l) => document.querySelector(`.overlay [role=switch][aria-label="${l}"]`)?.getAttribute('aria-checked') ?? null, LABEL);
  // A reply heard live with the window behind another app (visible, no focus).
  const reply = async (words) => {
    await ev(() => { window.__focused = false; window.__notes = []; });
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
    const out = { replies: await replies(), notes: await notes() };
    await ev(() => { window.__focused = true; });
    return out;
  };

  const kept = stub.prefs.get(KEY);
  stub.prefs.set(KEY, { ...(kept ?? {}), notify: true });
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  precondition('the live page with the stub Notification shows the stored reply and the bot\'s name', (await replies()) === 1 && !!bot && Array.isArray(await notes()), { bot });

  // Control: the switch on, a reply heard while the window lacks focus makes one notification.
  const on = { bot, ...(await reply('Done while on.')) };
  check('control: with Desktop notifications on, a reply heard while the window lacks focus makes one notification',
    on.replies === 2 && on.notes?.length === 1 && on.notes[0].title === bot, on);

  // Flip the switch off in Settings > General; it is saved for the account.
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  const before = await toggle();
  precondition('Settings > General shows Desktop notifications on', before === 'true', { before });
  await clickOn(`.overlay [role=switch][aria-label="${LABEL}"]`);
  const after = await toggle();
  await until(() => stub.prefs.get(KEY)?.notify === false, 5000, 'the switch to be saved').catch(() => {});
  await clickOn('.overlay button[aria-label="Close dialog"]');

  const off = { bot, switch: after, saved: stub.prefs.get(KEY) ?? null, ...(await reply('Done while off.')) };
  check('with Desktop notifications flipped off in Settings, a reply heard while the window lacks focus makes no Notification and barkbot.settings holds notify:false',
    off.switch === 'false' && off.saved?.notify === false && off.replies === 3 && Array.isArray(off.notes) && off.notes.length === 0, off);

  say('turn_completed');
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  if (kept === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, kept);
  stub.rows = [];
}
