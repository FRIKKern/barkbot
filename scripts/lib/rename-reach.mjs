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
// Last a rename that fails: alone on the row under its line, Try again begins at the line's left edge, at 390 in both themes
// (BARKBOT_SHOTS=<folder> saves rename-again-alone-390-<theme>.png).
import { actsRight, aloneAt390 } from './line-acts.mjs';

export const NOT_SAVED_LINE =/\bnot (?:have been |be )?saved\b/;
export async function renameReach({ check, ev, open, live, until, wait, stub, base, nameIn, freshStore, host, rec, HOST_ID, click, key, page }) {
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
  // Typed into the Bot name field with spaces around it, Enter saves the name trimmed and the field
  // then reads the trimmed name, as the header does (the field kept the spaces before).
  w0 = stub.writes.length;
  const at = await ev(() => { const r = document.querySelector('.who-name').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await click(...at); await ev(() => document.querySelector('.who-name').select()); await key('Backspace'); await page.send('Input.insertText', { text: '  Field Name  ' }); await wait(100); await key('Enter');
  await until(() => stub.writes.slice(w0).some((w) => nameIn(w) === 'Field Name'), 5000, 'the field rename').catch(() => {}); await wait(500);
  const typed = { wrote: written(w0, 'Field Name'), uma: nameOf(UMA), field: await ev(() => document.querySelector('.who-name')?.value ?? null), header: (await live()).header };
  check("a name typed into the Bot name field with spaces around it reads trimmed in the field after Enter, the same as the header (control: 'Field Name' was written to the open bot's record)",
    JSON.stringify(typed.wrote) === JSON.stringify([UMA]) && typed.uma === 'Field Name' && typed.field === 'Field Name' && typed.header === 'Field Name', { typed });
  // A rename that Barkpark refuses: where its Try again stands.
  const again = () => ev(() => !!document.querySelector('.chat-error .rename-again'));
  stub.fail.set(`PATCH barkbot.bot.${UMA}`, 500);
  try {
    await call(UMA, 'Umo');
    await until(again, 5000, 'the not-saved line').catch(() => {});
    const alone = await aloneAt390({ ev, page, wait }, '.chat-error .rename-again', 'rename-again');
    check("a rename's Try again at 390, light and dark: beside its line's words with the room before it, and alone on the next row from the line's left edge", actsRight(alone.light) && actsRight(alone.dark), alone);
  } finally { stub.fail.delete(`PATCH barkbot.bot.${UMA}`); }
}
