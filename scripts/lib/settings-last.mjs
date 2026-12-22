// Settings reopens on the section it was left on, for the page's life (Settings.tsx lastSection), as
// a Mac app's Settings does: left on Updates, account menu > Settings and Command+comma both open it
// on Updates with the Updates tab focused. Before, every open started on General. Controls: the first
// open is General; the Bot's computer card still opens Computer; a reload starts on General again.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open on Activity.

const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const CARD = 'aside.details button.computer';
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function settingsLast({ check, precondition, ev, open, base, until, key, wait, page, leave }) {
  const look = () => ev(() => {
    const d = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const f = document.activeElement;
    return {
      open: !!d,
      current: d?.querySelector('nav[aria-label="Settings sections"] [aria-current=page]')?.textContent.trim() ?? null,
      heading: d?.querySelector('.set-head h2')?.textContent.trim() ?? null,
      focus: f?.classList.contains('set-tab') ? f.textContent.trim() : null,
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'Settings').catch(() => {}); await wait(150); return look(); };
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const fromKey = async () => {
    await ev((s) => document.querySelector(s)?.focus(), LOG);
    await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0);
    return settle((l) => l.open);
  };
  const fromMenu = async () => {
    await ev(() => document.querySelector('button[aria-label^="Open account menu"]')?.click());
    await until(async () => ev(() => !!document.querySelector('.overlay [role=menuitem]')), 3000, 'the account menu').catch(() => {});
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.click());
    return settle((l) => l.open);
  };
  const shut = async () => { await key('Escape'); await settle((l) => !l.open); };
  const scene = async () => until(async () => ev((s) => !!document.querySelector(s), CARD), 15000, 'the oracle scene').catch(() => {});
  // The reloaded page is live once it is a new document (the mark set on the old one is gone) and a click on
  // the account button opens its menu: the click is the wait, sent again until the menu is there (a click on
  // the scene's markup before React listens opens nothing; main's gate on 28a5533 read {"open":false} after
  // a fixed 500 ms). A page that never opens it is a precondition, not a later failed rule.
  const live = async () => {
    // At most one click a second, so a menu that is slow to appear is not clicked shut again.
    const ok = await until(() => ev(() => {
      if (window.__settingsLastOld) return false;
      if (document.querySelector('.overlay [role=menuitem]')) return true;
      if (Date.now() - (window.__settingsLastClick ?? 0) >= 1000) { window.__settingsLastClick = Date.now(); document.querySelector('button[aria-label^="Open account menu"]')?.click(); }
      return false;
    }), 30000, 'the reloaded page to open its account menu').then(() => true, () => false);
    precondition('after a reload, a click on the account button opens its menu', ok, { ok });
    await key('Escape');
    await until(async () => ev(() => !document.querySelector('.overlay [role=menuitem]')), 3000, 'the menu to close').catch(() => {});
  };

  await open(`${base}/gate/oracle-turn-1040`);
  await scene();
  const first = await fromKey();
  precondition('on a fresh page Command+comma opens Settings on General', first.open && first.current === 'General' && first.heading === 'General', first);
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Updates')?.click());
  const left = await settle((l) => l.current === 'Updates');
  await shut();

  const menu = await fromMenu();
  await shut();
  const byKey = await fromKey();
  await shut();
  check('Settings left on Updates reopens on Updates with its tab focused, from account menu > Settings and from Command+comma (control: General first)',
    left.current === 'Updates' && [menu, byKey].every((l) => l.open && l.current === 'Updates' && l.heading === 'Updates' && l.focus === 'Updates'), { first, left, menu, byKey });

  await ev((s) => document.querySelector(s)?.click(), CARD);
  const card = await settle((l) => l.open);
  await shut();
  check("with Settings left on Updates, a press on Bot's computer still opens Computer", card.open && card.current === 'Computer' && card.heading === 'Computer', card);

  await ev(() => { window.__settingsLastOld = true; });
  await leave(() => page.send('Page.reload', {}));
  await live();
  await scene();
  const reloaded = await fromMenu();
  await shut();
  check('after a reload, account menu > Settings opens General again (control: it opened Updates before the reload)', reloaded.open && reloaded.current === 'General' && reloaded.heading === 'General', reloaded);
}
