// The account menu's rows BarkBot has no page for (app/src/components/overlays/Menus.tsx, AccountMenu):
// a press on Log out, or Enter on Weekly usage, keeps the menu open and shows '<row> is not in
// BarkBot yet' in a polite status region under that row; picking another such row moves the line.
// Control: before a press no such line shows, and a press on Settings opens Settings with no line.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the menu opened from its button.

const MENU = '.overlay[data-overlay="account-menu"]';

export async function accountRows({ check, precondition, ev, open, base, until, key, wait }) {
  const look = () => ev((menu) => {
    const notes = [...document.querySelectorAll(`${menu} .menu-note`)];
    return {
      menu: !!document.querySelector(menu),
      notes: notes.map((n) => ({
        text: n.textContent.trim(),
        role: n.getAttribute('role'),
        live: n.getAttribute('aria-live'),
        after: n.previousElementSibling?.getAttribute('role') === 'menuitem' ? n.previousElementSibling.textContent.trim() : null,
      })),
      settings: !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'),
    };
  }, MENU);
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what).catch(() => {}); await wait(100); return look(); };
  const openMenu = async () => {
    await ev(() => document.querySelector('button[aria-label^="Open account menu"]')?.click());
    return settle((l) => l.menu, 'the account menu');
  };
  const row = (t, how) => ev(([menu, t, how]) => {
    const r = [...document.querySelectorAll(`${menu} [role=menuitem]`)].find((x) => x.textContent.trim().startsWith(t));
    if (!r) return false;
    if (how === 'click') r.click(); else r.focus();
    return how === 'click' || document.activeElement === r;
  }, [MENU, t, how]);
  const said = (l, name) => l.notes.length === 1 && l.notes[0].text === `${name} is not in BarkBot yet` && l.notes[0].role === 'status' && l.notes[0].live === 'polite' && l.notes[0].after?.startsWith(name);

  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the oracle scene').catch(() => {});

  const start = await openMenu();
  precondition('the account menu is open', start.menu, start);
  check('control: before a press the account menu shows no not-in-BarkBot-yet line', start.notes.length === 0, start);

  const pressed = await row('Log out', 'click');
  const out = await settle((l) => l.notes.length > 0, 'the Log out line');
  check('a press on Log out leaves the account menu open with Log out is not in BarkBot yet in a polite status region under it',
    pressed && out.menu && said(out, 'Log out') && !out.settings, out);

  const focused = await row('Weekly usage', 'focus');
  await key('Enter');
  const usage = await settle((l) => l.notes.some((n) => n.text.startsWith('Weekly usage')), 'the Weekly usage line');
  check('Enter on Weekly usage moves the line: Weekly usage is not in BarkBot yet under it, and no Log out line',
    focused && usage.menu && said(usage, 'Weekly usage'), usage);

  await row('Settings', 'click');
  const settings = await settle((l) => l.settings, 'Settings');
  check('control: a press on Settings opens Settings and shows no not-in-BarkBot-yet line',
    settings.settings && !settings.menu && settings.notes.length === 0, settings);
  await key('Escape');
  await settle((l) => !l.settings, 'Settings to close');

  const again = await openMenu();
  check('the line goes when the menu closes: the account menu opened again shows none', again.menu && again.notes.length === 0, again);
  await key('Escape');
  await settle((l) => !l.menu, 'the account menu to close');
}
