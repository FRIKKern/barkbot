// The avatar's pencil stays lit while the avatar editor is open (oracle-edit-avatar: the pencil
// draws with the pointer away from the face). On the live page the editor opens by a click on
// Edit Bot avatar, so the lit pencil must follow the open editor, not only a scene's overlay
// (Shell passes Details the overlay a click opened: `opened ?? scene.overlay`).
// Control: with the pointer away and no editor, the pencil is not drawn.
// Grok 1.11.1 (film-avatar, 22 December 2026): pointed at, the bot's picture turns upright; with the editor open it leans
// again, dark behind the pencil, the pointer still on it. Before, ours stood upright until the pointer left. And in dark
// the editor has a shade under it and half a px of edge outside; before, it had neither.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open, a bot with no look, 1042 x 760 as the film.
// BARKBOT_SHOTS=<folder> also saves avatar-editor.png there (evidence for a person, no check reads it).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function avatarPencil({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const look = () => ev(() => {
    const icon = document.querySelector('.who-face .who-pencil .icon'), face = document.querySelector('.who-face .face:not(.face-main)'), editor = document.querySelector(".overlay[data-overlay='edit-avatar'] .avatar-editor");
    const m = face && new DOMMatrix(getComputedStyle(face).transform);
    return {
      pencil: icon ? getComputedStyle(icon).opacity : null,
      editor: !!document.querySelector(".overlay[data-overlay='edit-avatar']"),
      hovered: !!document.querySelector('.who-face:hover'),
      angle: m && Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI), dark: face && Number(getComputedStyle(face).opacity),
      turning: !!face?.getAnimations().some((a) => a.transitionProperty === 'transform'),
      shade: editor && getComputedStyle(editor).boxShadow, theme: document.documentElement.dataset.theme ?? null,
    };
  });
  const point = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(300); };
  const away = () => point(5, 5);
  const still = async () => { await until(async () => !(await look()).turning, 3000, 'the turn to end').catch(() => {}); return look(); };

  // The picture turns only where motion is not asked to be less (rail.css), and GitHub's Mac asks for less. So the page is told which.
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });

  try {
    await motion('no-preference');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: 2, mobile: false });
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await until(async () => !!(await face()), 15000, 'the oracle scene').catch(() => {});
    await away();
    const before = await still();
    precondition('the oracle scene is up with the panel open: the avatar is there, no editor, the pointer away', before.pencil !== null && !before.editor && !before.hovered, before);
    check('control: with the pointer away and no editor open, the avatar pencil is not drawn', before.pencil === '0', before);

    const at = await face();
    await point(...at);
    const over = await still();
    precondition("the bot has no look of its own, so its picture leans at rest and stands upright under the pointer, in dark", before.angle === -14 && over.hovered && over.angle === 0 && over.theme !== 'light', { before, over });
    await click(...at);
    await wait(300);
    const pressed = await still();
    check("with the editor open and the pointer still on it, the bot's picture leans as at rest, dark behind the lit pencil (1.11.1, film-avatar)", pressed.editor && pressed.hovered && pressed.angle === -14 && pressed.dark === 0.18 && pressed.pencil === '1', pressed);
    check('in dark the editor has a shade under it and half a px of edge outside (1.11.1, film-avatar)', !!pressed.shade && pressed.shade !== 'none' && pressed.shade.split(/,\s*(?![^(]*\))/).length === 3 && /0px 0px 0px 0\.5px/.test(pressed.shade), pressed);
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'avatar-editor.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await away();
    const after = await look();
    check('a click on Edit Bot avatar opens the editor, and the pencil stays lit with the pointer away (oracle-edit-avatar)', after.editor && !after.hovered && after.pencil === '1', after);
  } finally {
    await motion('').catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
