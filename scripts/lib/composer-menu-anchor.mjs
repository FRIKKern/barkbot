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

export async function composerMenuAnchor({ check, precondition, ev, open, base, click, key, wait, until, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const read = (plus) => ev(([plus, menu]) => {
    const b = document.querySelector(plus)?.getBoundingClientRect();
    const m = document.querySelector(menu)?.getBoundingClientRect();
    return { plus: b ? { left: b.left, top: b.top } : null, menu: m ? { left: m.left, bottom: m.bottom } : null, width: innerWidth };
  }, [plus, MENU]);
  const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.5;
  const over = (s) => !!s.plus && !!s.menu && near(s.menu.left, s.plus.left - 9) && near(s.menu.bottom, s.plus.top - 4);
  // Opens the scene at that size, presses its + and reads the + and the menu, then closes the menu.
  const pressAt = async (scene, plus, width, height) => {
    await size(width, height);
    await open(`${base}/gate/${scene}`);
    await until(() => ev((s) => !!document.querySelector(s), plus), 15000, `the ${scene} scene`).catch(() => {});
    await wait(200);
    const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, plus);
    if (at) await click(...at);
    await until(async () => !!(await read(plus)).menu, 3000, 'the composer menu').catch(() => {});
    await wait(200);
    const got = await read(plus);
    await key('Escape'); await wait(200);
    return got;
  };

  const shot = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, name), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(300); }; // the edge takes 150 ms
  // The box's edge and the +'s icon and ground: with the pointer elsewhere, on the +, with the menu open, and after Escape.
  const looks = async (scene, plus, theme, name) => {
    await size(1042, 760);
    await open(`${base}/gate/${scene}`);
    await until(() => ev((s) => !!document.querySelector(s), plus), 15000, `the ${scene} scene`).catch(() => {});
    await ev((t) => { document.documentElement.dataset.theme = t; document.activeElement?.blur(); }, theme);
    const look = () => ev(([s, menu]) => {
      const b = document.querySelector(s), box = b.closest('.composer'), c = getComputedStyle(b);
      return { edge: getComputedStyle(box).borderTopColor, icon: c.color, ground: c.backgroundColor, on: b.matches(':hover'), typing: box.contains(document.activeElement) && document.activeElement !== b, menu: !!document.querySelector(menu) };
    }, [plus, MENU]);
    const at = await ev((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, plus);
    await move(2, 400); const rest = await look();
    await move(...at); const lit = await look();
    await click(...at);
    await until(async () => (await look()).menu, 3000, 'the composer menu').catch(() => {});
    await move(...at); const opened = await look(); if (name) await shot('plus-menu.png');
    await key('Escape'); await wait(300); const after = await look(); if (name) await shot('plus-after-escape.png');
    return { rest, lit, open: opened, after };
  };
  const same = (a, b) => ['edge', 'icon', 'ground'].every((k) => a[k] === b[k]);
  const apart = (a, b) => ['edge', 'icon', 'ground'].every((k) => a[k] !== b[k]);

  try {
    for (const [where, scene, plus, theme] of [['in the conversation, dark', 'oracle-main-1280', PLUS, 'dark'], ['in the conversation, light', 'oracle-main-1280', PLUS, 'light'], ['in the picture viewer', 'oracle-picture-viewer', `.viewer ${PLUS}`, 'dark']]) {
      const s = await looks(scene, plus, theme, where.endsWith('dark') && plus === PLUS);
      precondition(`${where}: at rest no pointer, no menu and no caret; then the pointer on the +, which lights it and the box`, !s.rest.on && !s.rest.menu && !s.rest.typing && s.lit.on && apart(s.rest, s.lit), s);
      check(`${where}: with the + menu open the box and the + are as at rest, the pointer still on the +; after Escape both are bright again`, s.open.menu && s.open.on && same(s.open, s.rest) && !s.after.menu && s.after.on && same(s.after, s.lit), s);
    }

    // Control: the held scene is the capture, the menu where it was measured.
    await size(1040, 760);
    await open(`${base}/gate/oracle-composer-menu`);
    await until(() => ev((s) => !!document.querySelector(s), MENU), 15000, 'the oracle-composer-menu scene').catch(() => {});
    await wait(200);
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
