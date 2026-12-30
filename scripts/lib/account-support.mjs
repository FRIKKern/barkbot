// The account menu's Support opens its submenu (app/src/components/overlays/Menus.tsx, SupportMenu):
// Enter or Right on Support opens it with its first row focused, and Support says aria-expanded;
// Report a problem opens a new GitHub issue on BarkBot's repository whose body carries the build's
// version, then closes the menu; Escape or Left closes the submenu and gives focus back to Support,
// the account menu still open.
// Typed letters (app/src/components/overlays/index.tsx) start afresh in Support, even within 500 ms.
// At 390 there is no room beside the account menu: it lies on the rows, whole, clear of Support and over the icons of the rows
// it covers; a second press on Support, also one with no pointer (a screen reader's), closes it and leaves the focus there; and
// forced colours, which drop its shadow, draw a line round it.
// Controls: before the key, Support says aria-expanded="false" and no Support menu shows; Settings
// still opens Settings.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the menu opened from its button.

const MENU = '.overlay[data-overlay="account-menu"]';
const SUB = '.overlay [role=menu][aria-label="Support"]';

export async function accountSupport({ check, precondition, ev, open, base, until, key, page, version }) {
  const look = () => ev(([menu, sub]) => {
    const row = (t) => [...document.querySelectorAll(`${menu} [role=menuitem]`)].find((r) => r.textContent.trim().startsWith(t)) ?? null;
    const s = row('Support');
    const f = document.activeElement;
    const box = document.querySelector(sub);
    return {
      menu: !!document.querySelector(menu),
      support: s ? { popup: s.getAttribute('aria-haspopup'), expanded: s.getAttribute('aria-expanded'), controls: s.getAttribute('aria-controls') } : null,
      sub: box ? { id: box.id, rows: [...box.querySelectorAll('[role=menuitem]')].map((r) => r.textContent.trim()) } : null,
      focus: f && f !== document.body ? `${f.getAttribute('role') ?? f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.textContent.trim()}` : null,
      settings: !!document.querySelector('.overlay [role=dialog][aria-label="BarkBot settings"]'),
      opened: window.__support?.opened ?? null,
      calls: window.__support?.calls,
      repeat: window.__support?.repeat,
      copied: window.__support?.copied,
      result: window.__support?.result,
    };
  }, [MENU, SUB]);
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what); return look(); };
  const onReport = (l) => !!l.sub && l.focus === 'menuitem Report a problem';
  const openMenu = async () => {
    await ev(() => document.querySelector('button[aria-label^="Open account menu"]')?.click());
    return settle((l) => l.menu && l.focus === 'menu Account', 'the account menu');
  };
  const focusRow = (t) => ev(([menu, t]) => {
    const r = [...document.querySelectorAll(`${menu} [role=menuitem]`)].find((x) => x.textContent.trim().startsWith(t));
    r?.focus();
    return !!r && document.activeElement === r;
  }, [MENU, t]);

  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the oracle scene');

  const shut = await openMenu();
  const onSupport = await focusRow('Support');
  const before = await look();
  precondition('the account menu is open with Support focused', shut.menu && onSupport, before);
  check('control: before a key, Support says aria-haspopup="menu" and aria-expanded="false", and no Support menu shows',
    before.support?.popup === 'menu' && before.support?.expanded === 'false' && !before.sub, before);

  // Enter opens it, its first row focused; Report a problem opens a prefilled issue and closes the menu.
  await key('Enter');
  const byEnter = await settle(onReport, 'the Support menu');
  check('Enter on Support opens a Support menu with Report a problem, Copy version and Keyboard shortcuts, Report a problem focused; Support says aria-expanded="true" and controls it',
    byEnter.menu && JSON.stringify(byEnter.sub?.rows) === '["Report a problem","Copy version","Keyboard shortcuts"]' && byEnter.focus === 'menuitem Report a problem' && byEnter.support?.expanded === 'true' && !!byEnter.sub?.id && byEnter.support?.controls === byEnter.sub.id, byEnter);
  // Catch the issue address and the copy in the page. Freeze the clock within each run
  // of letters so a slow runner cannot turn two quick letters into two separate searches.
  const at = (focus) => until(async () => (await look()).focus === focus, 5000, 'focus on ' + focus);
  const letter = async (key) => {
    const code = 'Key' + key.toUpperCase(), windowsVirtualKeyCode = key.toUpperCase().charCodeAt(0);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, text: key });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
  };
  try {
    await ev(() => {
      const open = window.open, now = Date.now, clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      const s = window.__support = { opened: null, calls: 0, clock: now(), copied: [] };
      s.restore = () => {
        if (s.down) window.removeEventListener('keydown', s.down);
        s.observer?.disconnect();
        window.open = open;
        Date.now = now;
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard); else delete navigator.clipboard;
        delete window.__support;
      };
      window.open = (url) => { s.calls++; s.opened = String(url); return null; };
      Date.now = () => s.clock;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { s.copied.push(text); } } });
    });
    await key('Enter');
    const reported = await settle((l) => !!l.opened && !l.menu, 'the issue address and the closed menu');
    let url = null;
    try { url = new URL(reported.opened); } catch {}
    const body = url?.searchParams.get('body') ?? '';
    check('Report a problem opens github.com/FRIKKern/barkbot/issues/new with a body carrying the version, the browser and the window size, and closes the menu',
      url?.origin === 'https://github.com' && url.pathname === '/FRIKKern/barkbot/issues/new' && !!version && body.includes(`Version: ${version}`) && body.includes('Browser: ') && /Window: \d+ x \d+/.test(body) && !reported.menu, { opened: reported.opened, body, version, menu: reported.menu });
    // The opening key is still down when focus reaches Report. Observe its repeat there before releasing it.
    const hold = async (code, key, windowsVirtualKeyCode, text) => {
      const send = (type, autoRepeat = false) => page.send('Input.dispatchKeyEvent', {
        type, code, key, windowsVirtualKeyCode, ...(type === 'keyDown' && { text, autoRepeat }),
      });
      await openMenu();
      await focusRow('Support');
      await ev(() => { Object.assign(window.__support, { opened: null, calls: 0, repeat: null }); });
      const start = await look();
      precondition(`before holding ${code}, Support has focus and is closed`,
        start.focus === 'menuitem Support' && !start.sub && start.support?.expanded === 'false' && start.opened === null && start.calls === 0 && !start.repeat, start);
      try {
        await send('keyDown');
        await settle(onReport, 'Report a problem focused before repeat');
        await ev(([sub, code]) => {
          const first = document.querySelector(sub + ' [role=menuitem]'), s = window.__support;
          s.down = (e) => {
            if (e.isTrusted && e.code === code && e.repeat && e.target === first) s.repeat = { prevented: e.defaultPrevented };
          };
          window.addEventListener('keydown', s.down, { once: true });
        }, [SUB, code]);
        await send('keyDown', true);
      } finally {
        await send('keyUp');
      }
      const held = await look();
      precondition(`a real ${code} repeat reached the first Support row`, !!held.repeat, held);
      const kept = held.menu && onReport(held) && held.support?.expanded === 'true' && held.opened === null && held.calls === 0;
      check(`holding ${code} leaves Support open on Report a problem without opening a tab`, held.repeat.prevented && kept, held);
      if (!kept) return;
      try {
        await send('keyDown');
      } finally {
        await send('keyUp');
      }
      const picked = await settle((l) => !!l.opened && !l.menu, 'a fresh press to open the issue and close Account');
      check(`a fresh ${code} opens Report a problem exactly once`, picked.calls === 1 && picked.opened === reported.opened && !picked.sub, picked);
    };
    await hold('Enter', 'Enter', 13, '\r');
    await hold('Space', ' ', 32, ' ');
    await ev(() => { window.__support.opened = null; });

    await openMenu();
    await at('menu Account');
    await letter('s');
    await at('menuitem Support');
    await letter('e');
    await at('menuitem Settings');
    const prefix = await look();
    check('control: S then E within Account finds Settings', prefix.menu && !prefix.sub && prefix.focus === 'menuitem Settings', prefix);

    await ev(() => { window.__support.clock += 501; });
    await letter('s');
    await at('menuitem Support');
    await letter('s');
    await at('menuitem Settings');
    const repeated = await look();
    check('control: S again steps from Support to Settings', repeated.menu && !repeated.sub && repeated.focus === 'menuitem Settings', repeated);

    await ev(() => { window.__support.clock += 501; });
    await letter('s');
    await at('menuitem Support');
    await key('ArrowRight');
    await at('menuitem Report a problem');
    await letter('c');
    await at('menuitem Copy version');
    const copy = await look();
    precondition('C reached Copy version without picking either row', copy.sub?.rows[1] === 'Copy version' && copy.opened === null && !copy.copied.length, copy);
    // The row reverts after two seconds. Remember its answer even if the next reading is late.
    await ev((sub) => {
      const row = document.querySelectorAll(sub + ' [role=menuitem]')[1], s = window.__support;
      s.observer = new MutationObserver(() => {
        const label = row.textContent.trim();
        if (label === 'Copied' || label === 'Could not copy') s.result = label;
      });
      s.observer.observe(row, { childList: true, characterData: true, subtree: true });
    }, SUB);
    await key('Enter');
    await until(async () => (await look()).result, 5000, 'the Copy version result');
    const copied = await look();
    check('S, Right, C, Enter copies the version in Support, with the menu still open and no issue tab',
      copied.menu && !!copied.sub && copied.opened === null && copied.result === 'Copied' && copied.copied.length === 1 && copied.copied[0] === version, copied);
    await key('Escape');
    await at('menuitem Support');
    await key('Escape');
    await until(async () => !(await look()).menu, 5000, 'Account to close');
  } finally {
    await ev(() => window.__support?.restore());
  }

  // Escape closes the submenu only, focus back on Support; Right opens it again, Left closes it.
  await openMenu();
  await focusRow('Support');
  await key('Enter');
  await settle(onReport, 'the Support menu');
  await key('Escape');
  const esc = await settle((l) => !l.sub, 'the Support menu to close');
  check('Escape in the Support menu closes it and gives focus back to Support, the account menu still open',
    !esc.sub && esc.menu && esc.focus === 'menuitem Support' && esc.support?.expanded === 'false', esc);
  await key('ArrowRight');
  const right = await settle(onReport, 'the Support menu');
  await key('ArrowLeft');
  const left = await settle((l) => !l.sub, 'the Support menu to close');
  check('Right on Support opens the Support menu; Left closes it and gives focus back to Support',
    !!right.sub && right.focus === 'menuitem Report a problem' && !left.sub && left.menu && left.focus === 'menuitem Support', { right, left });

  // Control: Settings still opens Settings.
  await focusRow('Settings');
  await key('Enter');
  const settings = await settle((l) => l.settings, 'Settings');
  check('control: Enter on Settings in the account menu still opens Settings', settings.settings && !settings.menu, settings);
  await key('Escape');
  await settle((l) => !l.settings, 'Settings to close');

  const forced = (on) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: on ? 'active' : 'none' }] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await open(`${base}/gate/oracle-turn-1040`);
    await until(() => ev(() => innerWidth === 390 && !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the scene at 390');
    await openMenu(); await focusRow('Support'); await key('Enter'); await settle(onReport, 'the Support menu');
    const where = () => ev(([menu, sub]) => {
      const e = document.querySelector(sub); if (!e) return null;
      const b = e.getBoundingClientRect(), rows = [...document.querySelectorAll(`${menu} .account-menu > .menu:not(.support-menu) [role=menuitem]`)], s = rows.find((r) => r.textContent.trim().startsWith('Support')).getBoundingClientRect(), o = getComputedStyle(e);
      const under = rows.map((r) => [r.getBoundingClientRect(), r.querySelector('.menu-icon').getBoundingClientRect()]).filter(([r]) => r.bottom > b.top + 1 && r.top < b.bottom - 1);
      return { box: [b.left, b.top, b.right, b.bottom], whole: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, clear: b.top >= s.bottom || b.bottom <= s.top, icons: under.map(([, i]) => i.left), line: `${o.outlineStyle} ${o.outlineWidth}` };
    }, [MENU, SUB]);
    const narrow = await where();
    check('at 390 the Support menu is whole, clear of Support, and covers the icons of the rows it lies on', !!narrow && narrow.whole && narrow.clear && narrow.icons.length > 0 && narrow.icons.every((x) => narrow.box[0] <= x), narrow);
    await ev(([menu]) => [...document.querySelectorAll(`${menu} [role=menuitem]`)].find((r) => r.textContent.trim().startsWith('Support')).click(), [MENU]);
    const again = await settle((l) => !l.sub, 'the Support menu to close');
    check('at 390 a second press on Support, with no pointer, closes it: the focus is on Support, the account menu still open', !again.sub && again.menu && again.focus === 'menuitem Support' && again.support?.expanded === 'false', again);
    await forced(true); await focusRow('Support'); await key('Enter'); await settle(onReport, 'the Support menu');
    const drawn = await where();
    check('at 390 in forced colours it has a line of 1 px round it (control: none without them)', drawn?.line === 'solid 1px' && !!narrow && !narrow.line.startsWith('solid'), { drawn, narrow });
  } finally {
    try { await forced(false); } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  }
}
