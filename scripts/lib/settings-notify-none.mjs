// A browser that cannot show a notification says so (the live page): Settings > General's Desktop notifications is one line with
// no switch, and the open bot's Desktop alerts for this bot reads off, cannot be pressed and has the same line. Before this both
// switches stood on with no line, though no notification could ever come (chat/notify.ts, NotifyRow in Settings.tsx, BotAlerts.tsx).
// Two such browsers: one with no Notification at all, and one that answers granted but whose constructor throws a TypeError, as
// most browsers on a phone do: there the lines come with the first reply that could not be told of.
// Controls, the same before and after: granted, both switches are on with no line; a constructor that throws another error leaves
// them so; one that works shows its notification and both are on again; denied, the lines say blocked as they did; one that works,
// with an onclick that cannot be set (a TypeError too, but not the constructor's), leaves both on.
// The stand-ins go in before the page loads, and are put back after. Each reply has words of its own, and a try is counted only by those words.
const KEY = 'barkbot.settings';
const MUTED = 'barkbot.mutedBots';
const LINE = 'This browser cannot show notifications from BarkBot';
const BLOCKED = "Blocked for BarkBot in this browser's site settings";
const textItem = { native: { params: { item: { type: 'text' } } } };

// Each stand-in keeps what the page had, and window.__putBack gives it back to the page that stands.
const KEEPS = `const had = Object.getOwnPropertyDescriptor(window, 'Notification');
  window.__putBack = () => {
    if (had) Object.defineProperty(window, 'Notification', had); else delete window.Notification;
    delete document.hasFocus;
    for (const k of ['__how', '__tried', '__notes', '__locked', '__asks', '__putBack']) delete window[k];
  };`;
const NO_API = `(() => {
  ${KEEPS}
  delete window.Notification;
})();`;
// window.__how: 'illegal' throws as Chrome on Android does, 'other' throws another error, 'works' shows it, 'locked' shows it and
// throws a TypeError when its onclick is set.
const THROWS = `(() => {
  ${KEEPS}
  window.__how = 'works'; window.__tried = []; window.__notes = []; window.__locked = []; window.__asks = 0;
  document.hasFocus = () => false;
  class Note {
    constructor(title, o = {}) {
      window.__tried.push(o.body);
      if (window.__how === 'illegal') throw new TypeError("Failed to construct 'Notification': Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead.");
      if (window.__how === 'other') throw new DOMException('not now', 'InvalidStateError');
      window.__notes.push(o.body);
      if (window.__how === 'locked') Object.defineProperty(this, 'onclick', { get: () => null, set: () => { window.__locked.push(o.body); throw new TypeError('Cannot set property onclick'); } });
    }
    close() {}
  }
  Note.permission = 'granted';
  Note.requestPermission = () => { window.__asks++; return Promise.resolve(Note.permission); };
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
})();`;

