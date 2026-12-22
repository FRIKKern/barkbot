// The composer's + menu opens over the + pressed (overlays/Menus.tsx usePlusAnchor): its left 9 left
// of the +, its foot 4 above it. Before, its left was the rail edge plus 15.5 (103.5) at any width, so
// at 1600 wide, where the centred composer puts the + near 212, and in the picture viewer, whose
// centred message box puts its + near 292 even at 1040, the menu opened far left of its button.
// Control: the held scene (/gate/oracle-composer-menu, 1040 x 760) has it at 103, 9 left of the + where 1.11.1 has it (112; both 0.5 more on 1.3.0), and at the captured 703.5.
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

  try {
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
