// A bot tile's chat preview is role=dialog (tips.tsx Preview) but takes no keys, so with the pointer
// resting on a tile Escape still closes the details panel (Shell.tsx) and Command+comma still opens
// Settings (overlays/index.tsx). Before, both saw the preview as an open dialog and did nothing.
// Control: with Settings open, Escape closes only Settings; the panel stays open.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open.

const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };

export async function previewKeys({ check, precondition, ev, open, base, until, key, wait, page, mouse }) {
  const look = () => ev(() => ({
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    expanded: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') ?? null,
    preview: !!document.querySelector('.preview[role=dialog]'),
    settings: !!document.querySelector('.overlay [role=dialog][aria-label="Grok Bot settings"]'),
  }));
  const isOpen = (l) => l.panel === 'open' && l.expanded === 'true';
  const isShut = (l) => l.panel === 'closed' && l.expanded === 'false';
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the page').catch(() => {}); await wait(100); return look(); };
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdComma = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0); await wait(60); };
  const tile = () => ev(() => { const t = document.querySelector('.rail-tile'); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  const hoverTile = async () => { const at = await tile(); if (at) await mouse('mouseMoved', ...at); return settle((l) => l.preview); };
  const away = async () => { const at = await ev(() => [innerWidth / 2, innerHeight / 2]); await mouse('mouseMoved', ...at); await wait(200); };

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => isOpen(await look()), 15000, 'the oracle scene').catch(() => {});
  await away();
  const start = await look();
  precondition('the oracle scene is up with the details panel open, no preview and no Settings', isOpen(start) && !start.preview && !start.settings, start);

  // Command+comma with the pointer on a bot tile opens Settings.
  const hovered = await hoverTile();
  await cmdComma();
  const byKey = await settle((l) => l.settings);
  check("Command+comma with a bot's chat preview up opens Settings (the preview was shown)", hovered.preview && byKey.settings, { hovered, byKey });

  // Control: with Settings open, Escape closes only Settings; the panel stays open.
  await key('Escape');
  const shutSettings = await settle((l) => !l.settings);
  check('control: with Settings open, Escape closes only Settings; the details panel stays open', byKey.settings && !shutSettings.settings && isOpen(shutSettings), shutSettings);

  // Escape with the pointer on a bot tile closes the details panel.
  await away();
  const again = await hoverTile();
  await key('Escape');
  const shut = await settle(isShut);
  check("Escape with a bot's chat preview up closes the details panel (it was open and the preview shown)", again.preview && isOpen(again) && isShut(shut), { again, shut });
  await away();
}
