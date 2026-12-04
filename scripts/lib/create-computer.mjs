// Create new Bot names the computer the bot will run on (the one Barkpark lists), in a quiet line
// above Create; while the page's check finds that computer unreachable, the line says so, and Create
// still makes the bot. Before this the dialog never named it, so a bot made on a stopped computer
// was written to with no hint why nothing answered.
export async function createComputer({ check, precondition, ev, stub, host, ids, until, wait, key, openDialog, typeName, press, dialog }) {
  const line = () => ev(() => document.querySelector('.dialog.new-bot .new-bot-computer')?.textContent ?? null);
  const card = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  const NAME = host(true)[0].name;
  stub.hosts = host(true);
  await until(async () => (await card()) !== 'Unreachable', 10000, 'the computer to read reachable').catch(() => {});
  await openDialog();
  await until(async () => (await line()) !== null, 5000, 'the computer line').catch(() => {});
  const on = await line();
  precondition('the New Bot dialog is open on the live page, its computer reachable', await dialog(), { on });
  check(`with the computer online Create new Bot reads Runs on ${NAME}, and nothing about unreachable`, on === `Runs on ${NAME}`, { on });

  // The computer goes: the page's check (every 5 s) finds it, and the open dialog's line says so.
  stub.hosts = host(false);
  await until(async () => /unreachable now/.test((await line()) ?? ''), 15000, 'the line to say unreachable').catch(() => {});
  const off = await line();
  check(`with the computer offline the line reads Runs on ${NAME}, unreachable now: messages wait until it is back`, off === `Runs on ${NAME}, unreachable now: messages wait until it is back`, { off, on });

  // Create still makes the bot while it is unreachable.
  const n = ids().length;
  await typeName('Moss'); await press('Create');
  await until(async () => !(await dialog()), 10000, 'Create to make Moss').catch(() => {}); await wait(300);
  const made = { open: await dialog(), listed: ids().length - n, moss: [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === 'Moss').length };
  check('Create with the computer unreachable still makes the bot and closes the dialog', !made.open && made.listed === 1 && made.moss === 1, made);
  if (made.open) { await key('Escape'); await wait(200); }

  stub.hosts = host(true);
  await until(async () => (await card()) !== 'Unreachable', 15000, 'the computer to come back').catch(() => {});
}
