// Settings > General's Desktop notifications switch (System card, the live page): off, a reply heard
// while BarkBot is away makes no desktop notification (app/src/routes/index.tsx skips notifyReply,
// notifyAsk and askToNotify), and barkbot.settings holds notify: false. Before this every reply
// while away notified and only the browser's site settings could stop it.
// Control first: the switch on (as it starts), the same kind of reply on a visible page whose window
// lacks focus makes one. A stub Notification (granted), document.hidden false and document.hasFocus
// false go in after the page loads, as replyNotify's. Run inside the stand-in's open conversation
// (behaviour.mjs, after replyNotify).
const LABEL = 'Desktop notifications';
const KEY = 'barkbot.settings';
const textItem = { native: { params: { item: { type: 'text' } } } };

export async function settingsNotify({ check, precondition, ev, open, base, until, wait, stub, say, click }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const notes = () => ev(() => window.__notes ?? null);
  const away = () => ev(() => {
    window.__notes = [];
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.hasFocus = () => false;
    class Note { constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); } close() {} }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
    return { replies: await replies(), notes: await notes() };
  };
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  const toggle = () => ev((l) => document.querySelector(`.overlay [role=switch][aria-label="${l}"]`)?.getAttribute('aria-checked') ?? null, LABEL);

  const keptPrefs = stub.prefs.get(KEY);
  stub.prefs.delete(KEY);
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  precondition('the live page shows the stored reply and the bot\'s name', (await replies()) === 1 && !!bot, { bot });

  // Control: Desktop notifications on (as it starts), the window behind another app: one notification.
  await away();
  const on = { bot, ...(await reply('Done while on.')) };
  check('control: Desktop notifications on, a reply heard while the window lacks focus makes one notification titled with the bot\'s name',
    on.replies === 2 && on.notes?.length === 1 && on.notes[0].title === bot && on.notes[0].body === 'Done while on.', on);

  // Flip it off in Settings > General; the flip is saved for the account.
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  const before = await toggle();
  precondition('Settings > General shows a Desktop notifications switch, on', before === 'true', { before });
  await clickOn(`.overlay [role=switch][aria-label="${LABEL}"]`);
  const after = await toggle();
  await until(() => stub.prefs.get(KEY)?.notify === false, 5000, 'the switch to be saved').catch(() => {});
  await clickOn('.overlay button[aria-label="Close dialog"]');

  // Off: the same reply, the window still behind, makes none.
  await away();
  const off = { before, after, saved: stub.prefs.get(KEY) ?? null, ...(await reply('Done while off.')) };
  check('with Desktop notifications flipped off in Settings, a reply heard while the window lacks focus makes no Notification and barkbot.settings holds notify:false',
    off.after === 'false' && off.saved?.notify === false && off.replies === 3 && Array.isArray(off.notes) && off.notes.length === 0, off);

  if (keptPrefs === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, keptPrefs);
  stub.rows = [];
}
