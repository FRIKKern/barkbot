// A file link whose id is not 64 lower-case hex (a thumbnail URL cut by a paste, a typo) answers
// 400 'bad id' in one of our own conversations. The own-conversation check comes first, as at
// every door (own-session.mjs): in a stranger's conversation a malformed id, a cut one and a
// well-formed one all answer 404, so the answer never says whose conversation it is.
// Run inside the stand-in's open conversation (behaviour.mjs, beside ownSessionDoors).

export async function fileBadId({ check, base, session, noteId }) {
  const STRANGER = '00000000-0000-4000-8000-000000000791'; // in no record, on no computer of ours
  const hit = async (u) => {
    try { const r = await fetch(`${base}${u}`, { headers: { accept: '*/*' } }); return { status: r.status, text: (await r.text()).slice(0, 200) }; }
    catch (e) { return { status: 0, text: String(e).slice(0, 200) }; }
  };
  const own = { xyz: await hit(`/api/chat/${session}/attachments/xyz`), cut: await hit(`/api/chat/${session}/attachments/${noteId.slice(0, 40)}`) };
  check("a file link whose id is xyz (or a cut one) in our own conversation answers 400 'bad id'", Object.values(own).every((x) => x.status === 400 && x.text === 'bad id'), { own });
  const stranger = { xyz: await hit(`/api/chat/${STRANGER}/attachments/xyz`), cut: await hit(`/api/chat/${STRANGER}/attachments/${noteId.slice(0, 40)}`), good: await hit(`/api/chat/${STRANGER}/attachments/${noteId}`) };
  check("in a stranger's conversation a malformed, cut or well-formed file id all answer 404: the session check comes first", Object.values(stranger).every((x) => x.status === 404), { stranger });
}
