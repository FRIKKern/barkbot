// Reset in the avatar editor gives a bot its original picture back: the Main Bot the Labrador, a made bot the plain
// face. Before, it saved a new look, a blue hex, over whatever the bot had. `made` and `main` get a look on their
// records first, `other` is a bot nobody touches. For each: Reset empties shape and colour on its own record, the
// tile, pill and panel show the original picture, Undo brings the look back and saves it, and after Reset a fresh load
// still shows the original and the editor opens with nothing to undo. No other bot's record is written or changed.
// Control: the look is there before Reset, and Reset on a bot with no look writes nothing.
// What a place draws is read, never its size: the pointer is on the picture, so it may be turning.
const LOOK = { shape: 'heart', colour: 'Orange' };

export async function avatarReset({ check, precondition, ev, open, base, until, wait, click, stub, made, main, other }) {
  const keyOf = (id) => `barkbot.bot.${id}`;
  const found = [made.id, main.id, other].map((id) => [keyOf(id), stub.prefs.get(keyOf(id))]);
  const looks = (from) => stub.writes.slice(from).filter((w) => w.key.startsWith('barkbot.bot.') && ['shape', 'colour'].some((f) => w.body?.field === f || w.body?.value?.[f] !== undefined)).map((w) => ({ key: w.key, method: w.method, field: w.body.field, item: w.body.item }));
  const pictures = () => ev(() => Object.fromEntries(Object.entries({ tile: ".rail .rail-tile[aria-current='page']", pill: '.bot-pill', panel: '.who-face' }).map(([k, sel]) => {
    const el = document.querySelector(sel), shape = el?.querySelector('svg.face-looks');
    return [k, !el ? null : shape ? shape.getAttribute('data-shape') : el.querySelector('.face-main svg.mark') ? 'labrador' : el.querySelector('.face, svg.face-picture') ? 'plain' : null];
  })));
  const all = (p, what) => Object.values(p).every((x) => x === what);
  const face = () => ev(() => { const r = document.querySelector('.who-face')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  const press = async (label) => { await ev((l) => document.querySelector(`.overlay[data-overlay='edit-avatar'] [aria-label="${l}"]`)?.click(), label); };
  const RESET = 'Reset character to default', UNDO = 'Undo last avatar change';
  const load = async (bot) => {
    await open(`${base}/?bot=${bot.id}`);
    await until(async () => (await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent)) === bot.name && !!(await face()), 15000, `${bot.name}'s page`).catch(() => {});
    await wait(300); await click(...(await face()));
    await until(() => ev(() => !!document.querySelector('.avatar-editor')), 5000, 'the editor').catch(() => {});
    return ev((undo) => ({ editor: !!document.querySelector('.avatar-editor'), undo: !!document.querySelector(`.avatar-editor [aria-label="${undo}"]`) }), UNDO);
  };
  const saved = async (from, n) => { await until(() => looks(from).length >= n, 5000, 'the saves').catch(() => {}); await wait(400); return looks(from); };
  const isStep = (writes, bot, shape, colour) => JSON.stringify([...writes].sort((a, b) => a.field.localeCompare(b.field))) === JSON.stringify([['colour', colour], ['shape', shape]].map(([field, item]) => ({ key: keyOf(bot.id), method: 'PATCH', field, item })));
  try {
    for (const bot of [made, main]) stub.prefs.set(keyOf(bot.id), { ...stub.prefs.get(keyOf(bot.id)), ...LOOK });
    for (const [bot, original] of [[made, 'plain'], [main, 'labrador']]) {
      const others = () => JSON.stringify([made.id, main.id, other].filter((id) => id !== bot.id).map((id) => stub.prefs.get(keyOf(id))));
      const rest = others();
      const opened = await load(bot), before = await pictures();
      precondition(`${bot.name}'s editor is open on its orange heart, with nothing to undo`, opened.editor && !opened.undo && all(before, 'heart'), { opened, before });

      const w0 = stub.writes.length;
      await press(RESET);
      const cleared = await saved(w0, 2), reset = await pictures();
      check(`Reset empties ${bot.name}'s shape and colour on its own record and shows its original picture (${original}) on the tile, the pill and the panel`, all(reset, original) && isStep(cleared, bot, '', ''), { reset, cleared });

      const w1 = stub.writes.length;
      await press(UNDO);
      const put = await saved(w1, 2), undone = await pictures();
      check(`Undo brings ${bot.name}'s orange heart back and saves it`, all(undone, 'heart') && isStep(put, bot, LOOK.shape, LOOK.colour), { undone, put });

      const w2 = stub.writes.length;
      await press(RESET); await saved(w2, 2);
      const again = await load(bot), loaded = await pictures(), w3 = stub.writes.length;
      await press(RESET); await wait(500);
      check(`after a fresh load ${bot.name} still has its original picture, there is nothing to undo, and one more Reset writes nothing`, again.editor && !again.undo && all(loaded, original) && looks(w3).length === 0, { again, loaded, more: looks(w3) });
      check(`no other bot was written or changed by ${bot.name}'s Reset and Undo`, others() === rest && looks(w0).length === 6 && looks(w0).every((w) => w.key === keyOf(bot.id)), { rest, now: others(), writes: looks(w0) });
    }
  } finally {
    for (const [key, value] of found) { if (value === undefined) stub.prefs.delete(key); else stub.prefs.set(key, value); }
    await open(`${base}/?bot=${made.id}`).catch(() => {}); // a fresh page, the editor closed
  }
}
