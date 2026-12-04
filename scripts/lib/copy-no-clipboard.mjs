// Three Copy buttons on a page without the clipboard API (a phone at a plain http address): Get mobile's
// Copy link (GetMobile.tsx), Support's Copy version (Menus.tsx) and Settings > Computer's Copy npm run
// host (SettingsPages.tsx) each copy through the hidden textarea and the copy command (chat/share.ts
// copyText, overlays/copied.ts) and say Copied; 2 s later Copy link's note no longer does. Control: with
// the copy command refusing, each says Could not copy. Before, the optional chain skipped the call:
// nothing copied, nothing said.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after settings-online).
const MOBILE = '.overlay [role=dialog].mobile';
const SUPPORT = '.overlay [role=menu][aria-label="Support"]';
const HINT = '.overlay .set-device-hint button[aria-label="Copy npm run host"]';

export async function copyNoClipboard({ check, precondition, ev, open, base, click, wait, until, key, stub, host, version }) {
  // No clipboard API; the copy command records the hidden textarea's text and answers window.__execOk.
  const bare = (ok) => ev((ok) => {
    window.__copied = [];
    window.__execOk = ok;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    document.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      window.__copied.push([...document.querySelectorAll('body > textarea[readonly]')].pop()?.value ?? null);
      return window.__execOk;
    };
  }, ok);
  const read = () => ev(([m, s, h]) => ({
    note: document.querySelector(`${m} .mobile-note`)?.textContent.trim() ?? null,
    version: [...document.querySelectorAll(`${s} [role=menuitem]`)][1]?.textContent.trim() ?? null,
    hint: document.querySelector(h)?.textContent.trim() ?? null,
    copied: window.__copied,
    left: document.querySelectorAll('body > textarea[readonly]').length,
    origin: location.origin,
    clipboard: typeof navigator.clipboard,
  }), [MOBILE, SUPPORT, HINT]);
  const settle = async (want, what) => { await until(async () => want(await read()), 3000, what).catch(() => {}); return read(); };
  const menu = async () => {
    await ev(() => document.querySelector('button[aria-label^="Open account menu"]')?.click());
    await until(() => ev(() => !!document.querySelector('.overlay[data-overlay="account-menu"] [role=menuitem]')), 3000, 'the account menu').catch(() => {});
  };
  const row = (t) => ev((t) => [...document.querySelectorAll('.overlay[data-overlay="account-menu"] [role=menuitem]')].find((r) => r.textContent.trim().startsWith(t))?.click(), t);
  // Escape in the Support menu closes only it, so up to three presses.
  const shut = async () => {
    for (let n = 0; n < 3 && (await ev(() => !!document.querySelector('.overlay [role=menu], .overlay [role=dialog]'))); n++) {
      await key('Escape');
      await wait(250);
    }
  };

  stub.hosts = host(true).map((h) => ({ ...h, last_seen_at: new Date().toISOString() }));
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 30000, 'the live page').catch(() => {});

  // Get mobile's Copy link.
  await bare(true);
  await menu();
  await row('Get Grok Bot for mobile');
  const pill = () => ev((m) => [...document.querySelectorAll(`${m} .mobile-pill`)].find((p) => p.textContent.trim() === 'Copy link')?.click(), MOBILE);
  const before = await settle((r) => r.note !== null, 'Get mobile');
  precondition('Get mobile is open on the live page with no clipboard API', before.note !== null && before.clipboard === 'undefined', before);
  await pill();
  const link = await settle((r) => r.note === 'Copied', 'Copied under Copy link');
  await wait(2500);
  const linkLater = await read();
  check("with navigator.clipboard deleted, Get mobile's Copy link copies the page's origin through the copy command, the note says Copied, no textarea is left, and 2.5 s later the note no longer says Copied",
    JSON.stringify(link.copied) === JSON.stringify([link.origin]) && link.note === 'Copied' && link.left === 0 && !!linkLater.note && linkLater.note !== 'Copied', { link, later: linkLater.note });
  await bare(false);
  await pill();
  const linkNo = await settle((r) => r.note === 'Could not copy', 'Could not copy under Copy link');
  check("control: with the copy command refusing too, Copy link's note says Could not copy", linkNo.note === 'Could not copy', linkNo);
  await shut();

  // Support's Copy version.
  await bare(true);
  await menu();
  await row('Support');
  const pick = () => ev((s) => [...document.querySelectorAll(`${s} [role=menuitem]`)][1]?.click(), SUPPORT);
  const sub = await settle((r) => r.version === 'Copy version', 'the Support menu');
  precondition('the Support menu shows Copy version', sub.version === 'Copy version', sub);
  await pick();
  const ver = await settle((r) => r.version === 'Copied', 'Copied on Copy version');
  check("with navigator.clipboard deleted, Support's Copy version copies the build's version through the copy command and reads Copied",
    !!version && JSON.stringify(ver.copied) === JSON.stringify([version]) && ver.version === 'Copied' && ver.left === 0, { ver, version });
  await bare(false);
  await pick();
  const verNo = await settle((r) => r.version === 'Could not copy', 'Could not copy on Copy version');
  check('control: with the copy command refusing too, Copy version reads Could not copy', verNo.version === 'Could not copy', verNo);
  await shut();

  // Settings > Computer's Copy npm run host, once the page's 5 s check finds the computer gone.
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  await bare(true);
  await clickOn('button[aria-label^="Open account menu"]');
  await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.setAttribute('data-test-settings', ''));
  await clickOn('.overlay [data-test-settings]');
  await ev(() => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === 'Computer')?.setAttribute('data-test-tab', 'Computer'));
  await clickOn('.overlay [data-test-tab="Computer"]');
  stub.hosts = host(false).map((h) => ({ ...h, last_seen_at: new Date(Date.now() - 3 * 3600_000).toISOString() }));
  await until(async () => (await read()).hint !== null, 10000, 'Copy npm run host').catch(() => {});
  const hint = await read();
  precondition('Settings > Computer shows Copy npm run host for the unreachable computer', hint.hint === 'Copy', hint);
  await ev((h) => document.querySelector(h)?.click(), HINT);
  const npm = await settle((r) => r.hint === 'Copied', 'Copied on Copy npm run host');
  check('with navigator.clipboard deleted, Copy npm run host copies "npm run host" through the copy command and reads Copied',
    JSON.stringify(npm.copied) === JSON.stringify(['npm run host']) && npm.hint === 'Copied' && npm.left === 0, npm);
  await bare(false);
  await ev((h) => document.querySelector(h)?.click(), HINT);
  const npmNo = await settle((r) => r.hint === 'Could not copy', 'Could not copy on Copy npm run host');
  check('control: with the copy command refusing too, Copy npm run host reads Could not copy', npmNo.hint === 'Could not copy', npmNo);
  await shut();

  stub.hosts = host(true);
}
