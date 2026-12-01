// A preference answer that is not that key's prefs answer (200 {}, or one for another key) is a
// failed read (bots.ts read), as readListed already treats it. Before, read() took {value} from
// whatever came back, so a {} for today's bot name read as unset: the move-in saved the Main Bot as
// BarkBot over the person's own name. The stand-in's `readAs` answers the legacy key's read oddly.
// After the rule the store is as it found it: the Main Bot moved in as `restore`.
export async function prefsShape({ check, stub, freshStore, showing, alertLine, since, KEY, ids, main, restore }) {
  for (const how of ['empty', 'otherKey']) {
    freshStore({ name: 'Ada' }); stub.readAs.set('barkbot.bot', how);
    const w0 = stub.writes.length;
    let s = await showing('BarkBot');
    const odd = { header: s.header, alert: await alertLine(), writes: since(w0).map((w) => `${w.method} ${w.key}`), record: stub.prefs.get(KEY) ?? null };
    stub.readAs.clear();
    s = await showing('Ada');
    check(`with a legacy name Ada and its read answered ${how === 'empty' ? '200 {}' : 'for another key'}, a first load writes no Main Bot record and shows the could-not-read line; once the read answers, the Main Bot is saved as Ada`,
      odd.header === 'BarkBot' && odd.record === null && !odd.writes.some((w) => w.endsWith(KEY)) && /could not be read/.test(odd.alert ?? '') && s.header === 'Ada' && stub.prefs.get(KEY)?.name === 'Ada' && ids().join() === main,
      { odd, header: s.header, record: stub.prefs.get(KEY) ?? null, ids: ids() });
  }
  stub.readAs.clear(); freshStore({ name: restore }); await showing(restore);
}
