// A rename whose record is removed after it read it makes a record of the name alone (Barkpark's set
// creates a missing key), which setBotField removes again (app/src/server/bots.ts). When that
// clean-up DELETE fails, the rename still says the name is not kept, never Barkpark's own error,
// and the half record left behind is not shown after a reload (it fails `trusted`).
export async function renameCleanup({ check, ev, open, live, until, wait, stub, base, freshStore, host, rec, HOST_ID }) {
  const WEN = 'ae1f2a3b-4c5d-4e6f-8a7b-8c9d0e1f2a3b', KEY = `barkbot.bot.${WEN}`;
  stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [WEN] });
  stub.prefs.set(KEY, rec('Wen', HOST_ID, null));
  await open(`${base}/?bot=${WEN}`); await until(async () => (await live()).header === 'Wen', 15000, "Wen's page").catch(() => {}); await wait(500);
  const w0 = stub.writes.length;
  stub.goneBeforeWrite = KEY; stub.fail.set(`DELETE ${KEY}`, 500);
  const said = await ev(async (id) => { const m = await import('/src/chat/api.ts'); return m.renameBot({ data: { id, name: 'Wen Gone' } }).then((v) => ({ v }), (e) => ({ e: String(e?.message ?? e) })); }, WEN);
  stub.goneBeforeWrite = null; stub.fail.delete(`DELETE ${KEY}`);
  const deletes = stub.writes.slice(w0).filter((w) => w.method === 'DELETE' && w.key === KEY).map((w) => w.failed);
  const half = stub.prefs.get(KEY) ?? null;
  await open(`${base}/?bot=${WEN}`); await wait(3000);
  const after = await live();
  const d = { said, deletes, half, header: after.header, tiles: after.tiles };
  check("a rename that lands on a removed record whose clean-up DELETE answers 500 shows the not-kept line, not the stand-in's error, and no half record is shown after a reload (control: the DELETE was sent and failed, and the half record is still there)",
    typeof said.e === 'string' && /not kept/.test(said.e) && !/stand-in|internal/.test(said.e) && JSON.stringify(deletes) === JSON.stringify([true]) &&
    half?.name === 'Wen Gone' && Object.keys(half).length === 1 && after.header !== 'Wen Gone' && !(after.tiles ?? []).some((t) => /Wen Gone/.test(t)), d);
  stub.prefs.delete(KEY); freshStore();
}
