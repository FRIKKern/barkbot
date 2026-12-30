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
  const rowsB = [{ seq: 1, role: 'user', source_markdown: 'bananas please', inserted_at: ago(120000) }, { seq: 2, role: 'assistant', source_markdown: 'Here are the bananas.', inserted_at: ago(60000) }];
  const look = (bot = first) => ev(({ name: n, id }) => ({
    page: performance.timeOrigin, focus: document.hasFocus(),
    dot: !!document.querySelector(`[data-bot="${id}"] .rail-tile .unread`),
    line: document.querySelector(`[data-bot="${id}"] .rail-tile`)?.getAttribute('aria-description') ?? '',
    title: document.title,
    icon: decodeURIComponent(document.querySelector('link[rel="icon"]')?.href ?? '').includes('<svg') ?
      (decodeURIComponent(document.querySelector('link[rel="icon"]').href).includes('<circle cx="25" cy="7" r="6"') ? 'dot' : 'plain') : null,
    preview: document.querySelector('.preview-name')?.textContent === n ? document.querySelector('.preview-line')?.textContent : null,
    time: document.querySelector('.preview-when')?.textContent ?? null,
    label: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => t.getAttribute('aria-label')).find((l) => l.split(', ')[0] === n) ?? null,
  }), bot);
  const seen = (id) => ev((id) => localStorage.getItem(`barkbot.botSeen.${id}`), id);
  const plain = (s) => !s.dot && s.label === first.name && s.title === `${second.name} · BarkBot` && s.icon === 'plain';
  const marked = (s) => s.dot && s.label === `${first.name}, Unread activity` && s.title === `(1) ${second.name} · BarkBot` && s.icon === 'dot';
  const preview = async (words, time) => {
    // The keyboard preview works even while the window focus is stubbed away.
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n).focus(), first.name);
    await until(async () => { const s = await look(); return s.preview === words && s.time === time; }, 5000, 'the actual preview and time');
    await wait(200);
    return look();
  };
  const flip = (agent_state, session_id = first.session) => {
    precondition('one live fleet stream', stub.fleets.length === 1, { open: stub.fleets.length });
    stub.stateBy.set(session_id, agent_state);
    stub.fleets[0].write(`event: state\ndata: ${JSON.stringify({ session_id, agent_state })}\n\n`);
  };
  const onBea = async () => {
    const before = await look();
    precondition('reloading on Bea', (await live()).header === second.name, before);
    await reload();
    await until(async () => (await look()).page !== before.page && (await live()).header === second.name, 15000, `${second.name}'s new page`);
    precondition('reload kept window focus unchanged', (await look()).focus === before.focus, before);
  };
  // Nothing to preview on the first load. Only the real first send can start this conversation.
  const firstTurn = async (mode) => {
    const key = 'barkbot.bot.' + first.id, words = 'Hello ' + mode, answer = 'First reply ' + mode;
    const fresh = { prefs: new Map(stub.prefs), sessions: stub.sessions.filter((s) => s.id !== first.session),
      rowsBy: new Map(stub.rowsBy), stateBy: new Map(stub.stateBy), failCreate: mode === 'failed',
      sent: [], to: [], made: [], bodies: [], writes: [], keyed: [], idem: new Map() };
    const saved = Object.fromEntries(Object.keys(fresh).map((k) => [k, stub[k]]));
    const later = Date.parse('2100-01-01T00:00:00Z');
    try {
      Object.assign(stub, fresh);
      stub.prefs.set(key, { ...saved.prefs.get(key), session_id: null });
      const fleets = stub.fleetOpens, previous = (await look()).page;
      await open(`${base}/?bot=${first.id}`);
      const old = Date.parse(rowsB[1].inserted_at);
      await until(async () => (await look()).page !== previous && (await live()).header === first.name && Number(await seen(second.id)) === old, 15000, 'Ada open and Bea’s old reply weighed');
      const start = await look();
      precondition('no conversation, preview or seen time for Ada', stub.prefs.get(key).session_id === null && await seen(first.id) === null &&
        start.focus && !start.dot && !start.line && start.label === first.name, start);
      const bea = await look(second);
      check('a never-opened bot’s old reply gives no dot or count', (await live()).tiles.includes(second.name) && !bea.dot &&
        bea.line.startsWith(rowsB[1].source_markdown) && start.title === `${first.name} · BarkBot` && start.icon === 'plain', { start, bea });
      if (mode === 'later') await ev(({ id, later }) => localStorage.setItem('barkbot.botSeen.' + id, String(later)), { id: first.id, later });
      await ev((text) => { document.querySelector('.prompt').focus(); document.execCommand('insertText', false, text); }, words);
      const ready = await ev(() => ({ text: document.querySelector('.prompt').innerText.trim(), refused: !!document.querySelector('.composer-refused'),
        focused: document.activeElement === document.querySelector('.prompt'), bubble: !!document.querySelector('.bubble-user') }));
      precondition('first Enter with fresh words and no earlier attempt', ready.focused && ready.text === words && !ready.refused && !ready.bubble &&
        !stub.made.length && !stub.sent.length && !stub.to.length && stub.prefs.get(key).session_id === null &&
        await seen(first.id) === (mode === 'later' ? String(later) : null), ready);
      await ev(() => document.querySelector('.prompt').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })));
      if (mode === 'failed') {
        await until(() => ev(() => /could not make it/.test(document.querySelector('.composer-refused')?.textContent ?? '')), 15000, 'the opening refused');
        check('a refused opening keeps no seen time', !stub.made.length && !stub.sent.length && stub.prefs.get(key).session_id === null &&
          await seen(first.id) === null, await seen(first.id));
        return;
      }
      await until(() => stub.sent.length > 0 && ev((text) => document.querySelector('.bubble-user:not([data-sending])')?.textContent.includes(text), words),
        15000, 'the first send accepted and shown');
      const id = stub.made[0], started = Date.parse(stub.sessions.find((s) => s.id === id)?.inserted_at);
      precondition('one message to the newly saved conversation', stub.made.length === 1 && Number.isFinite(started) && stub.prefs.get(key).session_id === id &&
        stub.sent.length === 1 && stub.sent[0].content === words && stub.to[0] === id, { id, started, words });
      const initial = await seen(first.id);
      if (mode === 'later') {
        check('opening never moves a later seen time back', later > started && initial === String(later), { started, initial });
        return;
      }
      await until(async () => stub.fleetOpens > fleets && stub.fleets.length === 1 && (await live()).tiles.includes(second.name), 10000, 'new fleet stream and Bea available');
      flip('working', id);
      const leaving = await look();
      precondition('leaving Ada before any reply', (await live()).header === first.name && leaving.focus && !stub.rowsBy.has(id) &&
        !leaving.dot && !leaving.line.includes(answer) && leaving.title === `${first.name} · BarkBot` && leaving.icon === 'plain', leaving);
      await ev((id) => document.querySelector(`[data-bot="${id}"] .rail-tile`).click(), second.id);
      await until(async () => {
        const s = await look();
        return (await live()).header === second.name && s.label === first.name + ', Working' && s.title === `${second.name} · BarkBot` && s.icon === 'plain';
      }, 15000, 'Ada working on Bea’s page');
      const away = mode === 'away';
      if (away) await windowFocus(false);
      const working = await look();
      precondition('no reply, dot or count before the first turn ends', working.focus === !away && !working.dot && !working.line.includes(answer) && await seen(first.id) === initial &&
        working.label === first.name + ', Working' && working.title === `${second.name} · BarkBot` && working.icon === 'plain', working);
      const at = started + 2000;
      stub.rowsBy.set(id, [{ seq: 1, role: 'user', source_markdown: words, inserted_at: new Date(started + 1000).toISOString() },
        { seq: 2, role: 'assistant', source_markdown: answer, inserted_at: new Date(at).toISOString() }]);
      flip('idle', id);
      await until(async () => {
        const s = await look();
        return s.line.startsWith(answer) && (away ? marked(s) : Number(await seen(first.id)) === at);
      }, 10000, 'the first reply preview and its live unread decision');
      const arrived = await look();
      if (!away) {
        check('a focused first reply on another tile stays quiet', arrived.focus && plain(arrived) && arrived.line.startsWith(answer), arrived);
        return;
      }
      precondition('the first reply is marked before reload without focus', marked(arrived) && !arrived.focus &&
        arrived.line.startsWith(answer) && await seen(first.id) === initial, arrived);
      await onBea();
      // Before the fix the new page records the reply itself as seen. Wait for either decision.
      await until(async () => {
        const s = await look();
        return s.line.startsWith(answer) && (marked(s) || Number(await seen(first.id)) === at);
      }, 15000, 'the new page has weighed the same reply');
      const restored = await look(), kept = await seen(first.id);
      precondition('still away on the new page with the same first reply', !restored.focus && restored.page !== arrived.page && restored.line.startsWith(answer), restored);
      await windowFocus(true);
      await until(async () => plain(await look()) && Number(await seen(first.id)) === at, 10000, 'the reply read on focus');
      const read = await look();
      check('the first reply keeps its dot and tab count across a reload until focus returns',
        marked(restored) && initial === String(started) && kept === initial && read.focus && plain(read) && read.line.startsWith(answer),
        { arrived, restored, started, initial, kept, read });
    } finally {
      Object.assign(stub, saved);
      await windowFocus(true);
      if (mode === 'failed') await ev(() => document.querySelector('.prompt')?.blur());
      if (mode === 'later') await ev((id) => localStorage.removeItem('barkbot.botSeen.' + id), first.id);
    }
  };
  try {
    stub.rowsBy.set(first.session, rowsA);
    stub.rowsBy.set(second.session, rowsB);
    await windowFocus(true);
    await firstTurn('failed');
    await firstTurn('later');
    await firstTurn('focused');
    await firstTurn('away');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && !!(await seen(first.id)), 15000, `${first.name} seen`);
    const ada = await look();
    precondition('Bea available from Ada', (await live()).tiles.includes(second.name) && ada.focus && !ada.dot && ada.label === first.name &&
      ada.title === `${first.name} · BarkBot` && ada.icon === 'plain', ada);
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
    await until(async () => (await live()).header === second.name && !!(await seen(second.id)), 10000, `${second.name} seen`);
    await windowFocus(false);
    precondition(`${first.name} then ${second.name} opened, each with a seen time kept, the window unfocused`, (await live()).header === second.name && !!(await seen(first.id)) && !!(await seen(second.id)) && !(await ev(() => document.hasFocus())), { header: (await live()).header, a: await seen(first.id), b: await seen(second.id) });

    // Control: nothing new for Ada, so a reload shows no dot.
    const unchanged = await look();
    precondition('Ada’s old reply is already quiet', plain(unchanged) && unchanged.line.startsWith(rowsA[1].source_markdown), unchanged);
    await onBea();
    await until(async () => (await look()).line.startsWith(rowsA[1].source_markdown), 10000, 'the old reply on the new page');
    await wait(1500);
    const quiet = await look();
    check(`control: with no new row a reload on ${second.name} shows ${first.name}'s tile with no dot and the tab '${second.name} · BarkBot'`,
      plain(quiet) && !quiet.focus && quiet.line.startsWith(rowsA[1].source_markdown), quiet);

    const after = Math.max(Date.now(), Number(await seen(first.id))) + 1000;
    const own = { seq: 3, role: 'user', source_markdown: 'Another basket please.', inserted_at: new Date(after).toISOString() };
    stub.rowsBy.set(first.session, [...rowsA, own]);
    await onBea();
    await until(async () => Number(await seen(first.id)) === after, 8000, 'the own row weighed');
    const mine = await preview(own.source_markdown, 'now');
    const baseline = Number(await seen(first.id));
    check('your later words and time are on the tile after reload, with no unread label, title count or icon dot',
      plain(mine) && baseline === after && !(await ev(() => document.hasFocus())), { mine, baseline, after });

    const reply = { seq: 4, role: 'assistant', source_markdown: 'More apples are here.', inserted_at: new Date(after + 1000).toISOString() };
    precondition('only the own row before the reply', plain(mine) && mine.line.startsWith(own.source_markdown) && baseline === after && !mine.focus, mine);
    stub.rowsBy.set(first.session, [...rowsA, own, reply]);
    await onBea();
    await until(async () => { const s = await look(); return marked(s) && s.line.startsWith(reply.source_markdown); }, 8000, `${first.name}'s reply, dot and count`);
    const dotted = await look();
    check(`a later reply row in ${first.name}'s conversation: a reload on ${second.name} shows '${first.name}, Unread activity' and the tab '(1) ${second.name} · BarkBot'`, marked(dotted), dotted);

    precondition('opening the marked Ada from Bea without focus', marked(dotted) && !dotted.focus && (await live()).header === second.name &&
      Number(await seen(first.id)) === baseline, dotted);
    await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), first.name);
    await until(async () => {
      const s = await look();
      return (await live()).header === first.name && s.title === `${first.name} · BarkBot` && s.label === first.name && s.icon === 'plain' &&
        !s.dot && Number(await seen(first.id)) >= after + 1000;
    }, 10000, `${first.name}'s page`);
    const read = { header: (await live()).header, ...(await look()), focus: await ev(() => document.hasFocus()) };
    check(`opening ${first.name} clears its dot and the count: '${first.name} · BarkBot'`, read.header === first.name && read.label === first.name && read.title === `${first.name} · BarkBot` && read.icon === 'plain' && !read.focus, read);

    // With no previous seen time an own row still establishes the baseline, even
    // while Working covers its words. Further timed rows follow the live rule.
    await windowFocus(true);
    stub.rowsBy.set(first.session, [...rowsA, own]);
    stub.stateBy.set(first.session, 'working');
    const fleets = stub.fleetOpens;
    await open(`${base}/?bot=${second.id}`);
    await until(async () => stub.fleetOpens > fleets && stub.fleets.length === 1 && (await look()).label === `${first.name}, Working` &&
      Number(await seen(first.id)) === after, 10000, 'the initial user row seen during work');
    const start = await look();
    check('the first own row during work has a seen time and a plain icon', start.focus && !start.dot && start.icon === 'plain' && start.title === `${second.name} · BarkBot`, start);
    stub.rowsBy.set(first.session, [...rowsA, own, reply]);
    flip('idle');
    await until(async () => Number(await seen(first.id)) === after + 1000, 5000, 'the next live preview weighed');
    const focused = await look();
    check('a focused live reply after a user baseline stays quiet', focused.focus && plain(focused) && focused.line.startsWith(reply.source_markdown), focused);
    await windowFocus(false);
    flip('working');
    await until(async () => (await look()).label === `${first.name}, Working`, 5000, 'the next live turn');
    const working = await look();
    precondition('the last reply is still read before the next one', !working.focus && !working.dot && working.line.startsWith(reply.source_markdown) &&
      working.title === `${second.name} · BarkBot` && working.icon === 'plain' && Number(await seen(first.id)) === after + 1000, working);
    const next = { ...reply, seq: 5, source_markdown: 'Another basket.', inserted_at: new Date(after + 2000).toISOString() };
    stub.rowsBy.set(first.session, [...rowsA, own, reply, next]);
    flip('idle');
    await until(async () => { const s = await look(); return marked(s) && s.line.startsWith(next.source_markdown); }, 10000, 'the new live reply, dot and count');
    const unfocused = await look();
    precondition('the new reply is unread before focus', !unfocused.focus && marked(unfocused) && Number(await seen(first.id)) === after + 1000, unfocused);
    await windowFocus(true);
    await until(async () => plain(await look()) && Number(await seen(first.id)) === after + 2000, 8000, 'the live reply read and dot cleared on focus');
    const cleared = await look();
    check('an unfocused live reply marks once and focus clears it', marked(unfocused) && cleared.focus && plain(cleared) && cleared.line.startsWith(next.source_markdown), { unfocused, cleared });

    const untimed = { seq: 6, role: 'assistant', source_markdown: 'No clock here.' };
    stub.rowsBy.set(first.session, [...rowsA, untimed]);
    const beforeReload = stub.fleetOpens;
    await onBea();
    const missing = await preview(untimed.source_markdown, null);
    check('a row without a time does not restore a mark', plain(missing), missing);
    await until(() => stub.fleetOpens > beforeReload && stub.fleets.length === 1, 10000, 'only the new page’s fleet stream');
    // The first timed read now finds storage unavailable for this bot.
    await ev((id) => {
      const key = 'barkbot.botSeen.' + id, get = Storage.prototype.getItem;
      window.__refusedSeen = 0;
      window.__restoreSeen = () => { Storage.prototype.getItem = get; delete window.__refusedSeen; delete window.__restoreSeen; };
      Storage.prototype.getItem = function (k) {
        if (k === key) { window.__refusedSeen++; throw new DOMException('Blocked', 'SecurityError'); }
        return get.call(this, k);
      };
    }, first.id);
    flip('working');
    await until(async () => (await look()).label === `${first.name}, Working`, 5000, 'working with storage unavailable');
    const refused = await ev(() => window.__refusedSeen);
    precondition('no refused read before the timed row', refused === 0, { refused });
    stub.rowsBy.set(first.session, [...rowsA, untimed, { ...reply, seq: 7, inserted_at: new Date(Math.max(Date.now(), after + 3000)).toISOString() }]);
    flip('idle');
    await until(() => ev(() => window.__refusedSeen > 0), 5000, 'a refused seen-time read');
    const blocked = await preview(reply.source_markdown, 'now');
    check('a timed reply with no access to the kept time is quiet', plain(blocked), blocked);
  } finally {
    if (state === undefined) stub.stateBy.delete(first.session); else stub.stateBy.set(first.session, state);
    if (keptRows.a) stub.rowsBy.set(first.session, keptRows.a); else stub.rowsBy.delete(first.session);
    if (keptRows.b) stub.rowsBy.set(second.session, keptRows.b); else stub.rowsBy.delete(second.session);
    try { await ev(() => window.__restoreSeen?.()); } finally { await windowFocus(true); }
  }
}
