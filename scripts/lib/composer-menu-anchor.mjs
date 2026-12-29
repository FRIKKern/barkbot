// The composer's + menu opens over the + pressed (overlays/Menus.tsx usePlusAnchor): its left 9 left
// of the +, its foot 4 above it. Before, its left was the rail edge plus 15.5 (103.5) at any width, so
// at 1600 wide, where the centred composer puts the + near 308, and in the picture viewer, whose
// centred message box puts its + near 292 even at 1040, the menu opened far left of its button.
// Control: the held scene (/gate/oracle-composer-menu, 1040 x 760) has it at 103, 9 left of the + where 1.11.1 has it (112; both 0.5 more on 1.3.0), and at the captured 703.5.
// While it is open the message box's edge and the + are as at rest, the pointer still on the +, and bright again after Escape
// (1.11.1, film-plus): in the conversation in both themes, and in the picture viewer. BARKBOT_SHOTS=<folder> also saves
// plus-menu.png and plus-after-escape.png there, 1042 x 760 as the film (evidence for a person, no check reads them).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PLUS = 'button[aria-label="Composer actions"]';
const MENU = '.composer-menu';

export async function composerMenuAnchor({ check, precondition, ev, open, base, click, key, until, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const read = (plus) => ev(([plus, menu]) => {
    const b = document.querySelector(plus)?.getBoundingClientRect();
    const m = document.querySelector(menu)?.getBoundingClientRect();
    return { plus: b ? { left: b.left, top: b.top } : null, menu: m ? { left: m.left, bottom: m.bottom } : null, width: innerWidth };
  }, [plus, MENU]);
  const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.5;
  const over = (s) => !!s.plus && !!s.menu && near(s.menu.left, s.plus.left - 9) && near(s.menu.bottom, s.plus.top - 4);
  const shot = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, name), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const colours = ['edge', 'icon', 'ground'];
  // The box's edge and the +'s icon and ground: with the pointer elsewhere, on the +, with the menu open, and after Escape.
  const pressAt = async (scene, plus, width, height, theme = 'dark') => {
    const where = `${scene} in ${theme}`, save = width === 1042 && theme === 'dark';
    await size(width, height);
    await open(`${base}/gate/${scene}`);
    await until(() => ev((s) => !!document.querySelector(s), plus), 15000, `the ${scene} scene`);
    const look = async (hover, opened) => {
      let state;
      await until(async () => {
        state = await ev((s, menu) => {
          const b = document.querySelector(s), box = b.closest('.composer'), c = getComputedStyle(b);
          return { edge: getComputedStyle(box).borderTopColor, icon: c.color, ground: c.backgroundColor, on: b.matches(':hover'),
            menu: !!document.querySelector(menu), focused: box.matches(':focus-within'), moving: box.getAnimations().length + b.getAnimations().length, theme: document.documentElement.dataset.theme };
        }, plus, MENU);
        return state.theme === theme && state.on === hover && state.menu === opened && (!opened || !state.focused) && !state.moving;
      }, 5000, `${where}, pointer on + ${hover}, menu open ${opened}, edge settled`);
      return state;
    };
    try {
      await ev((t) => {
        const root = document.documentElement, before = root.getAttribute('data-theme'), focus = document.activeElement;
        window.__restorePlus = () => { if (before === null) root.removeAttribute('data-theme'); else root.dataset.theme = before; document.activeElement?.blur(); focus?.focus(); };
        root.dataset.theme = t; focus?.blur();
      }, theme);
      await move(2, 400); const rest = await look(false, false);
      const at = await ev((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, plus);
      await move(...at); const lit = await look(true, false);
      precondition(`${where}: the pointer lights up the + and the unfocused box before the press`, !rest.focused && !lit.focused && colours.every((k) => rest[k] !== lit[k]), { rest, lit });
      await click(...at);
      const opened = await look(true, true), position = await read(plus);
      if (save) await shot('plus-menu.png');
      await key('Escape'); const after = await look(true, false);
      if (save) await shot('plus-after-escape.png');
      check(`${where}: with the pointer still on the +, the open menu rests the box and + and Escape lights both again`,
        colours.every((k) => opened[k] === rest[k] && after[k] === lit[k]), { rest, lit, opened, after });
      return position;
    } finally {
      if ((await read(plus)).menu) await key('Escape');
      await move(2, 400);
      await ev(() => { window.__restorePlus?.(); delete window.__restorePlus; });
    }
  };

  try {
    for (const theme of ['dark', 'light']) await pressAt('oracle-main-1280', PLUS, 1042, 760, theme);

    // Control: the held scene is the capture, the menu where it was measured.
    await size(1040, 760);
    await open(`${base}/gate/oracle-composer-menu`);
    await until(() => ev((s) => !!document.querySelector(s), MENU), 15000, 'the oracle-composer-menu scene');
    const held = await read(PLUS);
    check('control: at 1040 x 760 the held composer menu is at 103, its foot at 703.5', near(held.menu?.left, 103) && near(held.menu?.bottom, 703.5), held);

    const wide = await pressAt('oracle-main-1600', PLUS, 1600, 900);
    precondition('at 1600 x 900 the + sits well right of the rail edge (the composer centred)', !!wide.plus && wide.plus.left > 150, wide);
    check('at 1600 x 900 press +: the menu\'s left is the +\'s left minus 9 and its foot 4 above it', over(wide), wide);

    const viewerPlus = `.viewer ${PLUS}`;
    const viewer = await pressAt('oracle-picture-viewer', viewerPlus, 1040, 760);
    precondition('at 1040 x 760 the picture viewer\'s + sits right of the rail edge (its message box centred)', !!viewer.plus && viewer.plus.left > 150, viewer);
    check('in the picture viewer at 1040 x 760 press its +: the menu\'s left is that +\'s left minus 9 and its foot 4 above it', over(viewer), viewer);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
