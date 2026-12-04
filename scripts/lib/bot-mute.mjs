// One bot's desktop alerts switched off in its Activity tab (Notifications > Desktop alerts for
// this bot; chat/mute.ts) raise no notification for its turn ends, while another bot's still do.
// `main`'s page is open, `first` and `second` in the background; a stub Notification (granted) and
// a stub document.hasFocus (false) go in after each load. Control first: `second` ends a turn with
// its alerts on, one notification. Then `second`'s page, its switch on by default, pressed off; a
// reload keeps it off. Then `second` ends a turn: none (its line is read again, so the turn end
// was seen); `first` ends one: one, titled `first`.
export async function botMute({ check, precondition, ev, open, base, until, wait, live, flip, stub, click, tileOf, main, first, second }) {
  const kept = [first, second].map((b) => stub.rowsBy.get(b.session));
  const SWITCH = '.set-switch[aria-label="Desktop alerts for this bot"]';
  const onMain = async () => {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(800);
    const at = await tileOf(main);
    if (at) await click(...at);
    await until(async () => (await live()).header === main, 10000, `${main}'s page`).catch(() => {});
    await wait(800);
    await ev(() => {
      window.__notes = [];
      document.hasFocus = () => false;
      class Note {
        constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null }); }
        close() {}
      }
      Note.permission = 'granted';
      Note.requestPermission = () => Promise.resolve('granted');
      Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
    });
    return (await live()).header;
  };
  const notes = () => ev(() => window.__notes ?? null);
  const reads = (b) => stub.rowReads.filter((r) => r.id === b.session).length;
  const endTurn = async (bot, words) => {
    const rows = stub.rowsBy.get(bot.session);
    stub.rowsBy.set(bot.session, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role: 'assistant', source_markdown: words }]);
    const r0 = reads(bot);
    flip(bot.session, 'working');
    await until(async () => (await live()).tiles.some((t) => t.startsWith(`${bot.name}, Working`)), 5000, `${bot.name}'s Working`).catch(() => {});
    flip(bot.session, 'idle');
    await until(async () => reads(bot) > r0, 5000, `${bot.name}'s line read again`).catch(() => {});
    await wait(500);
    return reads(bot) - r0;
  };

  // Control: alerts on, the other bot's turn end raises one.
  const h0 = await onMain();
  precondition(`${main}'s page is open with ${first.name} and ${second.name} in the rail`, h0 === main && !!(await tileOf(first.name)) && !!(await tileOf(second.name)), { header: h0 });
  const onRead = await endTurn(second, 'Heard with alerts on.');
  const on = { reads: onRead, notes: await notes() };
  check(`control: with ${second.name}'s desktop alerts on, ${main} open without focus, ${second.name}'s background turn end raises one notification titled ${second.name}`,
    on.reads === 1 && on.notes?.length === 1 && on.notes[0].title === second.name, on);

  // Its Activity tab: the switch, on by default; a press turns it off and keeps it in this browser.
  await open(`${base}/?bot=${second.id}`);
  await until(async () => (await live()).header === second.name, 15000, `${second.name}'s page`).catch(() => {});
  await until(() => ev((s) => !!document.querySelector(s), SWITCH), 5000, 'the Desktop alerts switch').catch(() => {});
  const before = await ev((s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null, SWITCH);
  await ev((s) => document.querySelector(s)?.click(), SWITCH);
  await wait(300);
  const after = { before, now: await ev((s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null, SWITCH), kept: await ev(() => localStorage.getItem('barkbot.mutedBots')) };
  check(`${second.name}'s Activity shows Desktop alerts for this bot on by default, and a press turns it off and keeps ${second.name}'s id in this browser`,
    before === 'true' && after.now === 'false' && JSON.parse(after.kept ?? '[]').includes(second.id), after);

  // After a reload: the muted bot's turn end raises none, the other one's still does.
  const h1 = await onMain();
  const mutedRead = await endTurn(second, 'Heard with alerts off.');
  const firstRead = await endTurn(first, 'Ada is done.');
  const off = { header: h1, mutedRead, firstRead, notes: await notes() };
  check(`with alerts off for ${second.name} (kept over a reload), its background turn end raises no notification while ${first.name}'s raises one titled ${first.name}`,
    h1 === main && mutedRead === 1 && firstRead === 1 && off.notes?.length === 1 && off.notes[0].title === first.name, off);

  await ev(() => localStorage.removeItem('barkbot.mutedBots'));
  [first, second].forEach((b, i) => stub.rowsBy.set(b.session, kept[i]));
}
