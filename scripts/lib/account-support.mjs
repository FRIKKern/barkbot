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

export async function accountSupport({ check, precondition, ev, open, base, until, key, wait, page, version }) {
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
      copied: window.__support?.copied,
      result: window.__support?.result,
    };
  }, [MENU, SUB]);
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what); await wait(100); return look(); };
  const openMenu = async () => {
    await ev(() => document.querySelector('button[aria-label^="Open account menu"]')?.click());
    return settle((l) => l.menu, 'the account menu');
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
      const s = window.__support = { opened: null, clock: now(), copied: [] };
      s.restore = () => {
        s.observer?.disconnect();
        window.open = open;
        Date.now = now;
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard); else delete navigator.clipboard;
        delete window.__support;
      };
      window.open = (url) => { s.opened = String(url); return null; };
      Date.now = () => s.clock;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { s.copied.push(text); } } });
    });
    // The same press that opened Support can repeat on its first row.
    const enter = (type, autoRepeat = false) => page.send('Input.dispatchKeyEvent', {
      type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, autoRepeat,
    });
    try {
      await enter('rawKeyDown');
      const byEnter = await settle((l) => !!l.sub, 'the Support menu');
      check('Enter on Support opens a Support menu with Report a problem, Copy version and Keyboard shortcuts, Report a problem focused; Support says aria-expanded="true" and controls it',
        byEnter.menu && JSON.stringify(byEnter.sub?.rows) === '["Report a problem","Copy version","Keyboard shortcuts"]' && byEnter.focus === 'menuitem Report a problem' && byEnter.support?.expanded === 'true' && !!byEnter.sub?.id && byEnter.support?.controls === byEnter.sub.id, byEnter);
      await ev(() => window.addEventListener('keydown', (e) => {
        window.__support.repeat = e.isTrusted && e.repeat && e.key === 'Enter' &&
          e.target.matches('.support-menu [role=menuitem]') && e.target.textContent.trim() === 'Report a problem';
      }, { capture: true, once: true }));
      await enter('rawKeyDown', true);
    } finally {
      await enter('keyUp');
    }
    const held = await look();
    precondition('a real Enter repeat reached Report a problem', await ev(() => window.__support.repeat), held);
    check('holding Enter on Support leaves Report a problem focused without opening the issue form',
      held.opened === null && !!held.sub && held.focus === 'menuitem Report a problem', held);

    if (held.sub) await key('Enter');
    const reported = await settle((l) => !!l.opened && !l.menu, 'the issue address and the closed menu');
    let url = null;
    try { url = new URL(reported.opened); } catch {}
    const body = url?.searchParams.get('body') ?? '';
    check('Report a problem opens github.com/FRIKKern/barkbot/issues/new with a body carrying the version, the browser and the window size, and closes the menu',
      url?.origin === 'https://github.com' && url.pathname === '/FRIKKern/barkbot/issues/new' && !!version && body.includes(`Version: ${version}`) && body.includes('Browser: ') && /Window: \d+ x \d+/.test(body) && !reported.menu, { opened: reported.opened, body, version, menu: reported.menu });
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
  await settle((l) => !!l.sub, 'the Support menu');
  await key('Escape');
  const esc = await settle((l) => !l.sub, 'the Support menu to close');
  check('Escape in the Support menu closes it and gives focus back to Support, the account menu still open',
    !esc.sub && esc.menu && esc.focus === 'menuitem Support' && esc.support?.expanded === 'false', esc);
  await key('ArrowRight');
  const right = await settle((l) => !!l.sub, 'the Support menu');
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

  // Beside Account, a second click leaves the submenu open with focus back on its parent row.
  await openMenu();
  const point = await ev((menu) => {
    const r = document.querySelector(menu + ' [aria-haspopup=menu]').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, MENU);
  const pressSupport = async () => {
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  };
  await pressSupport();
  await at('menuitem Report a problem');
  await pressSupport();
  const twice = await settle((l) => l.focus === 'menuitem Support', 'focus back on Support');
  precondition('the second click leaves Support open beside Account', !!twice.sub && twice.support?.expanded === 'true', twice);
  await key('Escape');
  const one = await settle((l) => !l.sub, 'Support to close');
  check('after a second click on Support, Escape closes just the submenu and keeps Support focused',
    one.menu && one.focus === 'menuitem Support' && one.support?.expanded === 'false', one);
  if (one.menu) await key('Escape');
  const two = await settle((l) => !l.menu, 'Account to close');
  check('the next Escape closes Account', one.menu && !two.menu, { one, two });

  const forced = (on) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: on ? 'active' : 'none' }] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await open(`${base}/gate/oracle-turn-1040`);
    await until(() => ev(() => innerWidth === 390 && !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the scene at 390');
    await openMenu(); await focusRow('Support'); await key('Enter'); await settle((l) => !!l.sub, 'the Support menu');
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
    await forced(true); await focusRow('Support'); await key('Enter'); await settle((l) => !!l.sub, 'the Support menu');
    const drawn = await where();
    check('at 390 in forced colours it has a line of 1 px round it (control: none without them)', drawn?.line === 'solid 1px' && !!narrow && !narrow.line.startsWith('solid'), { drawn, narrow });

    // With Support near the middle, the first submenu action used to take the second press.
    await forced(false);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 204, deviceScaleFactor: 1, mobile: false });
    await open(`${base}/gate/oracle-turn-1040`);
    await until(() => ev(() => innerHeight === 204 && !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the short scene');
    await openMenu();
    const point = await ev(() => {
      const row = document.querySelector('.account-menu [aria-haspopup=menu]'), list = row.closest('[role=menu]');
      list.scrollTop = 36;
      const r = row.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, scroll: list.scrollTop };
    });
    const pressSupport = () => ev(({ x, y }) => {
      const hit = document.elementFromPoint(x, y)?.closest('[role=menuitem]');
      if (hit?.matches('.account-menu [aria-haspopup=menu]')) hit.click();
      return hit?.textContent.trim();
    }, point);
    precondition('the scrolled row takes the first press', point.scroll === 36 && await pressSupport() === 'Support', point);
    const seen = [];
    for (const label of ['Report a problem', 'Copy version', 'Keyboard shortcuts']) {
      if (seen.length) await key('ArrowDown');
      await at('menuitem ' + label);
      seen.push(await ev(() => {
        const row = document.activeElement, r = row.getBoundingClientRect(), b = row.closest('[role=menu]').getBoundingClientRect();
        return r.top >= b.top && r.bottom <= b.bottom && row.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }));
    }
    const short = await where();
    const hit = await pressSupport();
    const after = hit === 'Support' ? await settle((l) => !l.sub, 'Support to close') : await look();
    check('after scrolling Account at 390 x 204, each action is reachable and pressing the same spot closes Support',
      short?.whole && short.clear && seen.every(Boolean) && hit === 'Support' && after.menu && !after.sub && after.focus === 'menuitem Support', { point, short, seen, hit, after });
  } finally {
    try { await forced(false); } finally { await page.send('Emulation.clearDeviceMetricsOverride'); }
  }
}
