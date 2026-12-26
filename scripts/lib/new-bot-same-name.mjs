// Create new Bot names a clash (app/src/components/overlays/NewBotDialog.tsx `names`): a typed name
// that a bot in the rail already has (trimmed, case aside) shows 'You already have a bot named Ada'
// under the field, and Create stays on, as two bots may share a name. Before, nothing said so.
// Read on the live page with Ada and Bea in the rail; the page is opened again after, so no draft stays.
// On a small phone, 375 x 667 with an iPhone's keyboard played by hand (chat/above-keyboard.ts) so that 90 to 390 is seen, the line
// is seen whole over Cancel and Create, with the field: as it comes, and where it was there before the keyboard.
// BARKBOT_SHOTS=<folder> also saves iphone-same-name-played.png there: this browser, never an iPhone.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function newBotSameName({ check, precondition, ev, open, base, until, wait, click, key, page, id }) {
  const dialog = () => ev(() => !!document.querySelector('.dialog.new-bot'));
  const state = () => ev(() => ({
    open: !!document.querySelector('.dialog.new-bot'),
    name: document.querySelector('.new-bot-name')?.value ?? null,
    line: document.querySelector('.dialog.new-bot .new-bot-same')?.textContent.trim() ?? null,
    create: [...document.querySelectorAll('.dialog.new-bot button')].find((b) => b.textContent.trim() === 'Create')?.disabled ?? null,
  }));
  const typeName = async (t) => { await ev(() => { const i = document.querySelector('.new-bot-name'); i.focus(); i.select(); }); await page.send('Input.insertText', { text: t }); await wait(100); };

  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev(() => !!document.querySelector('button[aria-label="New Bot"]'))), 15000, 'the New Bot button').catch(() => {});
  await wait(300);
  const at = await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  await until(dialog, 5000, 'the New Bot dialog').catch(() => {});
  const first = await state();
  precondition('Create new Bot is open on the live page with no clash line', first.open && first.line === null, first);

  await typeName('Zed');
  const zed = await state();
  check('control: typing Zed, a name no bot has, shows no already-have line and Create is enabled', zed.name === 'Zed' && zed.line === null && zed.create === false, zed);
  await typeName('  ada ');
  const ada = await state();
  await typeName('Ada2');
  const ada2 = await state();
  check("typing ada in Create new Bot with Ada in the rail shows 'You already have a bot named Ada' and Create stays enabled; typing Ada2 removes it",
    ada.line === 'You already have a bot named Ada' && ada.create === false && ada.open && ada2.name === 'Ada2' && ada2.line === null && ada2.create === false, { ada, ada2 });

  const keyboard = (up) => ev((up) => {
    const view = window.visualViewport;
    window.GestureEvent = class {};
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
    if (up) document.querySelector('.new-bot-name').focus();
    for (const [k, value] of [['height', 300], ['pageTop', 90], ['offsetTop', 90], ['scale', 1]]) { if (up) Object.defineProperty(view, k, { configurable: true, value }); else delete view[k]; }
    view.dispatchEvent(new Event('resize'));
  }, up);
  const seen = () => ev(() => {
    const room = document.querySelector('.dialog.new-bot .dialog-body').getBoundingClientRect();
    const of = (s) => {
      const e = document.querySelector(s), r = e?.getBoundingClientRect();
      if (!r) return null;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), whole: r.top >= room.top - 0.5 && r.bottom <= room.bottom + 0.5 && r.bottom <= 390 && !!hit && e.contains(hit) };
    };
    return { wide: innerWidth, on: document.documentElement.hasAttribute('data-keyboard'), room: [Math.round(room.top), Math.round(room.bottom)], field: of('.new-bot-name'), line: of('.new-bot-same') };
  });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 0, mobile: false });
    await until(() => ev(() => innerWidth === 375), 3000, 'the phone size').catch(() => {});
    await wait(300);
    await keyboard(true); await wait(200);
    const before = await seen();
    precondition('on a small phone with the keyboard up Create new Bot is open, its field in sight and no line under it', before.wide === 375 && before.on && !!before.field?.whole && before.line === null, before);
    await typeName('ada'); await wait(100);
    const came = await seen();
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'iphone-same-name-played.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check("on a small phone with the keyboard up, typing ada: 'You already have a bot named Ada' is seen whole over Cancel and Create, and so is the field", came.on && !!came.line?.whole && !!came.field?.whole, { before, came });
    await keyboard(false); await wait(200);
    const down = await seen();
    await keyboard(true); await wait(200);
    const again = await seen();
    check('the keyboard put away and up again: the line is seen whole, and so is the field', !down.on && again.on && !!again.line?.whole && !!again.field?.whole, { down, again });
    await typeName('Ada2');
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
  await key('Escape'); await wait(200);
  await open(`${base}/?bot=${id}`);
}
