// Create new Bot names a clash (app/src/components/overlays/NewBotDialog.tsx `names`): a typed name
// that a bot in the rail already has (trimmed, case aside) shows 'You already have a bot named Ada'
// under the field, and Create stays on, as two bots may share a name. Before, nothing said so.
// Read on the live page with Ada and Bea in the rail; the page is opened again after, so no draft stays.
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
  // Measure the live warning with a single long word, leaving the bot and the draft alone.
  const fit = await ev(() => {
    const line = document.querySelector('.dialog.new-bot .new-bot-same'), body = line?.closest('.dialog-body');
    if (!body) return null;
    const suffix = document.createTextNode('NorthernRegionQuarterlyPlanningAndDeliveryForOperationsApril'.repeat(2));
    line.append(suffix);
    try { return { line: line.scrollWidth - line.clientWidth, body: body.scrollWidth - body.clientWidth }; }
    finally { suffix.remove(); }
  });
  check('a long name in the duplicate warning fits without scrolling New Bot sideways', fit?.line === 0 && fit.body === 0, fit);
  await typeName('Ada2');
  const ada2 = await state();
  check("typing ada in Create new Bot with Ada in the rail shows 'You already have a bot named Ada' and Create stays enabled; typing Ada2 removes it",
    ada.line === 'You already have a bot named Ada' && ada.create === false && ada.open && ada2.name === 'Ada2' && ada2.line === null && ada2.create === false, { ada, ada2 });
  await key('Escape'); await wait(200);
  await open(`${base}/?bot=${id}`);
}
