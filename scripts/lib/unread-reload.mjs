// A bot's unread dot outlives a reload (chat/unread-kept.ts, localStorage barkbot.botSeen.<bot id>):
// Ada, then Bea, are opened, so each has a seen time; the stand-in adds a later reply row to Ada;
// a reload on Bea shows Ada's tile as Unread activity and the tab '(1) Bea · BarkBot'; opening Ada
// (a DOM click, so the window keeps no focus) clears both. Control: with no new row, a reload on
// Bea shows no dot. Before, the dots were React state only and every reload cleared them.
// Run on the picking-a-bot stand-in (behaviour.mjs); its rows are put back after; leaves focus on.
export async function unreadReload({ check, precondition, ev, open, reload, base, until, wait, windowFocus, live, stub, first, second }) {
  const ago = (ms) => new Date(Date.now() - ms).toISOString();
  const keptRows = { a: stub.rowsBy.get(first.session), b: stub.rowsBy.get(second.session) };
  const state = stub.stateBy.get(first.session);
  const rowsA = [{ seq: 1, role: 'user', source_markdown: 'apples please', inserted_at: ago(120000) }, { seq: 2, role: 'assistant', source_markdown: 'Here are the apples.', inserted_at: ago(60000) }];
  stub.rowsBy.set(first.session, rowsA);
  stub.rowsBy.set(second.session, [{ seq: 1, role: 'user', source_markdown: 'bananas please', inserted_at: ago(120000) }, { seq: 2, role: 'assistant', source_markdown: 'Here are the bananas.', inserted_at: ago(60000) }]);
  const look = () => ev((n) => ({
    title: document.title,
    icon: decodeURIComponent(document.querySelector('link[rel="icon"]')?.href ?? '').includes('<svg') ?
      (decodeURIComponent(document.querySelector('link[rel="icon"]').href).includes('<circle cx="25" cy="7" r="6"') ? 'dot' : 'plain') : null,
    preview: document.querySelector('.preview-name')?.textContent === n ? document.querySelector('.preview-line')?.textContent : null,
    time: document.querySelector('.preview-when')?.textContent ?? null,
    label: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')).find((l) => l.split(', ')[0] === n) ?? null,
  }), first.name);
  const seen = (id) => ev((id) => localStorage.getItem(`barkbot.botSeen.${id}`), id);
  const plain = (s) => s.label === first.name && s.title === `${second.name} · BarkBot` && s.icon === 'plain';
  const marked = (s) => s.label === `${first.name}, Unread activity` && s.title === `(1) ${second.name} · BarkBot` && s.icon === 'dot';
  const preview = async (words, time) => {
    // The keyboard preview works even while the window focus is stubbed away.
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n).focus(), first.name);
    await until(async () => { const s = await look(); return s.preview === words && s.time === time; }, 5000, 'the actual preview and time');
    await wait(200);
    return look();
  };
  const flip = (agent_state) => {
    precondition('one live fleet stream', stub.fleets.length === 1, { open: stub.fleets.length });
    stub.stateBy.set(first.session, agent_state);
    stub.fleets[0].write(`event: state\ndata: ${JSON.stringify({ session_id: first.session, agent_state })}\n\n`);
  };
  const onBea = async () => {
    await reload();
    await until(async () => (await live()).header === second.name, 15000, `${second.name}'s page`).catch(() => {});
  };
  try {
    await windowFocus(true);
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await seen(first.id)), 15000, `${first.name} seen`).catch(() => {});
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
    await until(async () => (await live()).header === second.name && !!(await seen(second.id)), 10000, `${second.name} seen`).catch(() => {});
    await windowFocus(false);
    precondition(`${first.name} then ${second.name} opened, each with a seen time kept, the window unfocused`, (await live()).header === second.name && !!(await seen(first.id)) && !!(await seen(second.id)) && !(await ev(() => document.hasFocus())), { header: (await live()).header, a: await seen(first.id), b: await seen(second.id) });

    // Control: nothing new for Ada, so a reload shows no dot.
    await onBea();
    await wait(1500);
    const quiet = await look();
    check(`control: with no new row a reload on ${second.name} shows ${first.name}'s tile with no dot and the tab '${second.name} · BarkBot'`, quiet.label === first.name && quiet.title === `${second.name} · BarkBot`, quiet);

    const after = Math.max(Date.now(), Number(await seen(first.id))) + 1000;
    const own = { seq: 3, role: 'user', source_markdown: 'Another basket please.', inserted_at: new Date(after).toISOString() };
    stub.rowsBy.set(first.session, [...rowsA, own]);
    await onBea();
    const mine = await preview(own.source_markdown, 'now');
    const baseline = Number(await seen(first.id));
    check('your later words and time are on the tile after reload, with no unread label, title count or icon dot',
      plain(mine) && baseline === after && !(await ev(() => document.hasFocus())), { mine, baseline, after });

    const reply = { seq: 4, role: 'assistant', source_markdown: 'More apples are here.', inserted_at: new Date(after + 1000).toISOString() };
    stub.rowsBy.set(first.session, [...rowsA, own, reply]);
    await onBea();
    await until(async () => /Unread activity/.test((await look()).label ?? ''), 8000, `${first.name}'s dot`).catch(() => {});
    await wait(300);
    const dotted = await look();
    check(`a later reply row in ${first.name}'s conversation: a reload on ${second.name} shows '${first.name}, Unread activity' and the tab '(1) ${second.name} · BarkBot'`, marked(dotted), dotted);

    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), first.name);
    await until(async () => (await live()).header === first.name && (await look()).title === `${first.name} · BarkBot`, 10000, `${first.name}'s page`).catch(() => {});
    await wait(300);
    const read = { header: (await live()).header, ...(await look()), focus: await ev(() => document.hasFocus()) };
    check(`opening ${first.name} clears its dot and the count: '${first.name} · BarkBot'`, read.header === first.name && read.label === first.name && read.title === `${first.name} · BarkBot` && read.icon === 'plain' && !read.focus, read);

    // With no previous seen time an own row still establishes the baseline, even
    // while Working covers its words. Further timed rows follow the live rule.
    await windowFocus(true);
    stub.rowsBy.set(first.session, [...rowsA, own]);
    stub.stateBy.set(first.session, 'working');
    await open(`${base}/?bot=${second.id}`);
    await until(async () => (await look()).label === `${first.name}, Working` && Number(await seen(first.id)) === after, 8000, 'the initial user row seen during work');
    const start = await look();
    check('the first own row during work has a seen time and a plain icon', start.icon === 'plain' && start.title === `${second.name} · BarkBot`, start);
    stub.rowsBy.set(first.session, [...rowsA, own, reply]);
    flip('idle');
    await until(async () => Number(await seen(first.id)) === after + 1000, 5000, 'the next live preview weighed');
    const focused = await look();
    check('a focused live reply after a user baseline stays quiet', plain(focused), focused);
    await windowFocus(false);
    flip('working');
    await until(async () => (await look()).label === `${first.name}, Working`, 5000, 'the next live turn');
    stub.rowsBy.set(first.session, [...rowsA, own, reply, { ...reply, seq: 5, source_markdown: 'Another basket.', inserted_at: new Date(after + 2000).toISOString() }]);
    flip('idle');
    await until(async () => marked(await look()), 5000, 'the live dot and count');
    const unfocused = await look();
    await windowFocus(true);
    const cleared = await look();
    check('an unfocused live reply marks once and focus clears it', marked(unfocused) && plain(cleared), { unfocused, cleared });

    const untimed = { seq: 6, role: 'assistant', source_markdown: 'No clock here.' };
    stub.rowsBy.set(first.session, [...rowsA, untimed]);
    await onBea();
    const missing = await preview(untimed.source_markdown, null);
    check('a row without a time does not restore a mark', plain(missing), missing);
    // The first timed read now finds storage unavailable for this bot.
    await ev((id) => {
      const key = 'barkbot.botSeen.' + id, get = Storage.prototype.getItem;
      window.__refusedSeen = 0;
      window.__restoreSeen = () => { Storage.prototype.getItem = get; };
      Storage.prototype.getItem = function (k) {
        if (k === key) { window.__refusedSeen++; throw new DOMException('Blocked', 'SecurityError'); }
        return get.call(this, k);
      };
    }, first.id);
    flip('working');
    await until(async () => (await look()).label === `${first.name}, Working`, 5000, 'working with storage unavailable');
    stub.rowsBy.set(first.session, [...rowsA, untimed, { ...reply, seq: 7, inserted_at: new Date(after + 3000).toISOString() }]);
    flip('idle');
    await until(() => ev(() => window.__refusedSeen > 0), 5000, 'a refused seen-time read');
    const blocked = await preview(reply.source_markdown, 'now');
    check('a timed reply with no access to the kept time is quiet', plain(blocked), blocked);
  } finally {
    await ev(() => window.__restoreSeen?.()).catch(() => {});
    if (state === undefined) stub.stateBy.delete(first.session); else stub.stateBy.set(first.session, state);
    if (keptRows.a) stub.rowsBy.set(first.session, keptRows.a); else stub.rowsBy.delete(first.session);
    if (keptRows.b) stub.rowsBy.set(second.session, keptRows.b); else stub.rowsBy.delete(second.session);
    await windowFocus(true);
  }
}
