// Coming back after two minutes or more away shows While you were away (components/Away.tsx),
// naming each other bot that finished a turn meanwhile; a press on it opens that bot. `first` is
// open; document.hasFocus is stubbed and Date.now skewed in the page (the clock advanced 130 s).
// Control first: the same working-to-idle flip of `second` with the window focused shows no card.
// A second control: away for under two minutes, no card. It leaves the page's clock and focus as found.
export async function awayCard({ check, precondition, ev, open, base, until, wait, live, flip, stub, first, second }) {
  const card = () => ev(() => {
    const c = document.querySelector('.away');
    return c && { title: c.querySelector('.away-title')?.textContent ?? null, rows: [...c.querySelectorAll('.away-bot')].map((b) => b.textContent) };
  });
  const setup = () => ev(() => {
    window.__focused = true;
    document.hasFocus = () => window.__focused;
    if (!window.__realNow) { window.__realNow = Date.now.bind(Date); Date.now = () => window.__realNow() + (window.__skew ?? 0); }
    window.__skew = 0;
    // A blur heard before the stubs went in is ended here, so the control starts at home.
    window.dispatchEvent(new Event('focus'));
  });
  const leave = () => ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
  const back = (ms) => ev((s) => { window.__skew += s; window.__focused = true; window.dispatchEvent(new Event('focus')); }, ms);
  const endTurn = async () => {
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => !(await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s turn to end`).catch(() => {});
    await wait(300);
  };
  // A closed EventSource must still say Working until the snapshot on return.
  // Date.now is skewed in the page only. Store the row in that clock's interval.
  const reconnect = async (scenario) => {
    const sid = second.session, key = `rows:${sid}`;
    const prior = stub.rowsBy.get(sid), state = stub.stateBy.get(sid), refuse = stub.refuseFleet;
    const baseline = Date.now() - 300000;
    const row = (seq, role, text, at) => ({ seq, role, source_markdown: text, inserted_at: at });
    const initial = row(1, 'assistant', 'Before the break.', new Date(baseline).toISOString());
    const words = 'Packed during the break.';
    const reads = () => stub.rowReads.filter((r) => r.id === sid).length;
    const tile = async (label) => (await live()).tiles.includes(second.name + label);
    const inspect = () => ev((id) => ({
      rows: [...document.querySelectorAll('.away-bot')].map((r) => [r.querySelector('.away-name').textContent, r.querySelector('.away-line')?.textContent]),
      said: document.querySelector('.away-said')?.textContent,
      saved: JSON.parse(sessionStorage.getItem('barkbot.away') ?? '{}'),
      seen: Number(localStorage.getItem('barkbot.botSeen.' + id)),
      preview: document.querySelector(`.rail-list [data-bot="${id}"] .rail-tile`)?.getAttribute('aria-description'),
      alerts: window.__returnAlerts,
      phases: window.__returnPhases,
      title: document.title,
    }), second.id);
    const correct = (s) => s.rows.length === 1 && s.rows[0][0] === second.name && s.rows[0][1] === words &&
      s.said === `While you were away: ${second.name} replied` && s.saved[second.id] === 'replied' && Object.keys(s.saved).length === 1;
    const hold = ['open', 'dismiss', 'new work', 'leave again'].includes(scenario);
    const held = stub.heldShows.length;
    precondition('the stand-in can answer one preview normally', !stub.holdShow.has(key) && !stub.failShow.has(key) && !refuse, { key, refuse });
    try {
      stub.rowsBy.set(sid, [initial]);
      stub.stateBy.set(sid, 'idle');
      await open(`${base}/?bot=${first.id}`);
      await setup();
      await until(async () => stub.fleets.length === 1 && (await live()).header === first.name && (await inspect()).seen === baseline, 10000, 'one fleet and a settled timed preview');
      if (scenario === 'dismiss') {
        await leave();
        await endTurn();
        await back(130000);
        await until(async () => (await inspect()).saved[second.id] === 'replied', 4000, 'an earlier card to dismiss');
      }
      flip(sid, 'working');
      await until(() => tile(', Working'), 5000, 'Bea working before the connection drops');
      await leave();
      const from = await ev(() => Date.now());
      const refused = stub.fleetRefused, opens = stub.fleetOpens, count = reads();
      stub.refuseFleet = 20;
      stub.fleets[0].destroy();
      await until(() => !stub.fleets.length && stub.fleetRefused > refused, 8000, 'the dropped fleet and a refused reconnect');
      await wait(200);
      precondition('still away with Working and no connection', await tile(', Working') && !stub.fleets.length &&
        await ev(() => !document.hasFocus() && document.visibilityState === 'visible'), { scenario, opens });
      if (scenario === 'omitted') {
        // Reconnect while still away. Omit Bea from the whole snapshot only,
        // keeping her conversation available for the subsequent question.
        const fleet = stub.fleet;
        try {
          stub.fleet = null;
          stub.refuseFleet = 0;
          await ev(() => window.dispatchEvent(new Event('online')));
          await until(() => stub.fleets.length === 1 && stub.fleetOpens === opens + 1, 8000, 'one new fleet while away');
          stub.fleets[0].write('event: snapshot\ndata: {"sessions":[]}\n\n');
          await until(() => tile(', Unread activity'), 5000, 'the omission cleared Working before the question');
        } finally {
          stub.fleet = fleet;
        }
        flip(sid, 'blocked');
        await until(() => tile(', Unread activity, Waiting for you'), 5000, 'Bea waiting before return');
        await back(130000);
        await until(async () => (await inspect()).saved[second.id] === 'waiting', 3000, 'the waiting row kept').catch(() => {});
        const got = await inspect();
        const did = await ev(() => document.querySelector('.away-did')?.textContent);
        check('after a whole snapshot omits Bea, a new question still appears on return without a turn-end read',
          reads() === count && got.rows.length === 1 && got.rows[0][0] === second.name && did === 'is waiting for you' &&
          got.said === `While you were away: ${second.name} is waiting for you` && got.saved[second.id] === 'waiting', { got, did, reads: reads() - count });
        return;
      }
      const duration = scenario === 'short' ? 60000 : 130000;
      const at = scenario === 'bad time' ? 'not a date' : new Date(from + (scenario === 'later' ? 300000 : duration / 2)).toISOString();
      const own = scenario === 'own' || scenario === 'retry';
      const next = row(scenario === 'same seq' ? 1 : 2, own ? 'user' : 'assistant', own ? 'Pack these.' : words, at);
      stub.rowsBy.set(sid, next.seq === 1 ? [next] : [initial, next]);
      stub.stateBy.set(sid, 'idle'); // No flip. Only the next snapshot can report the end.
      if (hold) stub.holdShow.add(key);
      if (scenario === 'failed') stub.failShow.set(key, 503);
      await ev(() => {
        const original = Object.getOwnPropertyDescriptor(window, 'Notification');
        window.__returnAlerts = 0;
        class Note { static permission = 'granted'; constructor() { window.__returnAlerts++; } close() {} }
        Object.defineProperty(window, 'Notification', { configurable: true, value: Note });
        // Listen to the same snapshots as a follower without opening another stream.
        window.__returnPhases = [];
        const channel = new BroadcastChannel('barkbot.fleet /api/chat/events');
        channel.onmessage = ({ data }) => {
          if (data.kind === 'snapshot') window.__returnPhases.push(JSON.parse(data.data).phase);
        };
        window.__stopReturn = () => {
          channel.close();
          if (original) Object.defineProperty(window, 'Notification', original); else delete window.Notification;
        };
      });
      stub.refuseFleet = 0;
      await back(duration);
      await ev(() => document.dispatchEvent(new Event('visibilitychange')));
      await until(async () => stub.fleets.length === 1 && await tile('') && reads() > count, 8000, 'the snapshot and its turn-end read');
      if (hold) {
        await until(() => stub.heldShows.length > held, 4000, 'the preview held before delivery');
        stub.holdShow.delete(key);
        if (scenario === 'dismiss') {
          await ev(() => document.querySelector('.away-dismiss').click());
          await until(async () => !(await card()), 3000, 'card dismissed');
        } else if (scenario === 'open') {
          for (const bot of [second, first]) {
            await ev((n) => [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n).click(), bot.name);
            await until(() => ev((id) => document.querySelector('.convo .prompt')?.dataset.bot === id && !!document.querySelector('.convo [role=log]'), bot.id), 6000, 'the picked bot fully open');
          }
        } else if (scenario === 'new work') {
          flip(sid, 'working');
          await until(() => tile(', Working'), 5000, 'a later turn underway');
        } else await leave();
        const res = stub.heldShows[held];
        precondition('delivery still pending', !res.destroyed && !res.writableEnded, { scenario });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ messages: [initial, next] }));
      }
      if (own) {
        await until(async () => (await inspect()).seen === Date.parse(at), 4000, 'own preview accepted before retry');
        precondition('own row kept off the card', !(await card()), await inspect());
        if (scenario === 'retry') stub.rowsBy.set(sid, [initial, next, row(3, 'assistant', words, at)]);
      }
      if (own || scenario === 'failed') await until(() => reads() >= count + 2, 5000, 'the single retry');
      if (scenario !== 'failed') {
        const line = scenario === 'own' ? next.source_markdown : words;
        await until(async () => (await inspect()).preview?.startsWith(line), 5000, 'the accepted preview, even when no card is due');
      }
      const yes = scenario === 'during' || scenario === 'retry';
      if (yes) await until(async () => correct(await inspect()), 4000, 'one late reply').catch(() => {});
      await wait(450);
      if (scenario === 'leave again') await back(60000);
      const got = await inspect();
      const quiet = !got.rows.length && !got.said && !Object.keys(got.saved).length;
      const once = stub.fleets.length === 1 && stub.fleetOpens === opens + 1 && (scenario === 'open' || reads() - count === (own || scenario === 'failed' ? 2 : 1));
      check(`return before reconnect (${scenario}): ${yes ? 'one dated reply' : 'no late entry'} and one fleet`,
        once && (yes ? correct(got) : quiet) && got.title === `${first.name} · BarkBot` && (scenario === 'leave again' || got.alerts === 0),
        { got, reads: reads() - count, opens: stub.fleetOpens - opens });
      if (scenario === 'during') {
        check('a partial snapshot followed by completion preserved the witnessed turn',
          got.phases[0] === 'partial' && got.phases.at(-1) === 'complete' && correct(got), got);
        await ev(() => { window.__beforeReload = true; setTimeout(() => location.reload(), 0); });
        await until(() => ev(() => !window.__beforeReload && !!document.querySelector('.away-said') && !!document.querySelector('.convo [role=log]')).catch(() => false), 15000, 'a fresh page after reload');
        await until(async () => correct(await inspect()), 4000, 'the kept row and its preview').catch(() => {});
        const again = await inspect();
        check('the late reply survives reload once', correct(again), again);
      }
    } finally {
      await ev(() => window.__stopReturn?.()).catch(() => {});
      stub.refuseFleet = refuse;
      stub.holdShow.delete(key);
      stub.failShow.delete(key);
      stub.heldShows.splice(held).forEach((r) => { if (!r.writableEnded) r.destroy(); });
      stub.rowsBy.set(sid, prior);
      if (state === undefined) stub.stateBy.delete(sid); else stub.stateBy.set(sid, state);
    }
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(1000);
    precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && stub.rowsBy.has(second.session), { header: (await live()).header });
    await setup();

    // Control: the window focused the whole time; the flip shows no card.
    await endTurn();
    await back(130000);
    await wait(300);
    const here = await card();
    check(`control: with ${first.name} open and the window focused, ${second.name} working then idle shows no While you were away card`, here === null, here);

    // Control: away under two minutes; no card.
    await leave();
    await endTurn();
    await back(60000);
    await wait(300);
    const short = await card();
    check(`control: away for one minute while ${second.name} ends a turn, coming back shows no card`, short === null, short);

    // The visible Working ends on unknown. The away card needs a confirmed idle.
    const rows = stub.rowsBy.get(second.session);
    const answer = 'The pears are ready.';
    precondition('a numbered preview to replace', Number.isFinite(rows?.at(-1)?.seq), rows?.length);
    try {
      for (const ended of [false, true]) {
        await leave();
        flip(second.session, 'working');
        await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, 'Working before the uncertain status');
        flip(second.session, 'unknown');
        await until(async () => (await live()).tiles.includes(`${second.name}, Unread activity`), 5000, 'the captured live dot on leaving Working');
        flip(second.session, 'unknown');
        if (ended) {
          const start = stub.rowReads.length;
          stub.rowsBy.set(second.session, [...rows, { seq: rows.at(-1).seq + 1, role: 'assistant', source_markdown: answer }]);
          flip(second.session, 'idle');
          flip(second.session, 'idle');
          await until(() => stub.rowReads.slice(start).some((r) => r.id === second.session), 5000, 'the new answer read').catch(() => {});
        }
        await back(130000);
        await wait(400);
        const result = await card();
        const said = await ev(() => document.querySelector('.away-said')?.textContent);
        check(ended ? 'one confirmed answer after unknown, with the new preview' : 'unknown alone makes no claim on return',
          ended ? result?.rows.length === 1 && result.rows[0] === second.name + 'replied' + answer && said === `While you were away: ${second.name} replied` :
            result === null && said === '', { result, said });
        await ev(() => document.querySelector('.away-dismiss')?.click());
        await until(async () => !(await card()) && (await live()).tiles.includes(second.name), 5000, 'ready for the next absence');
      }
    } finally {
      stub.rowsBy.set(second.session, rows);
      flip(second.session, 'idle');
    }

    // Away two minutes and more: the card names the other bot as replied, and not the open one.
    await leave();
    await endTurn();
    await back(130000);
    await until(async () => (await card()) !== null, 3000, 'the away card').catch(() => {});
    const away = await card();
    check(`with the window unfocused for 2 min (clock advanced), ${second.name}'s working-to-idle flip shows While you were away naming it as replied, and not ${first.name}`,
      away?.title === 'While you were away' && away.rows.length === 1 && away.rows[0].includes(second.name) && away.rows[0].includes('replied') && !away.rows[0].includes(first.name), away);

    // Its button opens that bot, and the card goes with it.
    await ev(() => document.querySelector('.away-bot')?.click());
    await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
    await wait(300);
    const opened = { header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')), card: await card() };
    check(`a press on ${second.name} in the away card opens ${second.name} and the card is gone`, opened.header === second.name && opened.bot === second.id && opened.card === null, opened);
    for (const scenario of ['omitted', 'during', 'short', 'later', 'same seq', 'bad time', 'own', 'retry', 'open', 'dismiss', 'new work', 'leave again', 'failed']) {
      await reconnect(scenario);
    }
  } catch (e) {
    check('the away-card checks ran to their end', false, String(e));
  } finally {
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
