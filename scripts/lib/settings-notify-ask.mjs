// Settings > General's Desktop notifications switch asks the browser at once and tells the truth
// (live page). Before this permission was asked only on the first send (app/src/routes/index.tsx),
// and the row showed a bare switch, on, while the browser had not allowed anything: no notification
// could come though it looked on. Now switching on calls Notification.requestPermission (chat/notify.ts
// askToNotify, from NotifyRow in Settings.tsx), and while permission is default the row says Not
// allowed by the browser yet; the browser answering granted clears that line.
// A stub Notification (permission default, requestPermission counted and left pending until the rule
// answers) goes in after the page loads, before Settings opens. Control: switching off asks nothing.
const LABEL = 'Desktop notifications';
const KEY = 'barkbot.settings';
const LINE = 'Not allowed by the browser yet';

export async function settingsNotifyAsk({ check, precondition, ev, open, base, until, wait, stub, click }) {
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return !!at;
  };
  // The row as drawn: its switch's position, its status line, and how often the browser was asked.
  const row = () => ev((l) => {
    const sw = document.querySelector(`.overlay [role=switch][aria-label="${l}"]`);
    const r = sw?.closest('.set-row, .set-prow');
    return {
      switch: sw?.getAttribute('aria-checked') ?? null,
      line: r?.querySelector('[role=status]')?.textContent.trim() ?? '',
      asked: window.__asks ?? null,
    };
  }, LABEL);

  const keptPrefs = stub.prefs.get(KEY);
  stub.prefs.delete(KEY);
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await ev(() => {
    window.__asks = 0;
    class Note { close() {} }
    Note.permission = 'default';
    Note.requestPermission = () => { window.__asks++; return new Promise((done) => { window.__answer = (a) => { Note.permission = a; done(a); }; }); };
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });

  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  const start = await row();
  precondition('Settings > General shows a Desktop notifications switch, on, and the browser not asked yet', start.switch === 'true' && start.asked === 0, start);
  check('with the browser not having allowed notifications, the Desktop notifications row says it is not allowed yet', start.line === LINE, start);

  // Control: switching off asks the browser nothing, and the line goes (nothing is promised).
  await clickOn(`.overlay [role=switch][aria-label="${LABEL}"]`);
  const off = await row();
  check('control: switching Desktop notifications off asks the browser nothing', off.switch === 'false' && off.asked === 0 && off.line === '', off);

  // Switching on asks the browser at once, once; until it answers the row says not allowed yet.
  await clickOn(`.overlay [role=switch][aria-label="${LABEL}"]`);
  await until(async () => (await row()).asked > 0, 3000, 'the ask').catch(() => {});
  const on = await row();
  check('switching Desktop notifications on calls Notification.requestPermission once and the row says not allowed yet',
    on.switch === 'true' && on.asked === 1 && on.line === LINE, on);

  // The browser answers granted: the line clears, the switch stays on, nothing more is asked.
  await ev(() => window.__answer?.('granted'));
  await until(async () => (await row()).line === '', 3000, 'the line to clear').catch(() => {});
  const granted = await row();
  check('the browser answering granted clears the not-allowed line and the switch stays on',
    granted.switch === 'true' && granted.line === '' && granted.asked === 1, granted);

  await clickOn('.overlay button[aria-label="Close dialog"]');
  if (keptPrefs === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, keptPrefs);
}
