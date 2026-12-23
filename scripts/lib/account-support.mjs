// The account menu's Support opens its submenu (app/src/components/overlays/Menus.tsx, SupportMenu):
// Enter or Right on Support opens it with its first row focused, and Support says aria-expanded;
// Report a problem opens a new GitHub issue on BarkBot's repository whose body carries the build's
// version, then closes the menu; Escape or Left closes the submenu and gives focus back to Support,
// the account menu still open.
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
      settings: !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'),
      opened: window.__opened ?? null,
    };
  }, [MENU, SUB]);
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what).catch(() => {}); await wait(100); return look(); };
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
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the oracle scene').catch(() => {});
  // Report a problem's new tab is caught in the page: the address it was given, no tab opened.
  await ev(() => { window.__opened = null; window.open = (u) => { window.__opened = String(u); return null; }; });

  const shut = await openMenu();
  const onSupport = await focusRow('Support');
  const before = await look();
  precondition('the account menu is open with Support focused', shut.menu && onSupport, before);
  check('control: before a key, Support says aria-haspopup="menu" and aria-expanded="false", and no Support menu shows',
    before.support?.popup === 'menu' && before.support?.expanded === 'false' && !before.sub, before);

  // Enter opens it, its first row focused; Report a problem opens a prefilled issue and closes the menu.
  await key('Enter');
  const byEnter = await settle((l) => !!l.sub, 'the Support menu');
  check('Enter on Support opens a Support menu with Report a problem and Copy version, Report a problem focused; Support says aria-expanded="true" and controls it',
    byEnter.menu && JSON.stringify(byEnter.sub?.rows) === '["Report a problem","Copy version"]' && byEnter.focus === 'menuitem Report a problem' && byEnter.support?.expanded === 'true' && !!byEnter.sub?.id && byEnter.support?.controls === byEnter.sub.id, byEnter);
  await key('Enter');
  const reported = await settle((l) => !!l.opened, 'the issue address');
  let url = null;
  try { url = new URL(reported.opened); } catch {}
  const body = url?.searchParams.get('body') ?? '';
  check('Report a problem opens github.com/FRIKKern/barkbot/issues/new with a body carrying the version, the browser and the window size, and closes the menu',
    url?.origin === 'https://github.com' && url.pathname === '/FRIKKern/barkbot/issues/new' && !!version && body.includes(`Version: ${version}`) && body.includes('Browser: ') && /Window: \d+ x \d+/.test(body) && !reported.menu, { opened: reported.opened, body, version, menu: reported.menu });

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

  const forced = (on) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: on ? 'active' : 'none' }] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await open(`${base}/gate/oracle-turn-1040`);
    await until(() => ev(() => innerWidth === 390 && !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the scene at 390').catch(() => {});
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
  } finally {
    await forced(false).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