export async function settingsNotifyNone({ check, precondition, ev, open, base, until, stub, say, click, page }) {
  // A wait that runs out is told by its words, and every check and precondition below that waits holds them to be null.
  const late = (fn, ms, what) => until(fn, ms, what).then(() => null, (e) => e.message);
  // Two frames: most often what React was told is drawn by then, but nothing promises it (cycle, below, does not lean on it).
  const drawn = () => ev(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  // Both rows as drawn: whether the row is there, whether a switch is (in it, or by its name anywhere in Settings), the switch's
  // position, whether it can be pressed, the row's line.
  const rows = () => ev(() => {
    const read = (row, named = null) => {
      const sw = row?.querySelector('[role=switch], .set-switch') ?? named;
      return { there: !!row, has: !!sw, on: sw?.getAttribute('aria-checked') ?? null, off: sw?.disabled ?? null, line: row?.querySelector('[role=status]')?.textContent.trim() ?? '' };
    };
    const name = [...document.querySelectorAll('.overlay .set-label span, .overlay .set-plabel span')].find((s) => s.firstChild?.textContent?.trim() === 'Desktop notifications');
    return { settings: read(name?.closest('.set-row, .set-prow'), document.querySelector('.overlay [aria-label="Desktop notifications"]')), bot: read(document.querySelector('.set-switch[aria-label="Desktop alerts for this bot"]')?.closest('section')) };
  });
  // After a throw that should change nothing: blocked, then allowed again, each read by the page when the window takes the focus.
  // A page that wrongly took the throw as `cannot` never says blocked. Both blocked lines are drawn after the throw, so the
  // switches that come after them are not the old ones.
  const cycle = async () => {
    const answer = (to) => ev((p) => { window.Notification.permission = p; window.dispatchEvent(new Event('focus')); }, to);
    await answer('denied');
    const blocked = await late(async () => { const r = await rows(); return r.settings.line === BLOCKED && r.bot.line === BLOCKED; }, 5000, 'both blocked lines after the throw');
    await answer('granted');
    const on = await late(async () => { const r = await rows(); return isOn(r.settings) && isOn(r.bot); }, 5000, 'both switches on after the blocked lines');
    return { blocked, on };
  };
  const kept = () => ev((k) => localStorage.getItem(k), MUTED);
  const saves = () => stub.writes.filter((w) => w.key === KEY).length;
  const isOn = (r) => r.there && r.on === 'true' && r.off === false && r.line === '';
  const settingsSays = (r, line) => r.there && r.has === false && r.line === line;
  const botSaysNone = (r) => r.there && r.on === 'false' && r.off === true && r.line === LINE;

  // Presses the middle of it, once it stands still over two frames.
  const press = async (sel, what) => {
    let at = null;
    const missing = await late(async () => {
      at = await ev(async (s) => {
        const where = () => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width && r.height ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
        const first = where();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const then = where();
        return first && then && first.join() === then.join() ? then : null;
      }, sel);
      return !!at;
    }, 5000, what);
    precondition(`${what} is there to press`, missing === null, { missing });
    await click(...at);
  };
  const openSettings = async () => {
    const first = { ...(await rows()), menu: await ev(() => document.querySelectorAll('.overlay [role=menuitem]').length) };
    precondition('neither Settings nor the account menu is open yet', !first.settings.there && first.menu === 0, first);
    await press('button[aria-label^="Open account menu"]', 'the account menu');
    const row = await late(() => ev(() => { const r = [...document.querySelectorAll('.overlay [role=menuitem]')].find((x) => x.textContent.trim().startsWith('Settings')); r?.setAttribute('data-test-settings', ''); return !!r; }), 5000, "the menu's Settings");
    precondition('the account menu has Settings', row === null, { row });
    await press('.overlay [data-test-settings]', 'Settings');
    const shown = await late(async () => (await rows()).settings.there, 5000, 'the Desktop notifications row');
    precondition('Settings > General shows the Desktop notifications row', shown === null, { shown });
  };
  const start = async () => {
    const old = [...stub.streams]; // the page before's is not this one's
    await open(`${base}/`);
    const stream = await late(() => stub.streams.some((s) => !old.includes(s)), 30000, 'the page to open its stream');
    const card = await late(async () => (await rows()).bot.there, 10000, "the bot's Desktop alerts for this bot");
    precondition("the live page hears its stream and shows the bot's Desktop alerts for this bot", stream === null && card === null, { stream, card });
  };
  // A reply heard while the window lacks focus, with the constructor as `how` says: waits until it was tried with those words.
  // All but the one that brings the switches back start from both on, so a line after it is its own.
  const reply = async (how, words) => {
    const from = await rows();
    precondition(`both switches are on with no line before the reply "${words}"`, how === 'works' || (isOn(from.settings) && isOn(from.bot)), from);
    precondition(`no notification of "${words}" was tried before its reply`, !(await ev(() => window.__tried)).includes(words), { words });
    await ev((h) => { window.__how = h; }, how);
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    const tried = await late(() => ev((w) => window.__tried.includes(w), words), 8000, `a notification of "${words}"`);
    precondition(`the page tries to show a notification of "${words}"`, tried === null, { tried });
  };

  const keptPrefs = stub.prefs.get(KEY), keptRows = stub.rows, keptMuted = await kept();
  let added = null;
  const everyPage = async (source) => {
    if (added) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: added });
    added = null;
    if (source) added = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source })).identifier;
  };
  try {
    stub.prefs.delete(KEY);
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a long task' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
    await ev((k) => localStorage.removeItem(k), MUTED);

    // 1. No Notification at all.
    await everyPage(NO_API);
    const saved = saves();
    await start();
    precondition('the page has no Notification', await ev(() => !('Notification' in window)), {});
    await openSettings();
    const none = await rows();
    check(`with no Notification in the browser, Settings' Desktop notifications has no switch and says ${LINE}`, settingsSays(none.settings, LINE), none);
    check(`with no Notification in the browser, the bot's Desktop alerts for this bot reads off, cannot be pressed and says ${LINE}`, botSaysNone(none.bot), none);

    // 2. Granted, and a constructor that throws. First as it stands before anything was tried.
    await everyPage(THROWS);
    await start();
    await openSettings();
    const before = { ...(await rows()), tried: await ev(() => window.__tried) };
    check('control: granted and nothing tried yet, both switches are on with no line', isOn(before.settings) && isOn(before.bot) && before.tried.length === 0, before);

    await reply('other', 'Heard with another error.');
    await drawn();
    const other = { ...(await rows()), ...(await cycle()) };
    check('control: a constructor that throws another error than a TypeError leaves both switches on with no line', isOn(other.settings) && isOn(other.bot) && other.blocked === null && other.on === null, other);

    await reply('illegal', 'Heard with no constructor.');
    const told = await late(async () => { const r = await rows(); return r.settings.line === LINE && r.bot.line === LINE; }, 5000, 'both lines');
    const illegal = await rows();
    check(`after a constructor that throws a TypeError, Settings' Desktop notifications has no switch and says ${LINE}`, told === null && settingsSays(illegal.settings, LINE), { told, ...illegal });
    check(`after a constructor that throws a TypeError, the bot's Desktop alerts for this bot reads off, cannot be pressed and says ${LINE}`, told === null && botSaysNone(illegal.bot), { told, ...illegal });

    // 3. One that is shown after all: the switches stand as they were chosen.
    await reply('works', 'Heard and shown.');
    const back = await late(async () => { const r = await rows(); return isOn(r.settings) && isOn(r.bot); }, 5000, 'both switches on again');
    const works = { back, ...(await rows()), notes: await ev(() => window.__notes) };
    check('control: once a notification is shown, both switches are on with no line', back === null && works.notes.length === 1 && works.notes[0] === 'Heard and shown.', works);

    // 4. Blocked by the person: the lines as they were.
    await ev(() => { window.Notification.permission = 'denied'; window.dispatchEvent(new Event('focus')); });
    const shut = await late(async () => { const r = await rows(); return r.settings.line !== '' && r.bot.line !== ''; }, 5000, 'the blocked lines');
    const denied = { shut, ...(await rows()) };
    check(`control: denied, Settings' row has no switch and says it is blocked, and the bot's switch keeps its choice over the same line`,
      shut === null && settingsSays(denied.settings, BLOCKED) && denied.bot.on === 'true' && denied.bot.off === false && denied.bot.line === BLOCKED, denied);

    // 5. Allowed again, and one that is made but whose onclick cannot be set: the browser can show them, so both switches stay.
    await ev(() => { window.Notification.permission = 'granted'; window.dispatchEvent(new Event('focus')); });
    const allowed = await late(async () => { const r = await rows(); return isOn(r.settings) && isOn(r.bot); }, 5000, 'both switches on, allowed again');
    precondition('allowed again, both switches are on with no line', allowed === null, { allowed });
    await reply('locked', 'Heard and shown, with no press.');
    const threw = await late(() => ev(() => window.__locked.includes('Heard and shown, with no press.')), 5000, 'the TypeError from its onclick');
    await drawn();
    const locked = { threw, ...(await rows()), notes: await ev(() => window.__notes), ...(await cycle()) };
    check('control: a notification that is made but whose onclick cannot be set leaves both switches on with no line',
      threw === null && locked.notes.includes('Heard and shown, with no press.') && isOn(locked.settings) && isOn(locked.bot) && locked.blocked === null && locked.on === null, locked);

    // Read last, so a save that comes late is counted too.
    const choice = { saves: saves() - saved, prefs: stub.prefs.get(KEY) ?? null, muted: await kept(), asks: await ev(() => window.__asks) };
    check("control: neither the account's nor this browser's choice was written, and the browser was asked nothing", choice.saves === 0 && choice.prefs === null && choice.muted === null && choice.asks === 0, choice);
  } finally {
    // Also after a red or a stop. The stand-in's own first; then the pages to come, and the one that stands even if that fails.
    if (keptPrefs === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, keptPrefs);
    stub.rows = keptRows;
    try { await everyPage(null); } finally {
      await ev((k, v) => {
        window.__putBack?.();
        document.querySelectorAll('[data-test-settings]').forEach((r) => r.removeAttribute('data-test-settings'));
        document.querySelector('.overlay button[aria-label="Close dialog"]')?.click();
        // The account menu, when the rule stopped before Settings: Escape closes it. With no menu none is sent, as it would close the panel.
        if (document.querySelector('.overlay [role=menuitem]')) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
      }, MUTED, keptMuted);
      const shut = await late(() => ev(() => !document.querySelector('.overlay [role=menuitem], .overlay button[aria-label="Close dialog"], [data-test-settings]')), 5000, 'the account menu and Settings to close');
      check('control: the rule leaves neither the account menu nor Settings open', shut === null, { shut });
    }
  }
}
