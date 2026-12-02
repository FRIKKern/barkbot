// A bot name is 1 to 200 characters, counted on the name as saved: trimmed (app/src/server/bots.ts
// validName). Create and Rename save the trimmed name, so spaces around a 200-character name do not
// refuse it, and a 201-character name is refused whatever is around it. The New Bot and Bot name
// fields take no more than the server keeps (maxLength 200), so the three cannot drift apart unseen.
export async function nameLength({ check, ev, open, live, until, wait, stub, base, freshStore, host, rec, HOST_ID, openDialog, press }) {
  const NIA = '7b8c9d0e-1f2a-4b3c-8d4e-5f6a7b8c9d0e';
  const n200 = 'N'.repeat(200), n201 = 'N'.repeat(201);
  stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [NIA] }); stub.prefs.set(`barkbot.bot.${NIA}`, rec('Nia', HOST_ID, null));
  await open(`${base}/?bot=${NIA}`); await until(async () => (await live()).header === 'Nia', 15000, "Nia's page").catch(() => {}); await wait(500);
  const call = (which, arg) => ev(async ([which, arg]) => { const m = await import('/src/chat/api.ts'); return (which === 'create' ? m.createBot({ data: { name: arg.name } }) : m.renameBot({ data: arg })).then((v) => ({ v }), (e) => ({ e: String(e?.message ?? e) })); }, [which, arg]);
  const made = (name) => [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === name).length;
  // Create: 200 characters with a space on each side is made, saved trimmed; 201 is refused, nothing saved.
  const c200 = await call('create', { name: ` ${n200} ` }), c201 = await call('create', { name: ` ${n201} ` });
  const create = { ok: c200.v?.id ?? c200.e, saved: c200.v?.id ? stub.prefs.get(`barkbot.bot.${c200.v.id}`)?.name?.length : null, refused: c201.e ?? 'made', kept201: made(n201) + made(` ${n201} `) };
  check('Create takes a 200-character name with a space on each side and saves it trimmed (200 characters); a 201-character trimmed name is refused and nothing is saved',
    !!c200.v?.id && create.saved === 200 && !!c201.e && create.kept201 === 0, create);
  // Rename: the same two names for the open bot.
  const r200 = await call('rename', { id: NIA, name: ` ${n200} ` });
  await wait(300); const after200 = stub.prefs.get(`barkbot.bot.${NIA}`)?.name;
  const r201 = await call('rename', { id: NIA, name: ` ${n201} ` });
  await wait(300); const after201 = stub.prefs.get(`barkbot.bot.${NIA}`)?.name;
  const rename = { ok: r200.v?.name?.length ?? r200.e, saved: after200?.length, refused: r201.e ?? 'saved', kept: after201?.length };
  check('Rename takes a 200-character name with a space on each side and saves it trimmed (200 characters); a 201-character trimmed name is refused and the 200-character name stays',
    r200.v?.name === n200 && after200 === n200 && !!r201.e && after201 === n200, rename);
  // The two fields take no more than the 200 characters the server keeps.
  const botName = await ev(() => document.querySelector('.who-name')?.maxLength ?? null);
  await openDialog();
  const newBot = await ev(() => document.querySelector('.new-bot-name')?.maxLength ?? null);
  await press('Cancel');
  check('the Bot name field and the New Bot name field each take at most 200 characters (maxLength 200), as the server keeps', botName === 200 && newBot === 200, { botName, newBot });
}
