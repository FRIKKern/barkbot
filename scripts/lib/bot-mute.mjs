// A bot's desktop alerts can be turned off on its Activity tab (Notifications: 'Desktop alerts for
// this bot', components/Alerts.tsx; chat/mute.ts), and that bot then raises no notification for a
// turn it ends in the background, while every other bot's still do. Before, every bot's every reply
// alerted while away. `first` and `second` both have conversations; a stub Notification (granted)
// and a stub document.hasFocus (false) go in after each load, as other-bot-notify.mjs does. Kept
// per bot in this browser: the switch reads off again after a reload, and on for the other bot.
// Control: with `second`'s alerts back on, the same background turn end raises one.
const LABEL = 'Desktop alerts for this bot';

export async function botMute({ check, precondition, ev, open, base, until, wait, live, flip, stub, first, second }) {
  const sw = () => ev((l) => document.querySelector(`aside.details .tabpanel [role=switch][aria-label="${l}"]`)?.getAttribute('aria-checked') ?? null, LABEL);
  const press = () => ev((l) => document.querySelector(`aside.details .tabpanel [role=switch][aria-label="${l}"]`)?.click(), LABEL);
  const stubs = () => ev(() => {
    window.__notes = [];
    document.hasFocus = () => false;
    class Note { constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); } close() {} }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });
  const notes = () => ev(() => window.__notes ?? null);
  const page = async (bot) => {
    await open(`${base}/?bot=${bot.id}`);
    await until(async () => (await live()).header === bot.name && (await sw()) !== null, 15000, `${bot.name}'s page with its Notifications card`).catch(() => {});
    await wait(1500);
  };
  const kept = new Map([first, second].map((b) => [b.session, stub.rowsBy.get(b.session)]));
  for (const b of [first, second]) if (!kept.get(b.session)?.length) stub.rowsBy.set(b.session, [{ seq: 1, role: 'user', source_markdown: 'hello' }, { seq: 2, role: 'assistant', source_markdown: 'hi' }]);
  const reads = (b) => stub.rowReads.filter((r) => r.id === b.session).length;
  // `bot`, not open, works and then ends its turn with a new stored reply; answers its line's reads.
  const endTurn = async (bot, words) => {
    const rows = stub.rowsBy.get(bot.session);
    stub.rowsBy.set(bot.session, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: words }]);
    const r0 = reads(bot);
    flip(bot.session, 'working');
    await until(async () => (await live()).tiles.includes(`${bot.name}, Working`), 5000, `${bot.name}'s Working`).catch(() => {});
    flip(bot.session, 'idle');
    await until(async () => reads(bot) > r0, 5000, `${bot.name}'s line read again`).catch(() => {});
    await wait(500);
    return reads(bot) - r0;
  };

  // Off on `second`'s Activity; a reload keeps it off.
  await page(second);
  const before = await sw();
  precondition(`${second.name}'s Activity shows '${LABEL}', on by default`, before === 'true', { before });
  await press();
  await until(async () => (await sw()) === 'false', 3000, 'the switch off').catch(() => {});
  const pressed = await sw();
  await page(second);
  const reloaded = await sw();
  check(`a press turns ${second.name}'s '${LABEL}' off, and it reads off after a reload`, pressed === 'false' && reloaded === 'false', { pressed, reloaded });

  // `first`'s stays on; `second`, muted, ends a turn in the background: no notification.
  await page(first);
  const firstOn = await sw();
  await stubs();
  const mutedReads = await endTurn(second, 'Done while muted.');
  const muted = { firstOn, reads: mutedReads, notes: await notes() };
  check(`with alerts off for ${second.name}, ${first.name}'s switch reads on, and ${second.name}'s background turn end (its line read once) raises no notification`,
    firstOn === 'true' && muted.reads === 1 && Array.isArray(muted.notes) && muted.notes.length === 0, muted);

  // From `second`'s page, `first` (alerts on) ends a turn in the background: one, titled with its name.
  await page(second);
  await stubs();
  const otherReads = await endTurn(first, 'Done and told.');
  const other = { reads: otherReads, notes: await notes() };
  check(`with ${second.name} muted, ${first.name}'s background turn end still raises one notification titled ${first.name}`,
    other.reads === 1 && other.notes?.length === 1 && other.notes[0].title === first.name, other);

  // Control: `second`'s alerts back on; the same background turn end raises one.
  await press();
  await until(async () => (await sw()) === 'true', 3000, 'the switch on').catch(() => {});
  await page(first);
  await stubs();
  const onReads = await endTurn(second, 'Done and heard.');
  const on = { reads: onReads, notes: await notes() };
  check(`control: with ${second.name}'s alerts back on, its background turn end raises one notification titled ${second.name}`,
    on.reads === 1 && on.notes?.length === 1 && on.notes[0].title === second.name, on);
  for (const [s, rows] of kept) if (rows) stub.rowsBy.set(s, rows); else stub.rowsBy.delete(s);
}
