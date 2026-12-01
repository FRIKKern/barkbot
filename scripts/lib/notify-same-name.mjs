// Two bots that share a name each keep their own desktop notification (app/src/chat/notify.ts tags
// by the bot's id). Before, the tag was the name, so a second 'Ada' ending its turn replaced the
// first Ada's notification and the person never heard the first one ended. `second`'s record is
// renamed `first.name`; the Main Bot's page is open; a stub Notification (granted, a new note closes
// an open one of the same tag, as a browser does) and a window without focus go in after the load.
// Both end a turn: two open notes, different tags, and a click on each opens its own bot. Control:
// a second reply from `first` replaces its first note (same tag).
export async function notifySameName({ check, precondition, ev, open, base, until, wait, live, flip, stub, first, second }) {
  const stubs = () => ev(() => {
    window.__notes = [];
    window.__noteObjs = [];
    document.hasFocus = () => false;
    class Note {
      constructor(title, o = {}) {
        for (const r of window.__notes) if (o.tag && r.tag === o.tag) r.closed = true;
        this.rec = { title, body: o.body ?? null, tag: o.tag ?? null, closed: false };
        window.__notes.push(this.rec);
        window.__noteObjs.push(this);
      }
      close() { this.rec.closed = true; }
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });
  const notes = () => ev(() => window.__notes ?? null);
  const reads = (sid) => stub.rowReads.filter((r) => r.id === sid).length;
  const endTurn = async (sid, words) => {
    const rows = stub.rowsBy.get(sid);
    stub.rowsBy.set(sid, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: words }]);
    const r0 = reads(sid);
    flip(sid, 'working');
    await until(async () => (await live()).tiles.some((t) => t === `${first.name}, Working`), 5000, `${first.name}'s Working`).catch(() => {});
    flip(sid, 'idle');
    await until(async () => reads(sid) > r0, 5000, 'the line read again').catch(() => {});
    await wait(500);
  };
  const clickNote = async (i) => {
    await ev((i) => window.__noteObjs?.[i]?.onclick?.(), i);
    await wait(300);
    return ev(() => new URLSearchParams(location.search).get('bot'));
  };

  const keptRec = stub.prefs.get(`barkbot.bot.${second.id}`);
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  const mainId = (stub.prefs.get('barkbot.bots')?.ids ?? []).find((id) => id !== first.id && id !== second.id);
  const mainName = mainId ? stub.prefs.get(`barkbot.bot.${mainId}`)?.name : undefined;
  stub.prefs.set(`barkbot.bot.${second.id}`, { ...keptRec, name: first.name });
  await open(`${base}/?bot=${mainId}`);
  await until(async () => (await live()).header === mainName, 15000, "the Main Bot's page").catch(() => {});
  await wait(1500);
  const start = await live();
  precondition(`the Main Bot's page is open and two tiles are named ${first.name}`,
    !!mainName && start.header === mainName && start.tiles.filter((t) => t.split(', ')[0] === first.name).length === 2, { mainId, mainName, start });

  await stubs();
  await endTurn(first.session, 'The first task is done.');
  await endTurn(second.session, 'The second task is done.');
  const both = await notes();
  const openNotes = (both ?? []).filter((n) => !n.closed);
  check(`with ${second.name}'s record renamed ${first.name} and the window without focus, both ${first.name}s end a turn: two notifications stay open, with different tags`,
    openNotes.length === 2 && openNotes.every((n) => n.title === first.name) && openNotes[0].tag !== openNotes[1].tag
      && openNotes.some((n) => n.body === 'The first task is done.') && openNotes.some((n) => n.body === 'The second task is done.'), { notes: both });

  // Control: a second reply from the first bot replaces its own first note (same tag).
  await endTurn(first.session, 'The first task, again.');
  const again = await notes();
  const mine = (again ?? []).filter((n) => n.body === 'The first task is done.' || n.body === 'The first task, again.');
  check(`control: a second reply from the first ${first.name} replaces its first notification (same tag); the other ${first.name}'s stays open`,
    mine.length === 2 && mine[0].tag === mine[1].tag && mine[0].closed && !mine[1].closed
      && (again ?? []).some((n) => n.body === 'The second task is done.' && !n.closed), { notes: again });

  // A click on each open one opens its own bot (notes: 1 the second's, 2 the first's newer one).
  const firstBot = await clickNote(2);
  const secondBot = await clickNote(1);
  check(`a click on each ${first.name} notification opens its own bot`, firstBot === first.id && secondBot === second.id, { firstBot, secondBot });

  stub.prefs.set(`barkbot.bot.${second.id}`, keptRec);
  stub.rowsBy.set(first.session, keptA);
  stub.rowsBy.set(second.session, keptB);
}
