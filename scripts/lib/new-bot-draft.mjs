// Create new Bot keeps a half-made bot (app/src/components/overlays/NewBotDialog.tsx draft): what was
// typed and picked before Escape comes back on the next open, for the page's life; a Create that
// lands clears it. Before, every open started empty. Run beside enterCreates, whose Enter just made a
// bot, so the first open here is empty, on looks no bot has (freshLooks), not on star and Red.
export async function newBotDraft({ check, precondition, ev, stub, until, wait, key, openDialog, typeName, press, dialog }) {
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
  const w = stub.writes.length;
  await press('Create');
  await until(async () => !(await dialog()), 10000, 'Create to make Robo').catch(() => {}); await wait(300);
  const made = { open: await dialog(), robo: stub.writes.slice(w).filter((x) => x.method === 'PUT' && x.key.startsWith('barkbot.bot.')).map((x) => stub.prefs.get(x.key)).map((r) => r && `${r.name} ${r.shape} ${r.colour}`) };
  await openDialog();
  const after = await looks();
  await key('Escape'); await wait(200);
  check("typing Robo and picking star and Red, then Escape and New Bot again, opens Create new Bot holding Robo, star and Red; after a Create the next open is empty, and not on star and Red, which Robo now has",
    picked.name === 'Robo' && picked.shape === 'star character shape' && picked.colour === 'Red character color' && closed && JSON.stringify(kept) === JSON.stringify(picked) && !made.open && made.robo.length === 1 && empty(after), { first, picked, closed, kept, made, after });
}
