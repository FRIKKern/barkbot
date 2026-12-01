// Create new Bot names the computer the bot will run on (app/src/components/overlays/NewBotDialog.tsx
// `computerName`, `computer`): a quiet line above Create reads 'Runs on BarkBot Mac', and while the
// page's check finds that computer unreachable it adds ', unreachable now: messages wait until it is
// back'. Creating still works then. Before, the dialog never named it, so a bot made while the
// computer was off was written to and stayed silent with no hint why. Run beside quietStream, on the
// live page with the stand-in host online and no dialog open.
export async function createComputer({ check, precondition, ev, stub, host, until, wait, key, openDialog, typeName, press, dialog }) {
  const line = () => ev(() => document.querySelector('.dialog.new-bot .new-bot-computer')?.textContent ?? null);
  const ON = 'Runs on BarkBot Mac', OFF = 'Runs on BarkBot Mac, unreachable now: messages wait until it is back';
  stub.hosts = host(true);
  await openDialog();
  await until(async () => (await line()) === ON, 10000, 'the computer line').catch(() => {});
  const online = { open: await dialog(), line: await line() };
  precondition('Create new Bot is open on the live page with its computer online', online.open, online);
  check("with the stand-in host online, Create new Bot reads 'Runs on BarkBot Mac' above Create, and no more", online.line === ON, online);

  stub.hosts = host(false);
  await until(async () => (await line()) === OFF, 12000, 'the page to notice the computer is gone').catch(() => {});
  const offline = await line();
  check("with it offline, the open dialog's line adds 'unreachable now: messages wait until it is back'", offline === OFF, { offline });

  const named = () => [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === 'Moss').map(([k]) => k.slice('barkbot.bot.'.length));
  await typeName('Moss'); await press('Create');
  await until(async () => !(await dialog()), 10000, 'Create Moss to land').catch(() => {});
  await wait(300);
  const made = { closed: !(await dialog()), ids: named(), listed: (stub.prefs.get('barkbot.bots')?.ids ?? []).filter((id) => named().includes(id)) };
  check('with the computer unreachable, Create still makes the bot: one record named Moss, on the list, and the dialog closes', made.closed && made.ids.length === 1 && made.listed.length === 1, made);

  // Control: the line drops the warning once the computer is back.
  stub.hosts = host(true);
  await openDialog();
  await until(async () => (await line()) === ON, 12000, 'the computer back').catch(() => {});
  const back = await line();
  await key('Escape'); await wait(200);
  check("control: with the computer back, the line reads 'Runs on BarkBot Mac' again", back === ON, { back });
}
