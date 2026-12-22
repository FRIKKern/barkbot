// Words a person has written are always sent, in that bot's box, or saved for it: also when they pick another bot or
// reload while the message is on its way, and also a picture and a file that go with them. On the live page, with two
// bots that each have a conversation, `first` (Ada, `session`) and `second` (Bea), against the stand-in Barkpark.
//  1. Enter, pick Bea before the answer, and the send fails: Ada's box has the words, the picture and the file, and a line
//     that says why, with her tile marked Draft before that; also after a reload. Bea's box stays empty.
//     The same when no answer ever comes: then the line says it may have been sent.
//  2. The same, but the message goes: it went once, to Ada, and is not in her box again.
//  3. Reloaded on Ada with the answer still out: the words are back with a line that it may have been sent; sent again,
//     it runs once. If its own row stands in the conversation then, it went: the box is empty.
//  4. A bot's first message, given back after a pick because its conversation never opened, and the page reloaded on Bea:
//     its bot still has the words, the picture and the file; and after one more reload there.
//  5. Back on Ada while the answer is out, the words stand in her box with that line; sent again from there, and the first one
//     arriving late after all: it ran once, and the box is empty.
//  6. Two tabs on Ada with the same draft: sent from the first, it stands unsent in the second no more, nor after a reload
//     there; failed, it is back in the first alone.
// A pick counts once the other bot's own conversation stands on the page: its name shows at once, while the page that sent
// the message is still there for a moment.
// Controls: the boxes are empty at the start, and in 2 the message is seen on its way before the pick.
const PIC = { name: 'dot.png', type: 'image/png', b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==' };
const NOTE = { name: 'note.txt', type: 'text/plain', text: 'a note\n' };
const BOTH = [PIC.name, NOTE.name];

export async function keepWords({ check, precondition, ev, open, reload, base, until, wait, key, page, stub, rec, hostId, first, second, connect, chromeJson }) {
  const NEW = { name: 'Cyd', id: 'c4d5e6f7-0819-4a2b-8c3d-4e5f60718293' };
  const APPLES = 'apples are for Ada', BANANAS = 'bananas are for Bea';
  const kept = { rows: [first, second].map((b) => [b.session, stub.rowsBy.get(b.session)]), ids: structuredClone(stub.prefs.get('barkbot.bots')), sessions: [...stub.sessions] };
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
    chips: [...document.querySelectorAll('.composer-attachments [role=listitem]')].map((x) => x.getAttribute('aria-label')),
    said: document.querySelector('.transcript')?.textContent ?? '',
    line: document.querySelector('.composer-refused')?.textContent ?? null, over: document.querySelector('.chat-error')?.textContent ?? null,
    drafts: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].filter((t) => /Draft/.test(t.getAttribute('aria-label') + t.textContent)).map((t) => t.getAttribute('aria-label').split(', ')[0]),
  }));
  const settle = async (want, ms = 8000) => { await until(async () => want(await state()), ms, 'the page').catch(() => {}); return state(); };
  const go = async (b) => { await open(`${base}/?bot=${b.id}`); await settle((s) => s.header === b.name, 15000); await wait(800); };
  const own = (b, s) => s.bot === b.id && s.header === b.name && (!b.says || s.said.includes(b.says));
  const pick = async (b, ms = 15000) => { await ev((n) => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n)?.click(), b.name); const s = await settle((s) => own(b, s), ms); await wait(300); return s; };
  const attach = async (f, n) => {
    await ev((f) => { const input = document.querySelector('.composer-wrap input[type=file]'); const bytes = f.b64 ? Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)) : f.text; const dt = new DataTransfer(); dt.items.add(new File([bytes], f.name, { type: f.type })); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); }, f);
    await settle((s) => s.chips.length === n, 5000);
  };
  const write = async (text, both) => { if (both) { await attach(PIC, 1); await attach(NOTE, 2); } await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text }); await wait(100); };
  const same = (a, b) => [...a].sort().join('|') === [...b].sort().join('|');
  const letGo = (ok) => { stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer(ok)); };
  const onItsWay = async (from) => { await until(() => stub.heldSends.length > from, 8000, 'the message on its way').catch(() => {}); return stub.heldSends.length > from; };
  // A reload while a message is on its way: the page asks first, and the answer is yes.
  let leaving = false;
  await page.send('Page.enable').catch(() => {});
  page.on('Page.javascriptDialogOpening', () => { if (leaving) page.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); });
  const reloadNow = async (b) => { leaving = true; try { await reload(); } finally { leaving = false; } await settle((s) => s.header === b.name, 15000); await wait(800); };

  try {
    first.says = APPLES; second.says = BANANAS;
    for (const b of [first, second]) stub.rowsBy.set(b.session, [{ seq: 1, role: 'user', source_markdown: b.says }]);
    await go(first);
    const start = await state();
    precondition(`${first.name}'s box is empty`, start.header === first.name && start.prompt === '' && !start.chips.length && !start.line, start);

    // 1. It fails after the pick.
    const s1 = stub.sent.length, h1 = stub.heldSends.length;
    stub.holdSend = true;
    await write('words that must not be lost', true);
    await key('Enter');
    const away1 = await onItsWay(h1);
    const there = await pick(second);
    letGo(false);
    const told = await settle((s) => s.drafts.includes(first.name));
    const back = await pick(first).then(() => settle((s) => s.prompt !== '' && s.chips.length === 2));
    check(`a message on its way when another bot is picked, whose send then fails: ${first.name}'s tile says Draft, her box has the words, the picture and the file again, with a line that says so, and ${second.name}'s box stays empty`,
      away1 && own(second, there) && there.prompt === '' && !there.chips.length && told.bot === second.id && told.prompt === '' && told.drafts.includes(first.name) && back.prompt === 'words that must not be lost' && same(back.chips, BOTH) && /sent/.test(back.line ?? '') && stub.sent.length === s1, { away1, there, told, back, sent: stub.sent.slice(s1) });
    await reloadNow(first);
    const again = await settle((s) => s.prompt !== '' && s.chips.length === 2);
    check('… and after a reload there, untouched, they are still in the box, with the line', again.prompt === 'words that must not be lost' && same(again.chips, BOTH) && /sent/.test(again.line ?? ''), again);
    await ev(() => { for (const b of document.querySelectorAll('.composer-attachments button')) b.click(); const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    await settle((s) => s.prompt === '' && !s.chips.length, 3000);

    // … and two sent quickly after each other, both failing after the pick, the first one first.
    await go(first);
    const h1c = stub.heldSends.length, s1c = stub.sent.length;
    stub.holdSend = true;
    await write('the first of two');
    await key('Enter');
    await onItsWay(h1c);
    await write('the second of two');
    await key('Enter');
    await onItsWay(h1c + 1);
    const there1c = await pick(second);
    stub.holdSend = false;
    for (const answer of stub.heldSends.splice(0)) { answer(false); await wait(400); }
    await settle((s) => s.drafts.includes(first.name));
    const back1c = await pick(first).then(() => settle((s) => /second/.test(s.prompt ?? '')));
    check(`two messages sent quickly after each other, both failing after ${second.name} is picked: both are in ${first.name}'s box, in the order they were sent, with a line`, own(second, there1c) && (back1c.prompt ?? '').split('\n').filter((x) => x.trim()).join('|') === 'the first of two|the second of two' && !!back1c.line && stub.sent.length === s1c, { there1c, back1c });
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    await settle((s) => s.prompt === '', 3000);

    // … and no answer ever comes: the message was taken, and the line to it is lost.
    await go(first);
    const s1b = stub.sent.length, h1b = stub.heldSends.length;
    stub.holdDrop = true;
    await write('words with no answer');
    await key('Enter');
    const away1b = await onItsWay(h1b);
    const there1b = await pick(second);
    stub.holdDrop = false;
    stub.heldSends.splice(0).forEach((drop) => drop());
    await settle((s) => s.drafts.includes(first.name));
    const back1b = await pick(first).then(() => settle((s) => s.prompt !== ''));
    check(`a message whose answer is lost after ${second.name} is picked: ${first.name}'s box has the words, with a line that they may have been sent`, away1b && own(second, there1b) && back1b.prompt === 'words with no answer' && /may have been sent/.test(back1b.line ?? '') && stub.sent.length === s1b + 1, { away1b, there1b, back1b });
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    await settle((s) => s.prompt === '', 3000);

    // 2. It goes after the pick.
    await go(first);
    const s2 = stub.sent.length, h2 = stub.heldSends.length;
    stub.holdSend = true;
    await write('this one goes');
    await key('Enter');
    const away2 = await onItsWay(h2);
    const there2 = await pick(second);
    letGo(true);
    await until(() => stub.sent.length > s2, 5000, 'the message').catch(() => {});
    await wait(500);
    const gone = await pick(first);
    await wait(800);
    const empty = await state();
    check(`a message on its way when another bot is picked, that goes: it went once, to ${first.name}, and is not in her box again`, away2 && own(second, there2) && gone.bot === first.id && empty.prompt === '' && !empty.line && !empty.drafts.includes(first.name) && stub.sent.length === s2 + 1 && stub.sent.at(-1).content === 'this one goes' && stub.to.at(-1) === first.session, { empty, sent: stub.sent.slice(s2), to: stub.to.slice(-1) });

    // 3. No answer yet, and the page is reloaded. Barkpark has taken it: the same key again runs nothing.
    const s3 = stub.sent.length, h3 = stub.heldSends.length;
    stub.holdDrop = true;
    await write('did this one go');
    await key('Enter');
    const away3 = await onItsWay(h3);
    await reloadNow(first);
    const unsure = await settle((s) => s.prompt !== '');
    stub.holdDrop = false;
    stub.heldSends.splice(0).forEach((drop) => drop());
    await ev(() => document.querySelector('.prompt')?.focus());
    await key('Enter');
    await settle((s) => s.prompt === '' && !s.line);
    await wait(500);
    const once = await state();
    check('a reload with the answer still out: the words are back with a line that it may have been sent, and sending them again runs it once', away3 && unsure.prompt === 'did this one go' && /may have been sent/.test(unsure.line ?? '') && once.prompt === '' && stub.sent.length === s3 + 1, { unsure, once, sent: stub.sent.slice(s3) });

    // The same, but by the time the page is up again its own row stands in the conversation.
    const s3b = stub.sent.length, h3b = stub.heldSends.length;
    stub.holdDrop = true;
    await write('this one did go');
    await key('Enter');
    const away3b = await onItsWay(h3b);
    stub.rowsBy.set(first.session, [...stub.rowsBy.get(first.session), { seq: 2, role: 'user', source_markdown: 'this one did go', inserted_at: new Date().toISOString() }]);
    await reloadNow(first);
    await settle((s) => s.said.includes('this one did go') && s.prompt === '');
    await wait(500);
    const went = await state();
    stub.holdDrop = false;
    stub.heldSends.splice(0).forEach((drop) => drop());
    check('a reload with the answer still out, of a message that did go: it stands in the conversation, and the box is empty, with no line', away3b && went.said.includes('this one did go') && went.prompt === '' && !went.line && stub.sent.length === s3b + 1, went);

    // 5. Handed back while the answer is out, sent again, and the first arrives late.
    const s5 = stub.sent.length, h5 = stub.heldSends.length, r5 = stub.keyed.length;
    stub.holdTake = true;
    await write('late but there');
    await key('Enter');
    const away5 = await onItsWay(h5);
    const there5 = await pick(second);
    const handed = await pick(first).then(() => settle((s) => s.prompt !== ''));
    await ev(() => document.querySelector('.prompt')?.focus());
    await key('Enter');
    await until(() => stub.keyed.length > r5 + 1, 5000, 'the second try').catch(() => {});
    const tried = stub.keyed.slice(r5);
    stub.holdTake = false;
    stub.heldSends.splice(0).forEach((take) => take());
    await wait(3000);
    const late = await state();
    check('words handed back while the answer is out, sent again, and the first arrives late after all: it ran once, both tries under one key, and the box is empty with no line', away5 && own(second, there5) && handed.prompt === 'late but there' && /may have been sent/.test(handed.line ?? '') && tried.length > 1 && new Set(tried.map((k) => k.key)).size === 1 && stub.sent.length === s5 + 1 && late.prompt === '' && !late.line, { handed, late, tried, sent: stub.sent.slice(s5) });

    // … and when a picture was put beside the words meanwhile, that is not wiped with them, nor from what the browser keeps.
    const s5b = stub.sent.length, h5b = stub.heldSends.length;
    stub.holdTake = true;
    await write('late with company');
    await key('Enter');
    await onItsWay(h5b);
    await pick(second);
    await pick(first).then(() => settle((s) => s.prompt !== ''));
    await attach(PIC, 1);
    stub.holdTake = false;
    stub.heldSends.splice(0).forEach((take) => take());
    await wait(1500);
    const beside = await state();
    await reloadNow(first);
    const besideAfter = await settle((s) => s.chips.length === 1);
    check('a message handed back that then arrives after all, with a picture put beside it meanwhile: the picture is still in the box, also after a reload', stub.sent.length === s5b + 1 && same(beside.chips, [PIC.name]) && same(besideAfter.chips, [PIC.name]), { beside, besideAfter });
    await ev(() => { for (const b of document.querySelectorAll('.composer-attachments button')) b.click(); const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    await settle((s) => s.prompt === '' && !s.chips.length, 3000);

    // 6. Two tabs on the same bot, with the same draft.
    await write('one draft, two tabs');
    await wait(300);
    const browser = await connect(await chromeJson('version'));
    const { targetId } = await browser.send('Target.createTarget', { url: `${base}/?bot=${first.id}` });
    const two = await connect((await chromeJson('list')).find((x) => x.id === targetId));
    try {
      const inTwo = () => two.evaluate(() => ({ prompt: document.querySelector('.prompt')?.innerText.trim() ?? null, line: document.querySelector('.composer-refused')?.textContent ?? null, header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null })).catch(() => ({}));
      const twoIs = async (want, ms = 5000) => { await until(async () => want(await inTwo()), ms, 'tab two').catch(() => {}); return inTwo(); };
      const both = await twoIs((s) => s.prompt === 'one draft, two tabs', 20000);
      const s6 = stub.sent.length, h6 = stub.heldSends.length;
      stub.holdSend = true;
      await ev(() => document.querySelector('.prompt')?.focus());
      await key('Enter');
      const away6 = await onItsWay(h6);
      const gone6 = await twoIs((s) => s.prompt === '');
      await two.send('Page.reload');
      await wait(500);
      await twoIs((s) => s.header === first.name, 15000);
      await wait(1000);
      const anew = await inTwo();
      letGo(false);
      const mine = await settle((s) => s.prompt !== '');
      const theirs = await inTwo();
      check('two tabs with the same draft: sent from the first, it leaves the second, also after a reload there; failed, it is back in the first with a line, and not in the second (control: both had it)', both.prompt === 'one draft, two tabs' && away6 && gone6.prompt === '' && anew.header === first.name && anew.prompt === '' && mine.prompt === 'one draft, two tabs' && !!mine.line && theirs.prompt === '' && stub.sent.length === s6, { both, gone6, anew, mine, theirs });
    } finally {
      await browser.send('Target.closeTarget', { targetId }).catch(() => {});
      two.close(); browser.close();
    }
    await ev(() => { const p = document.querySelector('.prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    await settle((s) => s.prompt === '', 3000);

    // 4. A first message whose conversation never opens, given back after the pick, then a reload on the other bot.
    stub.prefs.set(`barkbot.bot.${NEW.id}`, rec(NEW.name, hostId, null));
    stub.prefs.set('barkbot.bots', { ids: [...(kept.ids?.ids ?? []), NEW.id] });
    await go(NEW);
    const s4 = stub.sent.length;
    stub.slowNew = true;
    await write('the very first words', true);
    await key('Enter');
    await until(() => stub.slow.size > 0, 8000, 'its conversation').catch(() => {});
    const other = await pick(second, 20000);
    await wait(500);
    await reloadNow(second);
    const later = await pick(NEW).then(() => settle((s) => s.prompt !== '' && s.chips.length === 2));
    check(`a first message given back after a pick, and the page reloaded on ${second.name}: its bot still has the words, the picture and the file, with a line that it was not sent`, other.bot === second.id && later.prompt === 'the very first words' && same(later.chips, BOTH) && /not sent/.test(later.line ?? '') && stub.sent.length === s4, { other, later });
    await reloadNow(NEW);
    const still = await settle((s) => s.prompt !== '' && s.chips.length === 2);
    check('… and after one more reload, untouched, they are still there', still.prompt === 'the very first words' && same(still.chips, BOTH) && stub.sent.length === s4, still);
  } finally {
    // Nothing left for the rules after this one: no held or slow answer, no kept words, no bot or conversation of its own.
    stub.holdSend = false; stub.holdDrop = false; stub.holdTake = false; stub.heldSends.splice(0).forEach((answer) => answer()); stub.slow.clear(); stub.slowNew = false;
    leaving = true;
    await page.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
    leaving = false;
    await ev(() => { try { for (const k of Object.keys(localStorage)) if (/^barkbot\.(draft|waiting|out|key)\./.test(k)) localStorage.removeItem(k); indexedDB.deleteDatabase('barkbot-waiting'); } catch { /* none kept */ } }).catch(() => {});
    stub.prefs.delete(`barkbot.bot.${NEW.id}`); if (kept.ids) stub.prefs.set('barkbot.bots', kept.ids); stub.sessions = kept.sessions;
    for (const [id, rows] of kept.rows) if (rows) stub.rowsBy.set(id, rows); else stub.rowsBy.delete(id);
  }
}
