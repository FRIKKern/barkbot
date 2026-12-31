// Go to bot (app/src/components/Switcher.tsx) opened while a picked bot's page is on its way stays as it is when that page
// comes. Before, the box was gone with the page before: "da" of "ada" stood in Bea's Prompt, and Enter sent it to her.
// Read on the live page with three bots, the Main Bot, then `first` (Ada) and `second` (Bea). The stand-in holds the read of
// Bea's record until the box is as it should be, so no wait here is a guess at how long a page takes. A scene starts from a
// page loaded anew: no page kept by the router, and no draft (behaviour.mjs open).
export async function switcherArrives({ check, precondition, ev, open, reload, base, until, page, key, click, stub, first, second }) {
  const state = () => ev(() => {
    const box = document.querySelector('[role=dialog][aria-label="Go to bot"]'), field = box?.querySelector('input');
    const names = (rows) => [...(box?.querySelectorAll(rows) ?? [])].map((o) => o.textContent.trim());
    const prompt = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      box: !!box, words: field?.value ?? null, inField: !!field && document.activeElement === field,
      rows: names('[role=option]'), lit: names('[role=option][aria-selected=true]'),
      of: prompt?.dataset.bot ?? null, opening: !!prompt?.closest('.composer-opening'),
      prompt: prompt?.innerText.trim() ?? null, inPrompt: !!prompt && document.activeElement === prompt,
      onBots: !!document.activeElement?.matches('.convo-head button.rail-toggle'), tile: document.activeElement?.closest('aside.rail [data-bot]')?.dataset.bot ?? null,
    };
  });
  // A wait that runs out ends the scene as a red, with what stood there instead.
  const comes = async (seen, what, ms = 10000) => {
    let late = null;
    try { await until(seen, ms, what); } catch (e) { late = e; }
    precondition(late?.message, !late, late && await state());
    return state();
  };
  // A wait whose end is what the next check is about: that check asks for `late` to be false, so one that runs out is its red.
  const sees = async (seen, ms = 3000) => {
    let late = false;
    try { await until(async () => seen(await state()), ms, 'what the next check asks for'); } catch { late = true; }
    return { late, ...await state() };
  };
  const live = (bot) => comes(async () => { const s = await state(); return s.bot === bot.id && s.of === bot.id && !s.opening; }, `${bot.name}'s own page and message box`);
  const down = async (k, modifiers = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: modifiers ? 'rawKeyDown' : 'keyDown', modifiers, ...k, ...(modifiers ? {} : { text: k.key, unmodifiedText: k.key }) });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  };
  const letters = async (text) => { for (const ch of text) await down({ key: ch, code: `Key${ch.toUpperCase()}`, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) }); };
  // `kept`: held down, so that the key comes once more before it is let go.
  const cmdK = async (kept) => {
    const k = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: 4, ...k });
    if (kept) await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: 4, autoRepeat: true, ...k });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  };
  const digit = (n) => down({ key: `${n}`, code: `Digit${n}`, windowsVirtualKeyCode: 48 + n }, 4);
  // Ada's page, new, with the focus in her empty Prompt.
  const start = async () => {
    await open(`${base}/?bot=${first.id}`);
    await live(first);
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
    const s = await state();
    precondition(`${first.name}'s empty Prompt has the focus and Go to bot is shut`, s.inPrompt && s.prompt === '' && !s.box, s);
  };
  // ⌘3 (or `pick`) picks Bea, and her page waits while `act` runs. Then it comes, so `act` ends on a look at how things stand.
  // The app gives a read up after 8 s (server/barkpark.ts READ_MS), so what `act` waits for in vain has to be over before that.
  const held = async (act, pick = () => digit(3), focus = 'inPrompt') => {
    const was = stub.pauseRead, read = { key: `barkbot.bot.${second.id}` };
    try {
      stub.pauseRead = read;
      await pick();
      await comes(() => !!read.pass, `the read of ${second.name}'s record to be held`);
      await comes(async () => { const s = await state(); return s.opening && s.of === second.id && s[focus]; }, `${second.name}'s waiting box`);
      await act();
    } finally {
      stub.pauseRead = was;
      read.pass?.();
    }
  };
  // ⌘K, then an a: more than one bot has it.
  const goTo = async (kept) => {
    const before = await state();
    precondition('Go to bot is shut before ⌘K', !before.box, before);
    await cmdK(kept);
    const empty = await comes(async () => (await state()).inField, 'the Go to bot field');
    precondition('Go to bot opens empty', empty.words === '', empty);
    await letters('a');
    return comes(async () => { const s = await state(); return s.words === 'a' && s.rows.length > 1 && s.lit[0] === s.rows[0]; }, 'an a in Go to bot, its first row lit');
  };
  const waiting = async (what) => { const s = await state(); precondition(`${second.name}'s page is still on its way ${what}`, s.opening && s.of === second.id, s); return s; };
  // The same, and Go to bot is open with its a and the keyboard: looked at right before the press, or before her page comes.
  const ready = async (what) => { const s = await waiting(what); precondition(`Go to bot is open with a and the focus ${what}`, s.box && s.inField && s.words === 'a', s); return s; };
  const shut = () => comes(async () => !(await state()).box, 'Go to bot to close');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Shut, and not just out of sight: ⌘K opens it, empty (goTo), where one that was open would close.
  const anew = async () => { await goTo(); await key('Escape'); await shut(); };

  // Control: letters typed in the message box during a pick are in the picked bot's Prompt when her page comes.
  await start();
  await held(async () => {
    await letters('hi');
    await comes(async () => (await state()).prompt === 'hi', 'hi in the waiting box');
    const s = await waiting('with the letters typed');
    precondition('hi is in the waiting box, with the focus, before her page comes', s.prompt === 'hi' && s.inPrompt && !s.box, s);
  });
  await live(second);
  const typed = await comes(async () => (await state()).prompt !== '', "the letters in Bea's Prompt");
  check(`control: hi typed in the message box while ${second.name} opens is in her Prompt, with the focus`, typed.prompt === 'hi' && typed.inPrompt && !typed.box, typed);

  // Control: closed by Escape before the page comes, it stays shut when it does, and when the next one does.
  await start();
  await held(async () => {
    await goTo();
    await ready('before Escape');
    await key('Escape');
    await shut();
    const s = await waiting('after Escape');
    check('control: Escape before the page comes gives the focus back to the waiting box', s.inPrompt && !s.box, s);
  });
  const came = await live(second);
  check(`control: Go to bot closed before ${second.name}'s page comes stays shut on it, and her Prompt has the focus`, !came.box && came.inPrompt, came);
  precondition('Go to bot is shut before ⌘2', !came.box, came);
  await digit(2);
  const next = await live(first);
  check('control: and on the next page', !next.box && next.prompt === '', next);

  // Control: a reload with the box open starts with it shut.
  const from = await ev(() => performance.timeOrigin);
  const open1 = await goTo();
  precondition('Go to bot is open before the reload', open1.box && open1.inField, open1);
  await reload();
  await comes(() => ev((from) => performance.timeOrigin !== from, from), 'the new document');
  const again = await live(first);
  check('control: a reload with Go to bot open starts with it shut', !again.box && again.prompt === '', again);
  await anew();

  // Control: the page cannot be read, so none comes. Check again brings one later, and the box does not open by itself on it.
  await start();
  const hosts = stub.holdHosts, fail = stub.failHosts, reads = stub.hostReads;
  let release;
  try {
    stub.holdHosts = new Promise((ok) => { release = ok; });
    await digit(3);
    await comes(() => stub.hostReads > reads, 'the next page to ask for the computers');
    await goTo();
    precondition('nothing says yet that the bots could not be read', !await ev(() => !!document.querySelector('button[aria-label="Check again"]')), null);
    await ready('before the read fails');
    stub.failHosts = true;
    release();
    await comes(() => ev(() => !!document.querySelector('button[aria-label="Check again"]')), 'the page that says the bots could not be read');
  } finally {
    stub.failHosts = fail;
    stub.holdHosts = hosts;
    release?.();
  }
  await ev(() => document.querySelector('button[aria-label="Check again"]').click());
  const late = await live(second);
  check(`control: after a failed read ${second.name}'s page comes without Go to bot`, !late.box && late.prompt === '', late);
  await anew();

  // ⌘K once more closes it, as Escape does, and does so the second time too, with the key held down. Before, the open box was itself
  // the dialog that stopped the key. The focus goes to the message box, and Go to bot stays shut when her page comes.
  const closesTwice = async (where, words, before) => {
    for (const kept of [false, true]) {
      if (kept) before = await goTo(true);
      precondition(`Go to bot is open with a and the focus ${where}, before ⌘K once more`, before.box && before.inField && before.words === 'a', before);
      await cmdK(kept);
      const s = await sees((s) => !s.box);
      check(`⌘K once more closes Go to bot ${where}${kept ? ', the second time too, the key held down' : ''}, and the message box has the focus`,
        !s.late && !s.box && s.inPrompt && s.prompt === words, s);
      if (s.box) return false; // still open: the red above says so
    }
    return true;
  };
  await start();
  let closed = false;
  await held(async () => {
    await goTo();
    closed = await closesTwice(`while ${second.name}'s page is on its way`, '', await ready('before ⌘K once more'));
    const s = await waiting('after ⌘K once more');
    precondition('Go to bot is as ⌘K left it when her page comes', s.box === !closed, s);
  });
  const beas = await live(second);
  if (closed) check(`closed by ⌘K, Go to bot stays shut when ${second.name}'s page comes, and her Prompt has the focus`, !beas.box && beas.inPrompt && beas.prompt === '', beas);

  // Open as her page comes, then closed: by Escape or ⌘K the focus and the caret go to the new Prompt, after what was typed there.
  // By those or by a press outside it stays shut on the next page.
  for (const how of ['Escape', '⌘K', 'a press outside']) {
    await start();
    await held(async () => {
      await letters('hi');
      await comes(async () => (await state()).prompt === 'hi', 'hi in the waiting box');
      await goTo();
      const s = await ready('with a in Go to bot');
      precondition('hi is in the waiting box before her page comes', s.prompt === 'hi', s);
    });
    const here = await live(second);
    const stays = here.box && here.inField && here.words === 'a' && here.prompt === 'hi';
    check(`Go to bot is still open on ${second.name}'s page with its a and the focus, before ${how}`, stays, here);
    if (!stays) continue; // nothing to close: the red above says so
    if (how !== 'a press outside') {
      await (how === 'Escape' ? key('Escape') : cmdK());
      const s = await sees((s) => !s.box);
      check(`${how} closes Go to bot on ${second.name}'s page`, !s.late && !s.box, s);
      if (s.box) continue; // still open: the red above says so
      precondition('hi alone in Prompt before the x', s.prompt === 'hi', s);
      await letters('x');
      const wrote = await comes(async () => (await state()).prompt !== 'hi', "the x in Bea's Prompt");
      check(`${how} gives the focus to ${second.name}'s Prompt, the caret after its words`, s.inPrompt && wrote.prompt === 'hix' && wrote.inPrompt, { s, wrote });
      if (how === '⌘K' && !await closesTwice(`on ${second.name}'s page`, 'hix', await goTo())) continue;
    } else {
      const at = await ev(() => {
        const r = document.querySelector('.transcript').getBoundingClientRect(), x = r.left + 8, y = r.top + r.height / 2;
        return { x, y, on: document.elementFromPoint(x, y)?.className ?? null };
      });
      precondition('the point pressed is outside the box', at.on === 'switcher-scrim', at);
      const still = await state();
      precondition('Go to bot is open with a and the focus right before the press outside', still.box && still.inField && still.words === 'a', still);
      await click(at.x, at.y);
      await shut();
    }
    const left = await state();
    precondition(`Go to bot is shut on ${second.name}'s page before the next pick`, !left.box && left.of === second.id, left);
    await digit(2);
    const after = await live(first);
    check(`closed by ${how}, Go to bot stays shut on the next page`, !after.box && after.prompt === '', after);
  }

  // Under 600 wide (styles/phone.css) the bots are a list that Bots opens, and the page of a bot picked there gives its own Bots the
  // focus. Not over an open Go to bot: the box stood there with no keyboard, and Escape never reached it.
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 0, mobile: false });
    const toBea = async () => {
      await start();
      await ev(() => document.querySelector('.convo-head button.rail-toggle').focus());
      const s = await state();
      precondition('Bots has the focus at 390 wide, before Enter', s.onBots && !s.box && await ev(() => innerWidth) === 390, s);
      await key('Enter');
      await comes(async () => (await state()).tile === first.id, `the list of bots, with the focus on ${first.name}`);
      await key('ArrowDown');
      await comes(async () => (await state()).tile === second.id, `the focus on ${second.name} in the list`);
    };
    const enter = () => key('Enter');
    // Control: Go to bot closed again before her page comes changes nothing: her Bots has the focus.
    await toBea();
    await held(async () => {
      await goTo();
      await ready('before Escape at 390 wide');
      await key('Escape');
      await shut();
      const s = await waiting('after Escape at 390 wide');
      precondition('Escape gave the focus back to Bots', s.onBots && !s.box, s);
    }, enter, 'onBots');
    await live(second);
    const hers = await sees((s) => s.onBots);
    check(`control: at 390 wide, Go to bot closed before ${second.name}'s page comes, her Bots button has the focus`, !hers.late && hers.onBots && !hers.box, hers);

    await toBea();
    await held(async () => { await goTo(); await ready('at 390 wide'); }, enter, 'onBots');
    const small = await live(second);
    precondition(`${second.name}'s Prompt is empty before the letters at 390 wide`, small.prompt === '', small);
    // Read after the letters: what the new page does about the focus is done by then.
    await letters('da');
    const kept = await sees((s) => s.words === 'ada' && s.inField);
    check(`at 390 wide Go to bot keeps its a and the focus when ${second.name}'s page comes: da makes ada in it, and none of it is in her Prompt`,
      !kept.late && kept.box && kept.inField && kept.words === 'ada' && kept.prompt === '', { small, kept });
    if (kept.inField) {
      await key('Escape');
      const s = await sees((s) => !s.box);
      check(`at 390 wide Escape then closes it, and ${second.name}'s Prompt has the focus`, !s.late && !s.box && s.inPrompt && s.prompt === '', s);
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  // Lose a row above the choice. With Cara between Ada and Bea, keeping the third row lights Bea,
  // and starting over on the first or previously open bot lights Ada. Only keeping Cara gets it right.
  const prefs = stub.prefs, failReads = stub.fail;
  const main = prefs.get('barkbot.bots').ids.find((id) => id !== first.id && id !== second.id);
  const cara = 'ca000000-0000-4000-8000-000000000001';
  const four = ['BarkBot', first.name, 'Cara', second.name];
  precondition('BarkBot is listed before the missed read', !!main && prefs.get(`barkbot.bot.${main}`)?.name === four[0], main);
  try {
    stub.prefs = new Map(prefs);
    stub.prefs.set(`barkbot.bot.${cara}`, { ...prefs.get(`barkbot.bot.${first.id}`), name: 'Cara', session_id: null });
    stub.prefs.set('barkbot.bots', { ids: [main, first.id, cara, second.id] });
    await start();
    const sentBefore = stub.keyed.length;
    stub.fail = new Map(failReads).set(`GET barkbot.bot.${main}`, 500);
    await held(async () => {
      await goTo();
      for (const i of [0, 1]) {
        const s = await ready('before ArrowDown');
        precondition(`all four rows with ${four[i]} alone lit before ArrowDown`, same(s.rows, four) && same(s.lit, [four[i]]), s);
        await key('ArrowDown');
        await comes(async () => same((await state()).lit, [four[i + 1]]), `${four[i + 1]} lit`);
      }
      const picked = await ready('before the page without BarkBot arrives');
      precondition('Cara alone lit in third place before release', same(picked.rows, four) && same(picked.lit, ['Cara']), picked);
    }, () => digit(4));
    const moved = await live(second);
    precondition("Bea's page has the search, a and the focus, with only BarkBot missing before Enter",
      moved.bot === second.id && moved.of === second.id && !moved.opening && moved.prompt === '' &&
      moved.box && moved.inField && moved.words === 'a' && same(moved.rows, four.slice(1)) && moved.lit.length === 1, moved);
    check('Go to bot keeps Cara lit in second place when BarkBot drops out', same(moved.lit, ['Cara']), moved);
    await key('Enter');
    const opened = await sees((s) => s.bot === cara && s.of === cara && !s.opening && !s.box, 10000);
    check('Enter after the missed read opens Cara and sends nothing',
      !opened.late && opened.bot === cara && opened.of === cara && !opened.opening && !opened.box && opened.prompt === '' && stub.keyed.length === sentBefore, opened);
  } finally {
    stub.fail = failReads;
    stub.prefs = prefs;
  }

  // The fault itself, last: before, its Enter sends a message. The third row, Bea, is chosen: a box that lost its row would light
  // Ada, the bot open before. The sends are counted from here, so one that a letter or an early Enter made is seen too.
  await start();
  const sent = stub.keyed.length;
  let chosen;
  await held(async () => {
    const s = await goTo();
    precondition(`${second.name} is the third of three rows`, s.rows.length === 3 && s.rows[2] === second.name, s);
    for (const n of [1, 2]) {
      await key('ArrowDown');
      await comes(async () => (await state()).lit[0] === s.rows[n], `row ${n + 1} lit`);
    }
    chosen = await ready('with the third row lit');
    precondition('the third row is lit before her page comes', same(chosen.lit, [second.name]), chosen);
  });
  const there = await live(second);
  check(`Go to bot keeps its a, its rows, the lit one and the focus when ${second.name}'s page comes, and her Prompt is empty`,
    there.box && there.inField && there.words === 'a' && same(there.rows, chosen.rows) && same(there.lit, [chosen.rows[2]]) && there.prompt === '', { chosen, there });
  precondition(`${second.name}'s Prompt is empty before the letters`, there.prompt === '', there);
  await letters('da');
  const whole = await comes(async () => { const s = await state(); return s.words === 'ada' || s.prompt === 'da'; }, 'the two letters');
  check(`da typed then makes ada in Go to bot, ${first.name} alone lit, and none of it in ${second.name}'s Prompt`,
    whole.words === 'ada' && same(whole.lit, [first.name]) && whole.inField && whole.prompt === '', whole);
  precondition(`still ${second.name}'s page before Enter`, whole.of === second.id && whole.bot === second.id, whole);
  const now = await state();
  precondition('nothing has moved since the letters, right before Enter', same(now, whole), { whole, now });
  await key('Enter');
  // Either Ada's page is here, or the message went and its answer is in, so that the page can be left.
  const end = await comes(async () => {
    const s = await state();
    if (s.bot === first.id && s.of === first.id && !s.opening) return true;
    return stub.keyed.length > sent && ev(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
  }, "Ada's page, or a message sent");
  check(`Enter opens ${first.name}, shuts Go to bot, puts the focus in her Prompt and sends nothing`,
    end.of === first.id && !end.box && end.inPrompt && end.prompt === '' && stub.keyed.length === sent, { end, sent: stub.keyed.slice(sent) });

  // No typing to reset the choice. On this first switch the original key listener still offered
  // no previous bot, so BarkBot (the first row) stayed lit even after Bea arrived.
  await start();
  const beforeSwitch = stub.keyed.length;
  const emptySearch = (s) => s.box && s.inField && s.words === '' && s.prompt === '' &&
    same(s.rows, ['BarkBot', first.name, second.name]) && s.lit.length === 1 && s.rows.includes(s.lit[0]);
  await held(async () => {
    const before = await waiting('before ⌘K without typing');
    precondition('the empty waiting Prompt has focus and Go to bot is shut', before.inPrompt && before.prompt === '' && !before.box, before);
    await cmdK();
    await comes(async () => (await state()).inField, 'focus in Go to bot');
    const during = await waiting('before releasing the read without typing');
    precondition('empty search with all three bots and one selected before release', emptySearch(during), during);
    check('⌘K highlights Ada alone while Bea is opening', same(during.lit, [first.name]), during);
  });
  const arrived = await live(second);
  precondition("Bea's own page has the focused empty search and one selection before Enter",
    arrived.bot === second.id && arrived.of === second.id && !arrived.opening && emptySearch(arrived), arrived);
  check('Ada alone stays highlighted after Bea arrives', same(arrived.lit, [first.name]), arrived);
  await key('Enter');
  const back = await sees((s) => !s.box && !s.opening && s.of === first.id && s.bot === first.id && s.inPrompt, 10000);
  check('Enter with no search words returns to Ada and sends nothing',
    !back.late && !back.box && !back.opening && back.of === first.id && back.bot === first.id &&
    back.inPrompt && back.prompt === '' && stub.keyed.length === beforeSwitch, back);
}
