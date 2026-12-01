// Under 600 the rail folds behind a round Bots button at the header's left (styles/phone.css,
// Shell.tsx railOpen): at 390x800 the rail is off screen and the transcript spans the window; a
// press on Bots draws the rail at x 0, and a tile press opens that bot and folds the rail again.
// Before, a phone gave 88 of its 390 to the rail. Control: at 1040 no Bots button is drawn and the
// rail sits at x 0, 88 wide. `show(n)` loads the live page with n bots: the Main Bot, "Bot 0", …
export async function railPhone({ check, precondition, ev, click, wait, until, page, show }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { x: r.x, right: r.right, width: r.width, y: r.y, height: r.height } : null; };
    const rail = document.querySelector('aside.rail'), bots = document.querySelector('.bots-button');
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === 'Bot 0');
    return {
      w: innerWidth, rail: box(rail), railShown: rail ? getComputedStyle(rail).visibility === 'visible' : null,
      transcript: box(document.querySelector('.transcript')),
      bots: bots && getComputedStyle(bots).display !== 'none' ? box(bots) : null, expanded: bots?.getAttribute('aria-expanded') ?? null,
      tile: box(tile), current: document.querySelector('.rail [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    };
  });
  const near = (a, b) => typeof a === 'number' && Math.abs(a - b) <= 0.5;
  const mid = (b) => [b.x + b.width / 2, b.y + b.height / 2];

  try {
    await size(1040, 800);
    await show(3);
    const wide = await look();
    precondition('the live page shows three bots at 1040', wide.w === 1040 && !!wide.rail, wide);
    check('control: at 1040 no Bots button is drawn and the rail is at x 0, 88 wide', wide.bots === null && near(wide.rail.x, 0) && near(wide.rail.width, 88) && wide.railShown, wide);

    await size(390, 800);
    await show(3);
    await wait(300);
    const phone = await look();
    precondition('the live page shows at 390 with the Bots button', phone.w === 390 && !!phone.bots, phone);
    check('at 390x800 the rail is off screen and the transcript spans the window', phone.rail.right <= 0.5 && !phone.railShown && near(phone.transcript?.x, 0) && near(phone.transcript?.width, 390) && phone.expanded === 'false', phone);

    await click(...mid(phone.bots));
    await until(async () => (await look()).railShown, 3000, 'the rail to open').catch(() => {});
    await wait(350);
    const opened = await look();
    check('a press on Bots draws the rail at x 0, 88 wide, over the conversation, and says it is open', opened.railShown && near(opened.rail.x, 0) && near(opened.rail.width, 88) && opened.expanded === 'true' && near(opened.transcript?.width, 390), opened);

    precondition('the open rail has a Bot 0 tile', !!opened.tile, opened);
    await click(...mid(opened.tile));
    await until(async () => (await look()).current?.startsWith('Bot 0'), 10000, 'Bot 0 to open').catch(() => {});
    await wait(400);
    const picked = await look();
    check('a press on the Bot 0 tile opens Bot 0 and folds the rail off screen again', picked.current?.startsWith('Bot 0') && !picked.railShown && picked.rail.right <= 0.5 && picked.expanded === 'false', picked);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
