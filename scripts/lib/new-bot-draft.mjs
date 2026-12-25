// Create new Bot keeps a half-made bot (app/src/components/overlays/NewBotDialog.tsx draft): what was
// typed and picked before Escape comes back on the next open, and after a reload with the words that go with it
// (chat/new-bot-draft.ts); a Create that lands clears it, a reload too. Before, every open started empty,
// and a reload lost the half-made bot. Run beside enterCreates, whose Enter just made a bot, so the first
// open here is empty, on looks no bot has (freshLooks), not on star and Red.
export async function newBotDraft({ check, precondition, ev, stub, until, wait, key, openDialog, typeName, press, dialog }) {
  // The words that go with it are not shown in the dialog: they are set and read where the browser keeps the half-made bot.
  const setFirst = (t) => ev((v) => { const k = 'barkbot.draft.:new-bot', d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...d, first: v })); }, t);
  const firstNow = () => ev(() => JSON.parse(localStorage.getItem('barkbot.draft.:new-bot') ?? 'null')?.first ?? null);
  // A reload as a person makes one; the page is read again once React owns it.
  const reload = async () => {
    await ev(() => { setTimeout(() => location.reload(), 0); }).catch(() => {});
    await wait(500);
    await until(() => ev(() => document.readyState === 'complete' && Object.keys(document.querySelector('.app') ?? {}).some((k) => k.startsWith('__reactFiber$'))), 30000, 'the reload').catch(() => {});
    await wait(500);
  };
  const looks = () => ev(() => ({ open: !!document.querySelector('.dialog.new-bot'), name: document.querySelector('.new-bot-name')?.value ?? null, shape: document.querySelector('.shape-btn[aria-pressed="true"]')?.getAttribute('aria-label') ?? null, colour: document.querySelector('.swatch[aria-pressed="true"]')?.getAttribute('aria-label') ?? null }));
  const empty = (l) => l.open && l.name === '' && !!l.shape && !!l.colour && `${l.shape} ${l.colour}` !== 'star character shape Red character color';
  await openDialog();
  const first = await looks();
  precondition('Create new Bot opens empty, not on star and Red, after a made bot', empty(first), first);
  await typeName('Robo'); await press('star character shape'); await press('Red character color'); await wait(100);
  const picked = await looks();
  await key('Escape'); await wait(200);
  const closed = !(await dialog());
  await openDialog();
  const kept = await looks();
  await key('Escape'); await wait(200);
  await setFirst('Say hi to the team');
  await reload();
  await openDialog();
  const reloaded = { ...(await looks()), first: await firstNow() };
  // The name alone goes on: without the words, a reload, and the Create below leaves none in Robo's Prompt.
  await key('Escape'); await wait(200);
  await setFirst(''); await reload();
  await openDialog();
  const w = stub.writes.length;
  await press('Create');
  await until(async () => !(await dialog()), 10000, 'Create to make Robo').catch(() => {}); await wait(300);
  const made = { open: await dialog(), robo: stub.writes.slice(w).filter((x) => x.method === 'PUT' && x.key.startsWith('barkbot.bot.')).map((x) => stub.prefs.get(x.key)).map((r) => r && `${r.name} ${r.shape} ${r.colour}`) };
  await openDialog();
  const after = await looks();
  await key('Escape'); await wait(200);
  await reload();
  await openDialog();
  const madeReload = { ...(await looks()), first: await firstNow() };
  await key('Escape'); await wait(200);
  check("typing Robo, picking star and Red and keeping words with it, then Escape and a reload, opens Create new Bot holding Robo, star and Red, and the words are still kept; once Robo is made, a reload opens it empty",
    reloaded.name === 'Robo' && reloaded.shape === 'star character shape' && reloaded.colour === 'Red character color' && reloaded.first === 'Say hi to the team' && empty(madeReload) && madeReload.first === null, { reloaded, madeReload });
  check("typing Robo and picking star and Red, then Escape and New Bot again, opens Create new Bot holding Robo, star and Red; after a Create the next open is empty, and not on star and Red, which Robo now has",
    picked.name === 'Robo' && picked.shape === 'star character shape' && picked.colour === 'Red character color' && closed && JSON.stringify(kept) === JSON.stringify(picked) && !made.open && made.robo.length === 1 && empty(after), { first, picked, closed, kept, made, after });
}
