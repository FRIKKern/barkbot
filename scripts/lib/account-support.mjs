// The account menu's Support opens a submenu to its right (Menus.tsx SupportMenu): Enter or Right
// on Support opens it with the focus on Report a problem, and Support says so (aria-haspopup,
// aria-expanded); Escape or Left closes it back to Support with the account menu still open.
// Report a problem opens a new GitHub issue in a new tab, its body carrying the version (the pinned
// BARKBOT_VERSION), the browser and the window; Copy version writes the version and reads Copied.
// Controls: no submenu before Support is pressed; Settings in the same menu still opens Settings.
// The page is the oracle scene (/gate/oracle-turn-1040), the real Shell.
import { PINNED_VERSION } from './pinned-version.mjs';

const BUTTON = 'button[aria-label^="Open account menu"]';

export async function accountSupport({ check, precondition, ev, open, base, until, key, wait }) {
  const look = () => ev(() => {
    const row = (m, name) => [...(m?.querySelectorAll('[role=menuitem]') ?? [])].find((r) => r.textContent.trim().startsWith(name)) ?? null;
    const account = document.querySelector('.overlay [role=menu][aria-label="Account"]');
    const sub = document.querySelector('.overlay [role=menu][aria-label="Support"]');
    const support = row(account, 'Support');
    const f = document.activeElement;
    return {
      account: !!account,
      hasSupport: !!support,
      sub: sub ? [...sub.querySelectorAll('[role=menuitem]')].map((r) => r.textContent.trim()) : null,
      haspopup: support?.getAttribute('aria-haspopup') ?? null,
      expanded: support?.getAttribute('aria-expanded') ?? null,
      focus: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : (f?.getAttribute('aria-label') ?? null),
      settings: !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'),
      opened: window.__opened ?? [],
      copied: window.__copied ?? [],
    };
  });
  const settle = async (want, what) => { await until(async () => want(await look()), 3000, what).catch(() => {}); await wait(60); return look(); };
  const focusRow = (name) => ev((n) => {
    const r = [...document.querySelectorAll('.overlay [role=menu][aria-label="Account"] [role=menuitem]')].find((x) => x.textContent.trim().startsWith(n));
    r?.focus();
    return !!r && document.activeElement === r;
  }, name);
  const openMenu = async () => { await ev((s) => document.querySelector(s)?.click(), BUTTON); return settle((l) => l.account, 'the account menu'); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(() => ev((s) => !!document.querySelector(s), BUTTON), 15000, 'the oracle scene').catch(() => {});
  // Stubs: a new tab and the clipboard, recorded in the page.
  await ev(() => {
    window.__opened = [];
    window.open = (...a) => { window.__opened.push(a); return null; };
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });

  const start = await openMenu();
  precondition('the account menu opens on the oracle scene with a Support row', start.account && start.hasSupport, start);
  check('control: before Support is pressed there is no Support submenu, and Support says it opens a menu, not yet expanded', start.sub === null && start.haspopup === 'menu' && start.expanded === 'false', start);

  // Enter on Support: the submenu, focus on its first row.
  const onSupport = await focusRow('Support');
  await key('Enter');
  const entered = await settle((l) => l.sub !== null, 'the Support submenu');
  check('Enter on Support opens a menu with Report a problem and Copy version, the focus on Report a problem, Support expanded',
    onSupport && entered.sub?.[0] === 'Report a problem' && entered.sub?.[1]?.startsWith('Copy version') && entered.focus === 'Report a problem' && entered.expanded === 'true', entered);

  // Escape closes the submenu only: the account menu stays, the focus back on Support.
  await key('Escape');
  const escaped = await settle((l) => l.sub === null, 'the submenu to close');
  check('Escape in the submenu closes it back to Support, the account menu still open', escaped.sub === null && escaped.account && escaped.focus === 'Support' && escaped.expanded === 'false', escaped);

  // Right opens it, Left closes it back to Support.
  await key('ArrowRight');
  const right = await settle((l) => l.sub !== null, 'the submenu by Right');
  await key('ArrowLeft');
  const left = await settle((l) => l.sub === null, 'the submenu to close by Left');
  check('Right on Support opens the submenu on Report a problem; Left closes it back to Support', right.focus === 'Report a problem' && left.sub === null && left.account && left.focus === 'Support', { right, left });

  // Copy version: the pinned version on the clipboard, the row reads Copied, the menus stay.
  await key('ArrowRight');
  await settle((l) => l.focus === 'Report a problem', 'Report a problem focused');
  await key('ArrowDown');
  await key('Enter');
  const copied = await settle((l) => l.copied.length > 0, 'the copy');
  check(`Copy version writes ${PINNED_VERSION} and reads Copied, the menus still open`,
    copied.copied.length === 1 && copied.copied[0] === PINNED_VERSION && copied.sub?.[1] === 'Copy versionCopied' && copied.account, copied);

  // Report a problem: a new tab on github.com/<owner>/<repo>/issues/new whose body carries the version.
  await key('ArrowUp');
  await key('Enter');
  const reported = await settle((l) => l.opened.length > 0 && !l.account, 'the issue tab');
  const [url, target] = reported.opened[0] ?? [];
  let body = '';
  try { body = new URL(url).searchParams.get('body') ?? ''; } catch {}
  check('Report a problem opens one new tab on a github.com/.../issues/new URL whose body names the version, the browser and the window, and closes the menus',
    reported.opened.length === 1 && /^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new\?/.test(url ?? '') && target === '_blank' &&
      body.includes(`Version: ${PINNED_VERSION}`) && /Browser: \S/.test(body) && /Window: \d+ x \d+/.test(body) && !reported.account && reported.sub === null, { reported, body });

  // Control: Settings in the same menu still opens Settings.
  await openMenu();
  await focusRow('Settings');
  await key('Enter');
  const settings = await settle((l) => l.settings, 'Settings');
  check('control: Settings in the account menu still opens Settings', settings.settings && settings.sub === null, settings);
  await key('Escape');
  await settle((l) => !l.settings, 'Settings to close');
}
