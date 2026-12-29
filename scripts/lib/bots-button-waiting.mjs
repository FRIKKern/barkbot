// On a phone (under 600; styles/phone.css) the rail is off the screen, and its waiting marks with it. So the Bots button
// says that another bot waits for you: 'Bots, Waiting for you', with the tile's mark in a ring, before unread (Shell.tsx
// botsButton). Before, it read 'Bots' with no mark until the list was opened, and the bot stood still meanwhile.
// `first` is open, `second` works in the background. Red before: every check that wants 'Bots, Waiting for you', and every
// one that wants it gone, as each of those asks that it stood there right before what takes it away.
// Controls, the same before and after: nothing waits; the open bot itself waits; unread alone; 600 wide and up.
// Each state is first seen on the bot's tile (drawn off the screen), or on the Computer card if the bot is open, or on the
// account button if it is hidden, so the page has heard it before Bots is read.
const PHONE = '.convo-head button.rail-toggle', PAGE = '.bot-page button.rail-toggle', HIDDEN = 'barkbot.hiddenBots';

export async function botsButtonWaiting({ check, precondition, ev, open, base, until, click, windowFocus, flip, page, first, second }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  const look = (sel = PHONE) => ev((sel) => {
    const b = document.querySelector(sel), box = b?.getBoundingClientRect(), rail = document.querySelector('aside.rail');
    const amber = rail?.querySelector('.rail-waiting');
    return {
      w: innerWidth, h: innerHeight, focused: document.hasFocus(), header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      name: b?.getAttribute('aria-label') ?? null, box: box ? [box.x, box.y, box.width, box.height] : null,
      // What is drawn on the button beside its icon: its place on it, its size, its fill and its ring.
      marks: [...(b?.querySelectorAll('span') ?? [])].map((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return { at: [r.x - box.x, r.y - box.y, r.width, r.height], fill: s.backgroundColor, ring: parseFloat(s.borderTopWidth) }; }).filter((m) => m.at[2] > 0),
      tiles: [...document.querySelectorAll('.rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')),
      account: document.querySelector('.rail-me .rail-waiting')?.getAttribute('aria-label') ?? null,
      // The open bot's own state, in the panel's Computer card; empty while a picked bot's page loads.
      card: document.querySelector('.computer-state')?.textContent ?? null,
      amber: amber ? getComputedStyle(amber).backgroundColor : null,
      railLeft: rail?.getBoundingClientRect().left ?? null, list: b?.getAttribute('aria-expanded') ?? null,
      sheet: document.querySelector('.convo-head .bot-pill')?.getAttribute('aria-expanded') ?? null, page: !!document.querySelector('.bot-page'),
    };
  }, sel);
  // The page as it is once `want` holds; `late` says what did not come, and every check and precondition asks that it is null.
  const reach = async (want, what, sel, ms = 5000) => {
    const late = await until(async () => want(await look(sel)), ms, what).then(() => null, (e) => e.message);
    return { ...(await look(sel)), late };
  };
  const set = async (what, want, sel) => { const l = await reach(want, what, sel, 15000); precondition(what, !l.late && want(l), l); return l; };
  // A bot's state, said by the fleet stream and then `seen` on the page. Right before, the page shows the bot as `before` says:
  // its tile is there and reads what it should. A tile that is missing does not do, as it could turn up later by something else.
  // Answers the page as it was then.
  const says = async (bot, state, before, seen, sel) => {
    const was = await look(sel);
    precondition(`the page shows ${bot.name} as it should be right before it is ${state}`, before(was) && !seen(was), was);
    flip(bot.session, state);
    await set(`the page shows ${bot.name} ${state}`, seen, sel);
    return was;
  };
  // The same, and what it does to Bots: `from` right before, `to` after. A mark that went, or came, by something else is no `ok`.
  const turns = async (bot, state, before, seen, from, to, sel) => {
    const was = await says(bot, state, before, seen, sel);
    const now = await reach(to, `Bots after ${bot.name} is ${state}`, sel);
    return { ok: from(was) && !now.late && to(now), was, now };
  };
  // A press on what stands still, in sight, with nothing over it, while `from` holds. Answers the page as it was right before.
  const press = async (sel, from, on) => {
    let at = null;
    const late = await until(async () => {
      const now = await ev((s) => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); if (!r?.width) return null; const x = r.x + r.width / 2, y = r.y + r.height / 2; return e.contains(document.elementFromPoint(x, y)) ? [x, y] : null; }, sel);
      const still = !!now && String(now) === String(at);
      at = now;
      return still;
    }, 5000, `${sel} to stand still`).then(() => null, (e) => e.message);
    const was = await look(on);
    precondition(`${sel} can be pressed, from the state it is to change`, !late && from(was), { at, late, was });
    await click(...at);
    return was;
  };
  const waits = `${second.name}, Waiting for you`, works = `${second.name}, Working`, unread = `${second.name}, Unread activity`;
  const tile = (label) => (l) => l.tiles.includes(label);
  const card = (word) => (l) => l.card === word;
  const plain = (l) => l.name === 'Bots' && l.marks.length === 0;
  const waiting = (l) => l.name === 'Bots, Waiting for you' && l.marks.length === 1 && !!l.amber && l.marks[0].fill === l.amber && l.marks[0].ring > 0;
  const dotted = (l) => l.name === 'Bots, Unread activity' && l.marks.length === 1 && l.marks[0].ring === 0;
  const inPlace = (l) => String(l.box) === '12,12,36,36';
  // Bots like that, at 390 with `bot` open.
  const on = (bot, like) => (l) => l.w === 390 && l.header === bot.name && like(l);
  const load = async (what, more) => {
    await open(`${base}/?bot=${first.id}`);
    return set(`${first.name}'s page is open at 390 with nothing on Bots, ${what}`, (l) => on(first, plain)(l) && l.list === 'false' && l.sheet === 'false' && !l.page && more(l));
  };
  // The window's own width and height, before this rule changes them: on a page loaded anew, as the one they are compared with at
  // the end is, so a size that an earlier rule has just let go of is not read for it.
  await open(`${base}/?bot=${first.id}`);
  const own = await ev(() => [innerWidth, innerHeight]);
  let hid; // what the browser held of hidden bots, once this rule has changed it

  try {
    await windowFocus(true);
    await size(390);
    await load(`${second.name}'s tile is plain, and ${first.name}'s card reads Asleep`, (l) => tile(second.name)(l) && card('Asleep')(l));
    // Read once the page has heard the stream: before that, nothing is marked whatever is so.
    await says(second, 'working', tile(second.name), tile(works));
    await says(second, 'idle', tile(works), tile(second.name));
    const start = await look();
    check('control: at 390 with no bot waiting the button is Bots, 36 round in its corner, with no mark', on(first, plain)(start) && inPlace(start), start);

    // The open bot itself: its card says that it waits. The stream is read in order, and `second` is heard after it.
    await says(first, 'blocked', card('Asleep'), card('Waiting for you'));
    await says(second, 'working', tile(second.name), tile(works));
    const itself = await look();
    check(`control: ${first.name}, the open bot, waits: Bots has no mark for it`, on(first, plain)(itself) && itself.card === 'Waiting for you', itself);
    await says(first, 'idle', card('Waiting for you'), card('Asleep'));
    await says(second, 'idle', tile(works), tile(second.name));

    // Another bot.
    const asks = await turns(second, 'blocked', tile(second.name), tile(waits), on(first, plain), on(first, waiting));
    check(`${second.name} waits while ${first.name} is open at 390: the button reads 'Bots, Waiting for you', with the tile's mark in a ring, and keeps its size and place`, asks.ok && inPlace(asks.was) && inPlace(asks.now), asks);
    for (const width of [600, 1040]) {
      await size(width);
      const wide = await reach((l) => l.w === width && l.box?.[2] === 0 && l.railLeft === 0, `the rail beside the conversation at ${width}`);
      check(`control: at ${width} there is no Bots button, and the waiting mark is on ${second.name}'s tile in the rail`, !wide.late && wide.marks.length === 0 && wide.tiles.includes(waits) && !!wide.amber, wide);
    }
    await size(599);
    const under = await reach((l) => l.w === 599 && inPlace(l) && waiting(l), 'Bots at 599');
    check("at 599 the button is there again, and reads 'Bots, Waiting for you'", !under.late && inPlace(under) && waiting(under), under);
    await size(390);
    await set('the window is 390 wide again, with Bots in its place', (l) => l.w === 390 && inPlace(l));
    const answered = await turns(second, 'idle', tile(waits), tile(second.name), on(first, waiting), on(first, plain));
    check(`${second.name} is answered, wherever that was done: the mark, there until then, is gone, and the button is Bots`, answered.ok, answered);

    // On the bot's own page, which has the same button over the conversation's.
    await press('.convo-head .bot-pill', (l) => l.w === 390 && l.sheet === 'false' && !l.page);
    await set('the panel is open, the page is not', (l) => l.sheet === 'true' && !l.page);
    await press('aside.details button[aria-label="Bot settings"]', (l) => l.w === 390 && l.sheet === 'true' && !l.page);
    await set("the bot's page is open, with nothing on its Bots", (l) => l.page && plain(l) && inPlace(l), PAGE);
    const onPage = (like) => (l) => l.page && on(first, like)(l) && inPlace(l);
    const there = await turns(second, 'blocked', tile(second.name), tile(waits), onPage(plain), onPage(waiting), PAGE);
    check(`on the bot's page the button reads 'Bots, Waiting for you' too, with the mark, in the same place`, there.ok, there);
    const goes = await turns(second, 'working', tile(waits), tile(works), onPage(waiting), onPage(plain), PAGE);
    check(`${second.name} goes on with its work: the mark on the page's Bots, there until then, is gone`, goes.ok, goes);
    await says(second, 'idle', tile(works), tile(second.name));

    // The waiting bot opened from the list is no longer another bot; the one left behind is.
    await load(`and ${second.name}'s tile is plain`, tile(second.name));
    await says(second, 'blocked', tile(second.name), tile(waits));
    await press(PHONE, (l) => on(first, tile(waits))(l) && l.list === 'false');
    await set('the list of bots is open', (l) => l.list === 'true' && l.railLeft === 0);
    const listed = await press(`.rail-list .rail-tile[aria-label="${waits}"]`, (l) => on(first, tile(waits))(l) && l.list === 'true');
    // Read on its loaded page: only there the card says that it waits. While the pick loads the card is empty.
    const its = (l) => on(second, plain)(l) && l.list === 'false' && l.card === 'Waiting for you';
    const opened = await reach(its, `${second.name}'s page, with no mark on Bots`, PHONE, 15000);
    check(`${second.name} opened from the list while it waits: the mark, there until then, is not on Bots on its own page`, waiting(listed) && !opened.late && its(opened), { listed, opened });
    await set(`${first.name}'s tile, no longer the open one, is there and plain`, tile(first.name));
    const other = await turns(first, 'blocked', tile(first.name), tile(`${first.name}, Waiting for you`), on(second, plain), on(second, waiting));
    check(`then ${first.name} waits, and Bots on ${second.name}'s page says so`, other.ok, other);
    await says(first, 'idle', tile(`${first.name}, Waiting for you`), tile(first.name));
    await says(second, 'idle', card('Waiting for you'), card('Asleep'));

    // Unread alone, as before; both, and waiting comes first; then the dot again.
    await load(`and ${second.name}'s tile is plain`, tile(second.name));
    await windowFocus(false);
    await set('the window has no focus', (l) => !l.focused);
    await says(second, 'working', tile(second.name), tile(works));
    const away = (like) => (l) => !l.focused && on(first, like)(l) && inPlace(l);
    const dot = await turns(second, 'idle', tile(works), tile(unread), away(plain), away((l) => dotted(l) && String(l.marks[0].at) === '26,2,8,8'));
    check("control: unread alone is as before: 'Bots, Unread activity', and a dot of 8 with no ring at 26,2 on the button", dot.ok, dot);
    const both = await turns(second, 'blocked', tile(unread), tile(`${unread}, Waiting for you`), away(dotted), away((l) => waiting(l) && l.marks[0].at[2] > 8));
    check('unread and waiting: Bots says waiting, and its mark is told from the dot by its size and its ring, not by its colour alone',
      both.ok && both.was.marks[0].at[2] === 8 && both.now.marks[0].fill !== both.was.marks[0].fill, both);
    const again = await turns(second, 'idle', tile(`${unread}, Waiting for you`), tile(unread), away(waiting), away(dotted));
    check('answered and still unread: the mark, there until then, gives way to the dot', again.ok, again);
    const unseenYet = await look();
    await windowFocus(true);
    const read = await reach((l) => l.focused && on(first, plain)(l), 'the dot to go');
    check('control: the window gets the focus: the dot, there until then, is gone', away(dotted)(unseenYet) && !read.late && read.focused && on(first, plain)(read), { unseenYet, read });

    // Hidden from the rail: no tile, the mark is on the account button, off the screen as well.
    const hidden = (account) => (l) => l.tiles.includes(first.name) && !l.tiles.some((t) => t.split(', ')[0] === second.name) && l.account === account;
    const calm = hidden(null), marked = hidden('Waiting for you in a hidden bot');
    hid = await ev((k) => localStorage.getItem(k), HIDDEN);
    await ev(([k, v]) => localStorage.setItem(k, v), [HIDDEN, JSON.stringify([second.id])]);
    await load(`and ${second.name} is hidden: no tile, and no mark on the account button`, calm);
    const unseen = await turns(second, 'blocked', calm, marked, on(first, plain), on(first, waiting));
    check(`${second.name} hidden from the rail waits: Bots says so`, unseen.ok, unseen);
    // Both marks at the same moment: the account button's may not come back while Bots loses its own.
    const done = await turns(second, 'idle', marked, calm, on(first, waiting), (l) => on(first, plain)(l) && calm(l));
    check('and with it answered the mark, there until then, is gone, and the account button has none either', done.ok, done);
  } finally {
    for (const bot of [first, second]) flip(bot.session, 'idle');
    // Each is put back whatever becomes of the others. One that could not be is a red of its own, never a throw: that would hide
    // why the rule stopped. The page is loaded anew last, so no list, bot's page or mark is left on it, and the panel is the normal
    // one of a desktop window: open beside the conversation, as after any load at that size (routes/index.tsx panelOpen).
    const undone = [];
    for (const [what, undo] of [
      ['the hidden bots', async () => { if (hid !== undefined) await ev(([k, v]) => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)), [HIDDEN, hid]); }],
      ["the window's size", () => page.send('Emulation.clearDeviceMetricsOverride')],
      ['the focus', () => windowFocus(true)],
      ['the pointer, off the tiles', () => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400, y: 740 })],
      ['the page', () => open(`${base}/?bot=${first.id}`)],
      ['what the page then shows', async () => {
        const shut = (l) => l.w === own[0] && l.h === own[1] && l.focused && l.header === first.name && l.list === 'false' && !l.page && plain(l);
        const l = await reach(shut, 'the page as it was', PHONE, 15000);
        const kept = hid === undefined ? undefined : await ev((k) => localStorage.getItem(k), HIDDEN);
        if (l.late || !shut(l) || kept !== hid) throw new Error(JSON.stringify({ l, own, kept, hid }));
      }],
    ]) await undo().catch((e) => undone.push(`${what}: ${e.message}`));
    check("control: the hidden bots, the window's width, height and focus, and the page are as they were", !undone.length, undone);
  }
}
