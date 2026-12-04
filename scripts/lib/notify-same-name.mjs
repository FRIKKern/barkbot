// Two bots that share a name each keep their own desktop notification (chat/notify.ts tags by the
// bot's id). Before, the tag was the name, so a second 'Ada' ending her turn replaced the first
// Ada's notification. `second`'s record is renamed to `first`'s name; `main`'s page is open; a stub
// Notification (granted) records each title and tag, and a stub document.hasFocus says no focus.
// Both bots end a turn in the background: two notifications, both titled with the shared name, with
// different tags. Control: a second reply from `first` comes with the same tag as its first one.
// A click on each opens its own bot.
export async function notifySameName({ check, precondition, ev, open, base, until, wait, live, flip, stub, click, tileOf, main, first, second }) {
  const keptRec = stub.prefs.get(`barkbot.bot.${second.id}`);
  const keptRows = [first, second].map((b) => stub.rowsBy.get(b.session));
  stub.prefs.set(`barkbot.bot.${second.id}`, { ...keptRec, name: first.name });

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(800);
  const at = await tileOf(main);
  if (at) await click(...at);
  await until(async () => (await live()).header === main, 10000, `${main}'s page`).catch(() => {});
  await wait(800);
  const page = await live();
  const named = page.tiles.filter((t) => t.split(', ')[0] === first.name).length;
  precondition(`${main}'s page is open and two tiles are named ${first.name}`, page.header === main && named === 2, { header: page.header, tiles: page.tiles });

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
  const notes = () => ev(() => window.__notes ?? []);
  const endTurn = async (bot, words) => {
    const rows = stub.rowsBy.get(bot.session);
    stub.rowsBy.set(bot.session, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: words }]);
    const n0 = (await notes()).length;
    flip(bot.session, 'working');
    await until(async () => (await live()).tiles.includes(`${first.name}, Working`), 5000, `${bot.id} Working`).catch(() => {});
    flip(bot.session, 'idle');
    await until(async () => (await notes()).length > n0, 5000, `a notification for ${words}`).catch(() => {});
    await wait(300);
  };

  await endTurn(first, 'First is done.');
  await endTurn(second, 'Second is done.');
  await endTurn(first, 'First again.');
  const n = await notes();
  const s = { header: (await live()).header, notes: n };
  check(`with ${second.name} renamed ${first.name} and ${main}'s page open without focus, both end a turn: two notifications titled ${first.name}, with different tags`,
    s.header === main && n.length === 3 && n[0].title === first.name && n[1].title === first.name && n[0].body === 'First is done.' && n[1].body === 'Second is done.' && !!n[0].tag && !!n[1].tag && n[0].tag !== n[1].tag, s);
  check(`control: a second reply from the first ${first.name} comes with the same tag as its first, so it replaces it`,
    n.length === 3 && n[2].body === 'First again.' && !!n[2].tag && n[2].tag === n[0].tag && n[2].tag !== n[1].tag, s);

  // A click on each opens its own bot.
  const clickOn = async (i, bot) => {
    await ev((i) => window.__noteObjs?.[i]?.onclick?.(), i);
    await until(async () => (await ev(() => new URLSearchParams(location.search).get('bot'))) === bot.id, 10000, `${bot.id}'s page`).catch(() => {});
    await wait(300);
    return { header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')) };
  };
  const one = await clickOn(1, second);
  const two = await clickOn(2, first);
  check(`a click on each ${first.name} notification opens its own bot`,
    one.bot === second.id && one.header === first.name && two.bot === first.id && two.header === first.name, { one, two });

  stub.prefs.set(`barkbot.bot.${second.id}`, keptRec);
  [first, second].forEach((b, i) => stub.rowsBy.set(b.session, keptRows[i]));
}
