// A file link whose id is not 64 lower-case hex (a thumbnail URL cut by a paste, a typo) answers
// 400 'bad id' at once, for any conversation id, before the own-conversation check asks Barkpark
// for the token, the computers or the conversation. A well-formed id in a stranger's conversation
// still answers 404, as every door does (own-session.mjs).
// Run inside the stand-in's open conversation (behaviour.mjs, beside ownSessionDoors).

export async function fileBadId({ check, base, stub, session, noteId }) {
  const STRANGER = '00000000-0000-4000-8000-000000000791'; // in no record, on no computer of ours
  const hit = async (u) => {
    try { const r = await fetch(`${base}${u}`, { headers: { accept: '*/*' } }); return { status: r.status, text: (await r.text()).slice(0, 200) }; }
    catch (e) { return { status: 0, text: String(e).slice(0, 200) }; }
  };
  const reads = () => ({ token: stub.tokenReads, hosts: stub.hostReads, shown: stub.shown.length, full: stub.fullReads.length, rows: stub.rowReads.length });
  const r0 = reads();
  const bad = { own: await hit(`/api/chat/${session}/attachments/xyz`), stranger: await hit(`/api/chat/${STRANGER}/attachments/xyz`), cut: await hit(`/api/chat/${STRANGER}/attachments/${noteId.slice(0, 40)}`) };
  const r1 = reads();
  check("a file link whose id is xyz (or a cut one) answers 400 'bad id' in our conversation and a stranger's, with no stand-in read (token, computers, conversation counters unchanged)", Object.values(bad).every((x) => x.status === 400 && x.text === 'bad id') && JSON.stringify(r0) === JSON.stringify(r1), { bad, r0, r1 });
  const good = await hit(`/api/chat/${STRANGER}/attachments/${noteId}`);
  check('control: a well-formed file id in a stranger\'s conversation still answers 404', good.status === 404, { good });
}
