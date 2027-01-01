// A Create whose record write gets no answer (task-acd834992251353b; rev81 on #191). The write may
// have landed, so the dialog keeps that bot's id and its next Create finishes that same bot. Before,
// that Create minted a second id, and the first record stayed in Barkpark, never listed. The
// stand-in drops the write's answer (`dropPut`) once after the write lands, and once before.
// And a Create whose dialog is closed before it is answered: opened again, New Bot says so, and makes no second bot;
// and gone on to another bot instead, nobody is taken from there: the bot is in the rail, and a line says that it was made.
export async function createLost({ check, ev, stub, ids, live, until, wait, key, openDialog, typeName, press, failLine, dialog }) {
  const named = (n) => [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === n).map(([k]) => k.slice('barkbot.bot.'.length));
  const putIds = (w) => stub.writes.slice(w).filter((x) => x.method === 'PUT' && x.key.startsWith('barkbot.bot.')).map((x) => x.key.slice('barkbot.bot.'.length));
  for (const [when, name] of [['after', 'Lost'], ['before', 'Unsent']]) {
    const w = stub.writes.length;
    stub.dropPut = when;
    // The kept id adopts a landed record as first saved, so the name and looks stay as sent: the
    // looks the dialog opened on (freshLooks: one no bot in the rail has).
    const looks = () => ev(() => ({ name: document.querySelector('.new-bot-name')?.value, shape: document.querySelector('.shape-btn[aria-pressed="true"]')?.getAttribute('aria-label'), colour: document.querySelector('.swatch[aria-pressed="true"]')?.getAttribute('aria-label') }));
    await openDialog(); const opened = await looks(); await typeName(name); await press('Create');
    await until(async () => (await failLine()) !== null || !(await dialog()), 10000, `${name}'s first Create to answer`).catch(() => {}); await wait(300);
    const first = { line: await failLine(), open: await dialog(), records: named(name), listed: ids().filter((id) => named(name).includes(id)) };
    const sent = await looks();
    await typeName('X'); await press('star character shape'); await press('Red character color'); await wait(100);
    const tried = await looks();
    check(`with the line shown after a record write with no answer (${when === 'after' ? 'it landed' : 'it never landed'}), typing into Bot name and pressing a shape or colour change nothing`, sent.name === name && !!opened.shape && sent.shape === opened.shape && sent.colour === opened.colour && JSON.stringify(tried) === JSON.stringify(sent), { sent, tried });
    stub.dropPut = null;
    await press('Create');
    await until(async () => !(await dialog()), 10000, `${name}'s second Create`).catch(() => {});
    await until(async () => (await live()).header === name, 10000, `${name} to open`).catch(() => {}); await wait(300);
    const out = { first, puts: putIds(w), records: named(name), listed: ids().filter((id) => named(name).includes(id)), header: (await live()).header, open: await dialog() };
    if (out.open) { await key('Escape'); await wait(200); }
    const one = out.records.length === 1 ? out.records[0] : null;
    check(`a Create whose record write gets no answer (${when === 'after' ? 'the write landed' : 'it never landed'}): the dialog says the bot may already be saved and stays open; Create again finishes that same bot, one record, listed once and opened, none left off the list`,
      first.open && /may already be saved/.test(first.line ?? '') && !/not made/.test(first.line ?? '') && first.listed.length === 0 && one !== null && out.puts.length === 2 && out.puts.every((id) => id === one) && out.listed.join() === one && out.header === name && !out.open, out);
  }

  // The page's first call for this bot is held here until it is let go, so nothing hangs on how fast the machine is; a second call would go at once.
  const hold = (name) => ev((name) => {
    const real = (window.__fetch = window.fetch); window.__asked = 0; window.__letGo = null;
    window.fetch = (u, init) => {
      if (typeof init?.body !== 'string' || !init.body.includes(name)) return real(u, init);
      return window.__asked++ ? real(u, init) : new Promise((ok, no) => { window.__letGo = () => real(u, init).then(ok, no); });
    };
  }, name);
  await hold('Onyx');
  const how = () => ev(() => { const b = document.querySelector('.dialog.new-bot .pill.primary'); return b && { says: b.textContent.trim(), off: b.disabled, name: document.querySelector('.new-bot-name').value }; });
  await openDialog(); await typeName('Onyx'); await press('Create');
  await until(async () => (await how())?.says === 'Creating…', 3000, 'Create to be on its way').catch(() => {});
  const sent = { ...(await how()), asked: await ev(() => window.__asked) };
  await key('Escape'); await until(async () => !(await dialog()), 3000, 'New Bot to close').catch(() => {});
  const closed = !(await dialog());
  await openDialog();
  const again = await how();
  await press(again?.says ?? 'Create'); await wait(200);
  const asked = await ev(() => { window.__letGo?.(); window.fetch = window.__fetch; return window.__asked; });
  await until(async () => (await live()).header === 'Onyx' && named('Onyx').some((id) => ids().includes(id)) && !(await dialog()), 10000, 'Onyx to open').catch(() => {}); await wait(300);
  const twice = { sent, closed, again, asked, records: named('Onyx').length, listed: ids().filter((id) => named('Onyx').includes(id)).length, header: (await live()).header, open: await dialog() };
  if (twice.open) { await key('Escape'); await wait(200); }
  check('New Bot closed with Escape while it creates, and opened again: it still says Creating…, a press there asks for no second bot, and the one bot opens with the dialog gone (control: the first press was on its way, unanswered)',
    sent.says === 'Creating…' && sent.asked === 1 && closed && again?.says === 'Creating…' && again.off && again.name === 'Onyx' && asked === 1 && twice.records === 1 && twice.listed === 1 && twice.header === 'Onyx' && !twice.open, twice);

  // Gone on to another bot instead (Lost, made above), and in its message box as the answer comes. Before, the page and the focus were taken to the new bot.
  await hold('Quill');
  await openDialog(); await typeName('Quill'); await press('Create');
  await until(async () => (await how())?.says === 'Creating…', 3000, 'Create to be on its way').catch(() => {});
  await key('Escape'); await until(async () => !(await dialog()), 3000, 'New Bot to close').catch(() => {});
  const pick = (name) => ev((name) => { [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name)?.click(); }, name);
  // The placeholder is the open bot's own page's; the header names a picked bot before its page is up.
  const at = () => ev(() => ({ bot: new URLSearchParams(location.search).get('bot'), focus: !!document.activeElement?.matches('.convo > .composer-wrap .prompt'), inRail:[...document.querySelectorAll('.rail-list .rail-tile')].filter((t) => t.getAttribute('aria-label').split(', ')[0] === 'Quill').length, line: document.querySelector('.convo .chat-note[role=status]')?.textContent.replace(/[\u2068\u2069]/g, '') ?? null, reach: !document.querySelector('.convo .chat-note')?.closest('[inert]') }));
  const lost = named('Lost')[0];
  await pick('Lost');
  await until(async () => (await live()).placeholder === 'Message Lost', 10000, "Lost's page").catch(() => {});
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.focus());
  const seen = async () => ({ ...(await live()), ...(await at()), made: named('Quill').length });
  const before = await seen();
  await ev(() => { window.__letGo?.(); window.fetch = window.__fetch; });
  await until(async () => { const s = await at(); return !!s.line || s.bot !== lost; }, 10000, 'the word that Quill was made').catch(() => {}); await wait(500);
  const after = await seen();
  await pick('Quill');
  // The box says Message Quill while its page still loads. The page itself comes after, and shuts a New Bot opened before it.
  const drawn = (id) => ev((id) => !!document.querySelector(`.convo [role=log][data-bot-id="${id}"]`), id);
  await until(async () => (await live()).placeholder === 'Message Quill' && (await drawn(named('Quill')[0])), 10000, "Quill's page").catch(() => {}); await wait(300);
  const opened = await seen();
  check('New Bot closed while it creates, and another bot picked before the answer: that bot stays open with the focus in its message box, the new one is in the rail once and a line there says it was made; its tile opens it, and the line is gone (control: before the answer it was not made, not in the rail, and nothing was said)',
    before.placeholder === 'Message Lost' && before.bot === lost && before.focus && before.made === 0 && before.inRail === 0 && before.line === null &&
    after.placeholder === 'Message Lost' && after.bot === lost && after.focus && after.made === 1 && after.inRail === 1 && /^“Quill” was made\./.test(after.line ?? '') && after.reach &&
    opened.placeholder === 'Message Quill' && opened.bot === named('Quill')[0] && opened.inRail === 1 && opened.line === null, { before, after, opened });

  // The live page replaces its whole window on a bot change, even if the old dialog's close handler does nothing.
  await hold('Maple');
  await openDialog(); await typeName('Maple'); await press('Create');
  await until(() => ev(() => !!window.__letGo), 3000, 'Maple to be on its way');
  await key('Escape'); await until(async () => !(await dialog()), 3000, 'New Bot to close');
  await ev(() => document.querySelector('button[aria-label="Connect apps"]').click());
  const inApps = () => ev(() => !!document.activeElement?.closest('.overlay .connect-apps'));
  await until(inApps, 3000, 'focus in Connect apps');
  const waiting = { bot: (await at()).bot, records: named('Maple').length, focus: await inApps() };
  await ev(() => { window.__letGo(); window.fetch = window.__fetch; });
  await until(async () => { const s = await at(); return !!s.line || s.bot !== waiting.bot; }, 10000, 'Maple to be announced or opened');
  const landed = { ...(await at()), apps: await inApps(), listed: ids().filter((id) => named('Maple').includes(id)).length };
  if (landed.apps) await key('Escape');
  await until(() => ev(() => !document.querySelector('.overlay .connect-apps') && !document.querySelector('.transcript')?.closest('[inert]')), 3000, 'Connect apps to close');
  const back = await at();
  check('Opening Connect apps while Maple is being made keeps focus there until Escape, then Quill shows that Maple was made',
    waiting.focus && waiting.bot === named('Quill')[0] && waiting.records === 0 &&
    landed.apps && landed.bot === waiting.bot && landed.listed === 1 && back.bot === waiting.bot && back.reach && /^“Maple” was made\./.test(back.line ?? ''), { waiting, landed, back });
}
