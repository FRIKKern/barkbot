// A bot that is not open ending its turn in the background raises its own desktop notification
// (routes/index.tsx's turn-end preview read; chat/notify.ts). Before, only the open bot's replies
// notified, so a long task left on another bot ended silently. `first` is open; a stub Notification
// (granted) and a stub document.hasFocus go in after the page loads. `second` gains a stored reply,
// then the fleet stream says working, then idle. Control first: the window focused, a new reply,
// no notification. Then the window without focus: one, titled with `second`'s name over the reply's
// words; a click on it opens `second`. Its preview reads (any ?since= that asks for rows) are counted at the stand-in.
export async function otherBotNotify({ check, precondition, ev, open, base, until, wait, live, flip, stub, first, second }) {
  const stubs = (focused) => ev((f) => {
    window.__notes = [];
    window.__focused = f;
    document.hasFocus = () => window.__focused;
    class Note {
      constructor(title, o = {}) {
        this.rec = { title, body: o.body ?? null, tag: o.tag ?? null };
        window.__notes.push(this.rec);
        (window.__noteObjs ??= []).push(this);
      }
      close() {}
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  }, focused);
  const notes = () => ev(() => window.__notes ?? null);
  const kept = stub.rowsBy.get(second.session);
  const reads = () => stub.rowReads.filter((r) => r.id === second.session).length;
  const endTurn = async (words) => {
    const rows = stub.rowsBy.get(second.session);
    stub.rowsBy.set(second.session, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: words }]);
    const r0 = reads();
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => reads() > r0, 5000, `${second.name}'s line read again`).catch(() => {});
    await wait(500);
    return reads() - r0;
  };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(1500);
  precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && Array.isArray(kept) && kept.length > 0, { header: (await live()).header });

  // Control: the window has focus; a new reply from the other bot shows no notification.
  await stubs(true);
  const seenReads = await endTurn('Seen while you were here.');
  const seen = { reads: seenReads, notes: await notes() };
  check(`control: with ${first.name} open and the window focused, ${second.name} working then idle with a new stored reply shows no notification`,
    seen.reads === 1 && Array.isArray(seen.notes) && seen.notes.length === 0, seen);

  // The window without focus (BarkBot behind another app): one, the other bot's name over its reply.
  await stubs(false);
  const awayReads = await endTurn('The **long** task is done.\nMore below.');
  const away = { reads: awayReads, header: (await live()).header, notes: await notes() };
  check(`with ${first.name} open and the window without focus, ${second.name} working then idle with a stored reply shows one notification titled ${second.name} over that reply's words`,
    away.reads === 1 && away.header === first.name && away.notes?.length === 1 && away.notes[0].title === second.name && away.notes[0].body === 'The long task is done. More below.', away);

  // A click on it opens the other bot.
  await ev(() => { const n = window.__noteObjs?.at(-1); n?.onclick?.(); });
  await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
  const picked = { header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')) };
  check(`a click on ${second.name}'s notification opens ${second.name}`, picked.header === second.name && picked.bot === second.id, picked);
  stub.rowsBy.set(second.session, kept);
}
