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
    const { ev, page, stub, leave } = o;
    stub.failHeld?.fail?.(); stub.failHeld = stub.slowSet = null;
    // Stopped halfway, it can still hold a name that is not saved. Then the page is left here, and its question answered yes: no fault (lib/left-dialog.mjs).
    if (await asksOf(ev)().catch(() => true)) await leave(() => page.send('Page.navigate', { url: 'about:blank' }), { asks: true }).catch(() => {});
  }
}
// Command and a digit, or Back, with the cursor still in the Bot name field. The field is taken away then and React says no blur, so
// the name went with it, with no word (Details.tsx BotName). Every name goes with its page's mark (the document's barkbot-account;
// server/account.ts), and is saved only when the server has the same one. Begins and ends on Uma's page with nothing unsaved. Every wait that
// runs out is a red. `asks` leaves the field, which saves, so it is asked only once the field is gone or left, or to leave it.
async function namesOnTheWayOut(o) {
  try { await wayOut(o); } finally { await o.ev(() => window.__started?.restore()).catch(() => {}); }
}
// Every name typed below, the longer first: a request is known by the first of them it carries.
const TYPED = ['By Digit', 'Dropped', 'By Enter', 'Told Of', 'Not The Same', 'Kept At Enter', 'Kept At Click', 'Kept At Reload', 'By Back And More', 'By Back'];
async function wayOut({ check, ev, until, stub, nameIn, click, key, page, leave, asks, nameOf, UMA, VAL }) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const named = (w0) => stub.writes.slice(w0).map((w) => [w.key.slice('barkbot.bot.'.length), nameIn(w)]).filter(([, n]) => n !== undefined);
  const said = (p) => p.then(() => true, (e) => e.message);
  // One list, kept in the page, of the presses (a digit or Back: 'press'; Enter; Try again) and of each request that carries a typed name, in
  // the order the page starts them. A key and a click are put there before the app hears them (the window's capture), Back as it is asked for
  // (goBack). So a request that began before a press stands before it, also one that Barkpark had not seen yet.
  // `hold`: the answers to reads that name this bot are kept back in the page once they are here, until `letGo`. The server has read by then, so
  // no bound of its own (READ_MS, 8 s) can end the hold. `reads` counts those that began, `held` the answers kept back. `swap`: [the page's mark, another], put in the requests with a name.
  const watch = () => ev((typed) => {
    window.__started?.restore();
    const real = window.fetch, list = [], waiting = [];
    const press = (e) => { if (e.metaKey && /^[1-9]$/.test(e.key)) list.push('press'); else if (e.key === 'Enter') list.push('Enter'); };
    const again = (e) => { if (e.target.closest?.('.rename-again')) list.push('Try again'); };
    const mine = window.__started = { list, reads: 0, held: 0, hold: null, swap: null,
      letGo: () => { mine.hold = null; waiting.splice(0).forEach((go) => go()); },
      restore: () => { mine.letGo(); window.fetch = real; window.removeEventListener('keydown', press, true); window.removeEventListener('click', again, true); delete window.__started; } };
    window.fetch = async (u, init) => {
      const name = typeof init?.body === 'string' && typed.find((n) => init.body.includes(n));
      if (name) list.push(name);
      const reads = !name && mine.hold && decodeURIComponent(String(u?.url ?? u)).includes(mine.hold);
      if (reads) mine.reads++;
      const answer = await real(u, name && mine.swap ? { ...init, body: init.body.replaceAll(...mine.swap) } : init);
      if (reads && mine.hold) { mine.held++; await new Promise((go) => waiting.push(go)); }
      return answer;
    };
    window.addEventListener('keydown', press, true);
    window.addEventListener('click', again, true);
  }, TYPED);
  const mark = () => ev(() => document.querySelector('meta[name=barkbot-account]')?.content ?? '');
  const reload = async () => {
    await ev(() => { window.__beforeReload = true; });
    await leave(() => page.send('Page.reload', {}));
    await until(() => ev(() => !window.__beforeReload && document.readyState === 'complete'), 30000, 'the reload');
    await at(UMA);
  };
  const started = () => ev(() => [...window.__started.list]);
  const goBack = () => ev(() => { window.__started.list.push('press'); history.back(); });
  const field = () => ev(() => {
    const f = document.querySelector('.who-name'), r = f.getBoundingClientRect();
    return { value: f.value, react: f[Object.keys(f).find((k) => k.startsWith('__reactProps$'))]?.value, on: document.activeElement === f, pressed: 'pressed' in f.dataset, readOnly: f.readOnly, at: [r.x + r.width / 2, r.y + r.height / 2],
      bot: new URLSearchParams(location.search).get('bot'), header: document.querySelector('.bot-pill [role=heading]')?.textContent };
  });
  // The bot's own page, live, and no longer the one before with its name over it: the field can be typed in.
  const at = (id) => until(async () => { const f = await field(); return f.bot === id && !f.readOnly && [f.value, f.react, f.header].every((n) => n === nameOf(id)); }, 15000, `the page of ${nameOf(id)}`);
  const quiet = () => until(async () => !(await asks()), 15000, 'every name to be answered');
  const digit = async (id) => {
    const i = await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].findIndex((x) => x.getAttribute('aria-label')?.split(', ')[0] === n), nameOf(id));
    if (i < 0 || i > 8) throw new Error(`no key for ${nameOf(id)}: ${i}`);
    const meta = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 }, d = { key: `${i + 1}`, code: `Digit${i + 1}`, windowsVirtualKeyCode: 49 + i };
    for (const [type, k, modifiers] of [['rawKeyDown', meta, 4], ['rawKeyDown', d, 4], ['keyUp', d, 4], ['keyUp', meta, 0]]) await page.send('Input.dispatchKeyEvent', { type, ...k, modifiers });
  };
  const holds = (text) => until(async () => { const f = await field(); return f.on && f.value === text && f.react === text; }, 15000, `the cursor in the field, which says ${JSON.stringify(text)}`);
  // Pressed again until the field answers: the server draws it before the page can (a reload).
  const cursor = async () => { await until(async () => { await click(...(await field()).at); const f = await field(); return f.on && f.pressed; }, 15000, 'the field to answer a press'); await holds(nameOf(UMA)); };
  const type = async (text) => {
    await cursor();
    await ev(() => document.querySelector('.who-name').select());
    if (text) await page.send('Input.insertText', { text }); else await key('Backspace');
    await holds(text);
  };
  // To Uma's page with every name answered, and from there both lists are counted from nothing.
  let w0 = 0;
  // The first load of a server may come before it knows its mark: then the page is loaded again.
  const from = async () => {
    await quiet();
    if ((await field()).bot !== UMA) await digit(UMA);
    await at(UMA);
    for (let i = 0; !(await mark()); i++) { if (i === 5) throw new Error('the page was loaded five times and has no mark'); await reload(); }
    await watch(); w0 = stub.writes.length;
  };
  // What stands right before a press: the text with the cursor in it, on Uma's page under her old name, that page's mark, and no request begun.
  const before = async () => ({ field: await field(), mark: await mark(), name: nameOf(UMA), started: await started(), wrote: named(w0) });
  const ready = (b, text) => !!b.mark && b.field.on && b.field.value === text && b.field.bot === UMA && b.field.header === b.name && b.name !== text && b.started.length === 0 && b.wrote.length === 0;

  await from();
  await type('By Digit');
  const digits = { before: await before() };
  await digit(VAL); await at(VAL); await quiet();
  Object.assign(digits, { started: await started(), wrote: named(w0), uma: nameOf(UMA), val: nameOf(VAL), field: await field() });
  check("a new name still in the Bot name field is saved when Command and a digit opens another bot: once, asked for after the press, to the bot it was typed for, and the bot that opens keeps its own (control: right before the press the field held it and no request had begun)",
    ready(digits.before, 'By Digit') && same(digits.started, ['press', 'By Digit']) && same(digits.wrote, [[UMA, 'By Digit']]) && digits.uma === 'By Digit' && digits.val === 'Val' && digits.field.value === 'Val' && digits.field.header === 'Val', { digits });

  // As before: what is not a new name writes nothing, and Enter's is not written again on the way out.
  const others = {};
  const left = (name, what) => until(async () => { const f = await field(); return nameOf(UMA) === name && !f.on && [f.value, f.react, f.header].every((n) => n === name); }, 15000, what);
  for (const [how, act] of [['untouched', cursor], ['empty', () => type('')], ['Escape', async () => { const old = nameOf(UMA); await type('Dropped'); await key('Escape'); await left(old, 'Escape to put the name back'); }], ['Enter', async () => { await type('By Enter'); await key('Enter'); await left('By Enter', 'Enter to save'); await quiet(); }]]) {
    await from();
    await act();
    await digit(VAL); await at(VAL); await quiet();
    others[how] = { started: await started(), wrote: named(w0) };
  }
  const none = { started: ['press'], wrote: [] };
  check('an untouched field, an emptied one and one left with Escape write nothing when Command and a digit follows, and a name saved with Enter is asked for after Enter and written once, before the digit',
    same(others, { untouched: none, empty: none, Escape: none, Enter: { started: ['Enter', 'By Enter', 'press'], wrote: [[UMA, 'By Enter']] } }) && nameOf(UMA) === 'By Enter' && nameOf(VAL) === 'Val', { others });

  // A save that fails is told at the bot one went to, and Try again there saves it.
  await from();
  await type('Told Of');
  const told = { before: await before() }, line = () => ev(() => document.querySelector('.chat-error')?.textContent ?? '');
  told.line = await line();
  stub.fail.set(`PATCH barkbot.bot.${UMA}`, 500);
  try {
    await digit(VAL); await at(VAL);
    told.said = await said(until(async () => /“Told Of” may not have been saved/.test(await line()), 15000, 'the line of the name that was not saved'));
    Object.assign(told, { header: (await field()).header, first: named(w0), uma: nameOf(UMA) });
  } finally { stub.fail.delete(`PATCH barkbot.bot.${UMA}`); }
  const tryAgain = () => ev((id) => document.querySelector(`.chat-error button.rename-again[data-bot="${id}"]:not([aria-disabled])`).click(), UMA);
  if (told.said === true) {
    told.asked = await started(); // right before Try again
    await tryAgain();
    told.saved = await said(until(async () => nameOf(UMA) === 'Told Of' && !NOT_SAVED_LINE.test(await line()), 15000, 'Try again to save it'));
  }
  Object.assign(told, { started: await started(), wrote: named(w0), val: nameOf(VAL) });
  check('a name saved on the way out that Barkpark refuses is told at the bot one went to, and Try again there saves it to its own bot, asked for after that press (control: before the digit no such line stood and no request had begun, and before Try again only the first one had, and the name was not saved)',
    ready(told.before, 'Told Of') && !NOT_SAVED_LINE.test(told.line) && told.said === true && told.header === 'Val' && same(told.first, [[UMA, 'Told Of']]) && told.uma === told.before.name && told.saved === true &&
    same(told.asked, ['press', 'Told Of']) && same(told.started, ['press', 'Told Of', 'Try again', 'Told Of']) && same(told.wrote, [[UMA, 'Told Of'], [UMA, 'Told Of']]) && told.val === 'Val', { told });

  // The requests carry another mark than the server's. The name is not written, whatever is pressed, and the line says so; with the
  // page's own mark again, Try again saves it. (scripts/account-place.test.mjs has the server's side of it.)
  await from();
  await type('Not The Same');
  const other = { before: await before(), tries: [] }, OTHER = '00000000-0000-4000-8000-00000000abcd';
  other.line = await line();
  await ev((swap) => { window.__started.swap = swap; }, [other.before.mark, OTHER]);
  try {
    await digit(VAL); await at(VAL);
    for (const says of [/“Not The Same” was not saved, /, /“Not The Same” was still not saved after 2 tries, /]) {
      const told = await said(until(async () => says.test(await line()), 15000, `the line ${says}`));
      other.tries.push({ told, wrote: named(w0), uma: nameOf(UMA), started: await started() });
      if (told !== true) break;
      if (other.tries.length === 2) await ev(() => { window.__started.swap = null; });
      await tryAgain();
    }
  } finally { await ev(() => { if (window.__started) window.__started.swap = null; }); }
  if (other.tries[1]?.told === true) other.saved = await said(until(async () => nameOf(UMA) === 'Not The Same' && !NOT_SAVED_LINE.test(await line()), 15000, "Try again with the page's own mark to save it"));
  Object.assign(other, { started: await started(), wrote: named(w0), val: nameOf(VAL) });
  const unwritten = (t, list) => t?.told === true && t.wrote.length === 0 && t.uma === other.before.name && same(t.started, list);
  check('a name saved on the way out with another mark than the server has is not written, by the digit or by Try again, and is told as not saved (control: with the page\'s own mark the next Try again saves it, once, to its own bot)',
    ready(other.before, 'Not The Same') && !NOT_SAVED_LINE.test(other.line) && unwritten(other.tries[0], ['press', 'Not The Same']) && unwritten(other.tries[1], ['press', 'Not The Same', 'Try again', 'Not The Same']) &&
    other.saved === true && same(other.started, ['press', 'Not The Same', 'Try again', 'Not The Same', 'Try again', 'Not The Same']) && same(other.wrote, [[UMA, 'Not The Same']]) && other.val === 'Val', { other });

  // The same for a field that is left with its page still there. The leaving is noted as a press right before a click, and before the page is
  // asked whether it may go, as a reload asks it. The name stays in the field, and nothing of it is written till Try again.
  const toPrompt = async () => {
    const to = await ev(() => { const r = document.querySelector('.convo > .composer-wrap .prompt').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await ev(() => { window.__started.list.push('press'); });
    await click(...to);
  };
  const goes = async () => { await ev(() => { window.__started.list.push('press'); }); return asks(); };
  for (const [how, name, act, press] of [['Enter', 'Kept At Enter', () => key('Enter'), 'Enter'], ['a click elsewhere', 'Kept At Click', toPrompt, 'press'], ['a reload with the cursor in it', 'Kept At Reload', goes, 'press']]) {
    await from();
    await type(name);
    const kept = { before: await before(), line: await line() };
    await ev((swap) => { window.__started.swap = swap; }, [kept.before.mark, OTHER]);
    try {
      await act();
      kept.told = await said(until(async () => (await line()).includes(`“${name}” was not saved, `), 15000, `the line that ${name} was not saved`));
      Object.assign(kept, { field: await field(), uma: nameOf(UMA), first: named(w0), asked: await started() });
    } finally { await ev(() => { if (window.__started) window.__started.swap = null; }); }
    if (kept.told === true) {
      await tryAgain();
      kept.saved = await said(until(async () => nameOf(UMA) === name && !NOT_SAVED_LINE.test(await line()), 15000, "Try again with the page's own mark to save it"));
    }
    Object.assign(kept, { started: await started(), wrote: named(w0), val: nameOf(VAL) });
    check(`a new name in a field left by ${how} is not written when it goes with another mark than the server has: the line says that it was not saved, and it stands in the field (control: with the page's own mark Try again saves it, once, to its own bot)`,
      ready(kept.before, name) && !NOT_SAVED_LINE.test(kept.line) && kept.told === true && kept.field.value === name && !kept.field.on && kept.uma === kept.before.name && kept.first.length === 0 && same(kept.asked, [press, name]) &&
      kept.saved === true && same(kept.started, [press, name, 'Try again', name]) && same(kept.wrote, [[UMA, name]]) && kept.val === 'Val', { kept });
  }

  // Back to Val, whom this document has not read yet (a reload): the answer to her read is held in the page, and the name is saved while it is.
  await from();
  await reload(); await from();
  const back = {}, more = {}, held = () => ev(() => window.__started.held), readsBegun = () => ev(() => window.__started.reads);
  try {
    await ev((id) => { window.__started.hold = id; }, VAL); // before the typing, so that a read which began meanwhile is counted
    await type('By Back');
    back.before = await before();
    back.readsBefore = await readsBegun();
    await goBack();
    await until(async () => (await held()) > 0, 30000, "the answer to Val's read to be held in the page");
    back.saved = await said(until(async () => nameOf(UMA) === 'By Back' && (await field()).header === 'By Back', 15000, "the name typed before Back to be saved and in the heading, with the answer to Val's read still held"));
    Object.assign(back, { started: await started(), wrote: named(w0), val: nameOf(VAL) });
    // That answer is still held, so the field is still Uma's with the cursor in it: the person types on.
    more.before = await field();
    await page.send('Input.insertText', { text: ' And More' });
    await holds('By Back And More');
    more.typed = await field();
  } finally { await ev(() => window.__started?.letGo()); }
  await at(VAL); await quiet();
  Object.assign(more, { started: await started(), wrote: named(w0), uma: nameOf(UMA), val: nameOf(VAL), field: await field() });
  check("a new name still in the Bot name field is saved at the press of Back, before the next bot's page is there: once, asked for after the press, to the bot it was typed for (control: right before the press the field held it, and no request and no read of the next bot had begun)",
    ready(back.before, 'By Back') && back.readsBefore === 0 && back.saved === true && same(back.started, ['press', 'By Back']) && same(back.wrote, [[UMA, 'By Back']]) && back.val === 'Val', { back });
  check("words typed in the Bot name field after Back are not saved when the next bot's page takes the field away: the name keeps what was typed before Back, and the bot that opens keeps its own (control: the field took the words, on the page of the bot that was left, while the answer about the next bot was held)",
    [more.before, more.typed].every((f) => f.on && !f.readOnly && f.header === 'By Back') && more.before.value === 'By Back' && more.typed.value === 'By Back And More' &&
    same(more.started, ['press', 'By Back']) && same(more.wrote, [[UMA, 'By Back']]) && more.uma === 'By Back' && more.val === 'Val' && more.field.value === 'Val' && more.field.header === 'Val', { more });
  await from();
}
async function rule({ check, ev, open, live, until, wait, stub, base, nameIn, freshStore, host, rec, HOST_ID, click, key, page, leave }) {
  const asks = asksOf(ev);
  const UMA = '8c9d0e1f-2a3b-4c4d-8e5f-6a7b8c9d0e1f', VAL = '9d0e1f2a-3b4c-4d5e-9f6a-7b8c9d0e1f2a';
  stub.hosts = host(true); stub.sessions = []; freshStore(); stub.prefs.set('barkbot.bots', { ids: [UMA, VAL] });
  stub.prefs.set(`barkbot.bot.${UMA}`, rec('Uma', HOST_ID, null)); stub.prefs.set(`barkbot.bot.${VAL}`, rec('Val', HOST_ID, null));
  await open(`${base}/?bot=${UMA}`); await until(async () => (await live()).header === 'Uma', 15000, "Uma's page").catch(() => {}); await wait(500);
  // A name typed in the field is saved only from a page that has its mark, and the first load of a server may come before it knows it.
  for (let i = 0; !(await ev(() => document.querySelector('meta[name=barkbot-account]')?.content)); i++) {
    if (i === 5) throw new Error('the page was opened five times more and has no mark');
    await open(`${base}/?bot=${UMA}`); await until(async () => (await live()).header === 'Uma', 15000, "Uma's page");
  }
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
  await namesOnTheWayOut({ check, ev, until, stub, nameIn, click, key, page, leave, asks, nameOf, UMA, VAL });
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
