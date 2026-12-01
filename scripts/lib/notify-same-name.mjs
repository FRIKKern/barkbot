// Two bots that share a name (the rail allows it) each keep their own desktop notification: the tag
// is the bot's id (chat/notify.ts), not its name. Before, both were tagged `barkbot:Ada`, so the
// second Ada's reply replaced the first's and the first one's end went unheard. `second`'s record is
// renamed to `first`'s name, then the Main Bot's page is opened; a stub Notification (granted) and a
// stub document.hasFocus (false) go in after the page loads. Both bots end a turn: two notifications,
// both titled with the shared name, with different tags; a click on each opens its own bot. Control:
// a second reply from `first` carries the tag of its first (the browser replaces one with the other).
export async function notifySameName({ check, precondition, ev, open, base, until, wait, live, flip, stub, click, tileOf, main, first, second }) {
  const key = `barkbot.bot.${second.id}`, record = stub.prefs.get(key);
  const keptRows = [first, second].map((b) => stub.rowsBy.get(b.session));
  stub.prefs.set(key, { ...record, name: first.name });
  const reads = (sid) => stub.rowReads.filter((r) => r.id === sid).length;
  const endTurn = async (bot, words) => {
    const rows = stub.rowsBy.get(bot.session);
    stub.rowsBy.set(bot.session, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: words }]);
    const r0 = reads(bot.session);
    flip(bot.session, 'working');
    await until(async () => (await live()).tiles.includes(`${first.name}, Working`), 5000, `${bot.id}'s Working`).catch(() => {});
    flip(bot.session, 'idle');
    await until(async () => reads(bot.session) > r0, 5000, `${bot.id}'s line read again`).catch(() => {});
    await wait(500);
  };
  const notes = () => ev(() => window.__notes ?? null);
  const clickNote = async (i, id) => {
    await ev((i) => window.__noteObjs?.[i]?.onclick?.(), i);
    await until(async () => (await ev(() => new URLSearchParams(location.search).get('bot'))) === id, 10000, `${id}'s page`).catch(() => {});
    await wait(300);
    return ev(() => new URLSearchParams(location.search).get('bot'));
  };

  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await tileOf(main)), 15000, `${first.name}'s page`).catch(() => {});
    const at = await tileOf(main);
    if (at) await click(...at);
    await until(async () => (await live()).header === main, 10000, `${main}'s page`).catch(() => {});
    await wait(1000);
    const tiles = (await live()).tiles;
    precondition(`${main}'s page is open, two tiles are named ${first.name}, and both have a conversation`,
      (await live()).header === main && tiles.filter((t) => t.split(', ')[0] === first.name).length === 2 && keptRows.every((r) => Array.isArray(r) && r.length > 0), { header: (await live()).header, tiles });

    await ev(() => {
      window.__notes = [];
      window.__noteObjs = [];
      document.hasFocus = () => false;
      class Note {
        constructor(title, o = {}) {
          this.rec = { title, body: o.body ?? null, tag: o.tag ?? null };
          window.__notes.push(this.rec);
          window.__noteObjs.push(this);
        }
        close() {}
      }
      Note.permission = 'granted';
      Note.requestPermission = () => Promise.resolve('granted');
      Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
    });

    await endTurn(first, 'The first one is done.');
    await endTurn(second, 'The second one is done.');
    const two = await notes();
    check(`with ${main} open and no window focus, both bots named ${first.name} ending a turn show two notifications titled ${first.name}, with different tags`,
      two?.length === 2 && two.every((n) => n.title === first.name) && two[0].body === 'The first one is done.' && two[1].body === 'The second one is done.' && !!two[0].tag && !!two[1].tag && two[0].tag !== two[1].tag, two);

    // Control: a newer reply from one bot carries its own earlier tag, so it replaces that one.
    await endTurn(first, 'The first one again.');
    const three = await notes();
    check(`control: a second reply from the first ${first.name} carries the tag of its first notification`,
      three?.length === 3 && three[2].body === 'The first one again.' && three[2].tag === three[0].tag && three[2].tag !== three[1].tag, three);

    const toSecond = await clickNote(1, second.id);
    const toFirst = await clickNote(2, first.id);
    check(`a click on each ${first.name} notification opens its own bot`, toSecond === second.id && toFirst === first.id, { toSecond, toFirst });
  } finally {
    stub.prefs.set(key, record);
    [first, second].forEach((b, i) => stub.rowsBy.set(b.session, keptRows[i]));
  }
}
