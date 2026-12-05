// Settings > Permissions' Open apps closes Settings and opens Connect apps, where the apps are listed;
// Escape there gives the focus back to what had it before Settings opened (the transcript), as Close
// dialog does. Control: Check for updates on Updates leaves Settings open (it only asks the server for its build).
// The page is the oracle scene /gate/oracle-turn-1040: the real Shell, Settings opened by Command+comma.

const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const LOG = '[role=log][aria-label="Conversation transcript"]';

export async function settingsOpenApps({ check, precondition, ev, open, base, until, key, wait, page }) {
  const look = () => ev(() => {
    const s = document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]');
    const c = document.querySelector('.overlay [role=dialog][aria-label="Connect apps"]');
    const f = document.activeElement;
    return {
      overlay: document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null,
      settings: !!s,
      current: s?.querySelector('nav[aria-label="Settings sections"] [aria-current=page]')?.textContent.trim() ?? null,
      apps: c ? c.querySelectorAll('.ca-sections .ca-app').length : 0,
      inApps: !!c && c.contains(f),
      focus: f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.className}`.trim() : null,
    };
  });
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the overlay').catch(() => {}); await wait(150); return look(); };
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdComma = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0); await wait(60); };
  const tab = (name) => ev((n) => [...document.querySelectorAll('.overlay .set-tab')].find((b) => b.textContent.trim() === n)?.click(), name);
  const pill = (text) => ev((t) => { const b = [...document.querySelectorAll('.overlay .set-pill')].find((x) => x.textContent.trim() === t); b?.click(); return !!b; }, text);
  const fromLog = async () => {
    await ev((s) => document.querySelector(s)?.focus(), LOG);
    await cmdComma();
    return settle((l) => l.settings);
  };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => ev((s) => !!document.querySelector(s), LOG), 15000, 'the oracle scene').catch(() => {});

  // Control: Check for updates leaves Settings open on Updates.
  await fromLog();
  await tab('Updates');
  await settle((l) => l.current === 'Updates');
  const hadCheck = await pill('Check for updates');
  await wait(300);
  const checked = await look();
  check('control: a press on Check for updates leaves Settings open on Updates and opens no Connect apps', hadCheck && checked.settings && checked.current === 'Updates' && checked.overlay === 'settings' && checked.apps === 0, checked);
  await key('Escape');
  await settle((l) => !l.overlay);

  // Open apps: Connect apps in Settings' place, the apps listed, the focus in it.
  const opened = await fromLog();
  await tab('Permissions');
  const perm = await settle((l) => l.current === 'Permissions');
  precondition('Settings is open on Permissions from Command+comma on the transcript', opened.settings && perm.current === 'Permissions', perm);
  const hadApps = await pill('Open apps');
  const apps = await settle((l) => l.apps > 0);
  check('a press on Open apps in Settings > Permissions shows the Connect apps view with its apps and no Settings dialog, the focus in it',
    hadApps && !apps.settings && apps.overlay === 'connect-apps' && apps.apps > 0 && apps.inApps, apps);

  await key('Escape');
  const shut = await settle((l) => !l.overlay);
  check('Escape closes Connect apps and gives the focus back to the transcript, which had it before Settings opened', !shut.overlay && !shut.settings && shut.apps === 0 && shut.focus === 'div Conversation transcript', shut);

  // Close dialog does the same.
  await fromLog();
  await tab('Permissions');
  await settle((l) => l.current === 'Permissions');
  await pill('Open apps');
  await settle((l) => l.apps > 0);
  await ev(() => document.querySelector('.overlay [role=dialog][aria-label="Connect apps"] button[aria-label="Close dialog"]')?.click());
  const closed = await settle((l) => !l.overlay);
  check('Close dialog in Connect apps opened from Settings gives the focus back to the transcript', !closed.overlay && closed.focus === 'div Conversation transcript', closed);
}
