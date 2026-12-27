// Home's own save path for a rename (app/src/routes/index.tsx, `rename`), reached past the panel.
// Shell hands Home a rename only when no pick is loading (Shell.tsx `if (between) return`), so the
// panel can never ask Home to name another bot, and Home's own check (`id !== chat.botId`) was
// unreachable: removing it turned no rule red (task-42a9dd8ec9408de2, rev63's mutant #105 on #90).
// Here the page calls the handler Shell was given, as Shell would if its own check went, and the
// stand-in Barkpark counts what is written. The control call, for the open bot, shows the reach is live.
// It also holds three later rename rules: renameBot saves a name with spaces around it trimmed, as
// Create does (586e94c3fa); an older rename that fails after a newer one saved shows no not-saved line
// and the composer keeps the newer name (7b457c6ce8 over 47a5852e76; index.tsx numbers its renames, so
// only the newest one's failure is said); and a name typed into the Bot name field with spaces around it
// reads trimmed in the field after Enter, as the header does (38878d4).
// Any not-saved line for a name, in each wording it has had: 'The new name was not saved: …' (before
// Try again), '“X” was (still) not saved …' (a sure refusal) and '“X” may (still) not (have) be(en)
// saved …' (no answer or a network failure). scripts/rename-again.test.mjs proves it on each.
export const NOT_SAVED_LINE = /\bnot (?:have been |be )?saved\b/;
/** Whether the browser would ask before this page is left. */
const asksOf = (ev) => () => ev(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
export async function renameReach(o) {
  try { await rule(o); } finally {
    const { ev, page, stub } = o;
    stub.failHeld?.fail?.(); stub.failHeld = stub.slowSet = null;
    // Stopped halfway, it can still hold a name that is not saved. Then the page is left here, with yes to the question (as bot-description.mjs).
    if (await asksOf(ev)().catch(() => true)) {
      await page.send('Page.enable').catch(() => {}); // else the question is never told of
      let leaving = true;
      page.on('Page.javascriptDialogOpening', () => { if (leaving) page.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); });
      await page.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
      leaving = false;
    }
  }
}
async function rule({ check, ev, open, live, until, wait, stub, base, nameIn, freshStore, host, rec, HOST_ID, click, key, page }) {
  const asks = asksOf(ev);
  const UMA = '8c9d0e1f-2a3b-4c4d-8e5f-6a7b8c9d0e1f', VAL = '9d0e1f2a-3b4c-4d5e-9f6a-7b8c9d0e1f2a';
  stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [UMA, VAL] });
  stub.prefs.set(`barkbot.bot.${UMA}`, rec('Uma', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${VAL}`, rec('Val', HOST_ID, null));
  await open(`${base}/?bot=${UMA}`); await until(async () => (await live()).header === 'Uma', 15000, "Uma's page").catch(() => {}); await wait(500);
  // The rename handler Shell holds: the props of the component that draws `.app`, found up its fiber.
  const call = (id, n) => ev(([id, n]) => {
    const a = document.querySelector('.app');
    let f = a?.[Object.keys(a).find((k) => k.startsWith('__reactFiber$'))];
    while (f && typeof f.memoizedProps?.onRenameBot !== 'function') f = f.return;
    if (!f) return 'no handler';
    return Promise.resolve(f.memoizedProps.onRenameBot(id, n)).then(() => 'called', (e) => `threw ${e?.message ?? e}`);
  }, [id, n]);
  const nameOf = (id) => stub.prefs.get(`barkbot.bot.${id}`)?.name;
  const written = (w0, n) => stub.writes.slice(w0).filter((w) => nameIn(w) === n).map((w) => w.key.slice('barkbot.bot.'.length));
  // Asked to name Val while Uma's page is open: nothing is written, to either record.
  let w0 = stub.writes.length;
  const wrong = { call: await call(VAL, 'Wex') };
  await wait(1500);
  Object.assign(wrong, { wrote: written(w0, 'Wex'), uma: nameOf(UMA), val: nameOf(VAL), header: (await live()).header });
  // Control: the same call for the open bot renames it, once.
  w0 = stub.writes.length;
  const own = { call: await call(UMA, 'Ume') };
  await until(() => written(w0, 'Ume').length > 0, 5000, 'the rename').catch(() => {}); await wait(300);
  Object.assign(own, { wrote: written(w0, 'Ume'), uma: nameOf(UMA), val: nameOf(VAL) });
  check("Home's save path names only the open bot: asked, past the panel, to name another bot while one is open, it writes nothing to either record (control: the same call for the open bot writes once, to it)",
    wrong.call === 'called' && wrong.wrote.length === 0 && wrong.uma === 'Uma' && wrong.val === 'Val' && wrong.header === 'Uma' &&
    own.call === 'called' && JSON.stringify(own.wrote) === JSON.stringify([UMA]) && own.uma === 'Ume' && own.val === 'Val', { wrong, own });
  // renameBot itself trims, as Create does: a caller past Details, asked to name the open bot with
  // spaces around the name, saves it trimmed, so no record or rail tile holds the spaces.
  w0 = stub.writes.length;
  const spaced = await ev(async (id) => { const m = await import('/src/chat/api.ts'); return m.renameBot({ data: { id, name: '  Spaced Name  ' } }).then((v) => ({ v }), (e) => ({ e: String(e?.message ?? e) })); }, UMA);
  await until(() => stub.writes.length > w0, 5000, 'the spaced rename').catch(() => {}); await wait(300);
  Object.assign(spaced, { uma: nameOf(UMA), val: nameOf(VAL) });
  check("renameBot saves a name with spaces around it trimmed, as Create does: asked for '  Spaced Name  ' for the open bot, its record holds 'Spaced Name'",
    spaced.v?.name === 'Spaced Name' && spaced.uma === 'Spaced Name' && spaced.val === 'Val', { spaced });
  // Two renames in flight: the first one's write is held, the second saves, then the first fails.
  // Only the newest rename speaks for the name shown, so no not-saved line shows for the older one.
  stub.failHeld = { key: `barkbot.bot.${UMA}`, field: 'name' };
  await ev(([id]) => {
    const a = document.querySelector('.app');
    let f = a?.[Object.keys(a).find((k) => k.startsWith('__reactFiber$'))];
    while (f && typeof f.memoizedProps?.onRenameBot !== 'function') f = f.return;
    window.__olderRename = f ? Promise.resolve(f.memoizedProps.onRenameBot(id, 'Older')).then(() => 'called', (e) => `threw ${e?.message ?? e}`) : Promise.resolve('no handler');
  }, [UMA]);
  await until(() => !!stub.failHeld.fail, 5000, 'the older rename to be held').catch(() => {});
  const late = { held: !!stub.failHeld.fail, newer: await call(UMA, 'Newer') };
  await until(() => nameOf(UMA) === 'Newer', 5000, 'the newer rename').catch(() => {}); await wait(300);
  late.saved = nameOf(UMA);
  stub.failHeld.fail?.(); stub.failHeld = null;
  late.older = await ev(() => window.__olderRename); await wait(500);
  Object.assign(late, { line: await ev(() => document.querySelector('.chat-error')?.textContent ?? null), placeholder: (await live()).placeholder, uma: nameOf(UMA) });
  // The header pill follows only the panel's own names (Shell), never a call past it; the page's
  // composer follows the page's name, so it is what shows the newer name here.
  check("an older rename that fails after a newer one saved says nothing: no '“Older” may not have been saved' line (or any not-saved line) shows and the composer keeps the newer name (control: the older write was held, the newer one saved)",
    late.held && late.newer === 'called' && late.saved === 'Newer' && late.older === 'called' && !NOT_SAVED_LINE.test(late.line ?? '') && late.placeholder === 'Message Newer' && late.uma === 'Newer', { late });
  // Two quick names, and the older one lands last: Barkpark takes 'First Typed' and writes it 2 s later, over 'Last Typed', which was sent
  // meanwhile. Before, the older one was kept, with no line, and a reload showed it. The newer one waits for nothing: it is answered first.
  await until(() => written(w0, 'Newer').length > 1, 3000, "'Newer' to be sent once more, after 'Older' failed").catch(() => {}); await wait(100);
  stub.slowSet = { key: `barkbot.bot.${UMA}`, field: 'name', ms: 2000 };
  w0 = stub.writes.length;
  await ev(([id]) => {
    const a = document.querySelector('.app');
    let f = a?.[Object.keys(a).find((k) => k.startsWith('__reactFiber$'))];
    while (f && typeof f.memoizedProps?.onRenameBot !== 'function') f = f.return;
    window.__firstTyped = f ? Promise.resolve(f.memoizedProps.onRenameBot(id, 'First Typed')).then(() => 'called', (e) => `threw ${e?.message ?? e}`) : Promise.resolve('no handler');
  }, [UMA]);
  await until(() => !!stub.slowSet.taken, 5000, 'the first name to be taken').catch(() => {});
  const two = { taken: !!stub.slowSet.taken, last: await call(UMA, 'Last Typed'), waited: !!stub.slowSet.landed, saved: nameOf(UMA) };
  two.first = await ev(() => window.__firstTyped);
  two.landed = !!stub.slowSet.landed; stub.slowSet = null;
  await until(() => written(w0, 'Last Typed').length > 1 && nameOf(UMA) === 'Last Typed', 3000, 'the last name to be kept').catch(() => {}); await wait(200);
  Object.assign(two, { kept: nameOf(UMA), wrote: stub.writes.slice(w0).map((w) => nameIn(w)).filter(Boolean), line: await ev(() => document.querySelector('.chat-error')?.textContent ?? '') });
  check("two quick names, the older written after the newer: the last one typed is the one kept, with no line (control: the newer was answered and saved before the older landed)",
    two.taken && two.last === 'called' && !two.waited && two.saved === 'Last Typed' && two.first === 'called' && two.landed && two.kept === 'Last Typed' &&
    JSON.stringify(two.wrote) === JSON.stringify(['First Typed', 'Last Typed', 'Last Typed']) && !NOT_SAVED_LINE.test(two.line), { two });
  // Typed into the Bot name field with spaces around it, Enter saves the name trimmed and the field
  // then reads the trimmed name, as the header does (the field kept the spaces before).
  w0 = stub.writes.length;
  const at = await ev(() => { const r = document.querySelector('.who-name').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await click(...at); await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await page.send('Input.insertText', { text: '  Field Name  ' }); await wait(100); await key('Enter');
  await until(() => stub.writes.slice(w0).some((w) => nameIn(w) === 'Field Name'), 5000, 'the field rename').catch(() => {}); await wait(500);
  const typed = { wrote: written(w0, 'Field Name'), uma: nameOf(UMA), field: await ev(() => document.querySelector('.who-name')?.value ?? null), header: (await live()).header };
  check("a name typed into the Bot name field with spaces around it reads trimmed in the field after Enter, the same as the header (control: 'Field Name' was written to the open bot's record)",
    JSON.stringify(typed.wrote) === JSON.stringify([UMA]) && typed.uma === 'Field Name' && typed.field === 'Field Name' && typed.header === 'Field Name', { typed });
  // A name that stands in the field, with no Enter, when the page is left: the browser asks, and the name is on its way meanwhile.
  // Before, the page went and the name with it (chat/useNamesLeave.ts).
  await click(...at); await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await page.send('Input.insertText', { text: 'Not Entered' }); await wait(100);
  const inField = { before: nameOf(UMA), asked: await asks() };
  await until(async () => nameOf(UMA) === 'Not Entered' && !(await asks()), 5000, 'the name in the field to be saved').catch(() => {});
  Object.assign(inField, { after: nameOf(UMA), then: await asks() });
  check('a page left with a new name still in the Bot name field asks first, and the name is saved meanwhile; then it asks no more (control: the name was not saved before)',
    inField.before === 'Field Name' && inField.asked === true && inField.after === 'Not Entered' && inField.then === false, { inField });
  // Gone on to another bot before the answer: Uma's rename is held, Val is picked in the rail, and only then does it fail. Before, the
  // line went with Uma's page: nobody was told, and every tile went on saying a name that was not kept (chat/rename-again.ts renamers).
  const line = () => ev(() => { const e = document.querySelector('.chat-error'); return { text: e?.textContent ?? '', again: !!e?.querySelector('button.rename-again') }; });
  const pick = async (n) => {
    const to = await ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label')?.split(', ')[0] === n); if (!t) return null; t.scrollIntoView({ block: 'nearest' }); const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, n);
    if (to) await click(...to);
    await until(async () => (await live()).header === n, 10000, `${n}'s page`).catch(() => {});
  };
  const told = async () => { await until(async () => /Left Behind/.test((await line()).text), 5000, "the line of Uma's name").catch(() => {}); return { header: (await live()).header, ...(await line()) }; };
  stub.failHeld = { key: `barkbot.bot.${UMA}`, field: 'name' };
  await ev(([id]) => {
    const a = document.querySelector('.app');
    let f = a?.[Object.keys(a).find((k) => k.startsWith('__reactFiber$'))];
    while (f && typeof f.memoizedProps?.onRenameBot !== 'function') f = f.return;
    void f?.memoizedProps.onRenameBot(id, 'Left Behind');
  }, [UMA]);
  await until(() => !!stub.failHeld.fail, 5000, 'the rename to be held').catch(() => {});
  const left = { held: !!stub.failHeld.fail };
  await pick('Val');
  left.before = { header: (await live()).header, ...(await line()) }; // Val's page, and no answer yet: nothing is said
  const asked = { going: await asks() };
  stub.failHeld.fail?.(); stub.failHeld = null;
  left.val = await told();
  asked.told = await asks();
  await pick('Left Behind');
  left.uma = await told();
  w0 = stub.writes.length;
  await ev(() => { const b = document.querySelector('.chat-error button.rename-again'); b?.focus(); b?.click(); });
  await until(async () => nameOf(UMA) === 'Left Behind' && !NOT_SAVED_LINE.test((await line()).text), 5000, 'the Try again').catch(() => {});
  left.after = { ...(await line()), wrote: written(w0, 'Left Behind'), uma: nameOf(UMA), val: nameOf(VAL), box: await ev(() => !!document.activeElement?.matches('.convo > .composer-wrap .prompt')) };
  const says = (x) => /“Left Behind” may not have been saved, so a reload may show the old name: /.test(x.text) && x.again;
  check("a rename that fails after another bot was opened is told there, naming the name, and stands on its own bot's page with Try again when that is opened again; Try again saves it, to that bot only, the line goes and the focus is in the message box (control: before the answer Val's page said nothing)",
    left.held && left.before.header === 'Val' && !NOT_SAVED_LINE.test(left.before.text) && left.val.header === 'Val' && says(left.val) && left.uma.header === 'Left Behind' && says(left.uma) &&
    JSON.stringify(left.after.wrote) === JSON.stringify([UMA]) && left.after.uma === 'Left Behind' && left.after.val === 'Val' && !NOT_SAVED_LINE.test(left.after.text) && left.after.box, { left });
  asked.saved = await asks();
  check('leaving the page asks first while a name is on its way and while one is not saved, also from another bot (control: once Try again has saved it, it does not ask)',
    left.held && says(left.val) && asked.going === true && asked.told === true && asked.saved === false, { asked });
}
