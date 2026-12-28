// Away.tsx: an always-present polite status says what the away card says. A bot already listed can
// change from replied to waiting on a later return. Its preview can arrive later still.
export async function awayAnnounce({ check, precondition, ev, open, base, until, live, flip, stub, first, second }) {
  const sid = second.session, rows = stub.rowsBy.get(sid);
  const plain = `${first.name} · BarkBot`;
  const tile = async (suffix = '') => (await live()).tiles.includes(second.name + suffix);
  const preview = () => ev((name) => [...document.querySelectorAll('.rail-tile')].find((b) => b.getAttribute('aria-label') === name)?.getAttribute('aria-description'), second.name);
  let original;
  const said = () => ev(() => {
    const s = document.querySelector('.away-said'), row = document.querySelector('.away-bot');
    return {
      status: !!s, role: s?.getAttribute('role'), live: s?.getAttribute('aria-live'), text: s?.textContent,
      card: !!document.querySelector('.away'), name: row?.querySelector('.away-name')?.textContent,
      did: row?.querySelector('.away-did')?.textContent, line: row?.querySelector('.away-line')?.textContent,
      changes: window.__away.changes, title: document.title,
    };
  });
  const setup = () => ev(() => {
    const focus = Object.getOwnPropertyDescriptor(document, 'hasFocus');
    const now = Date.now, fetch = window.fetch;
    const a = window.__away = { focused: true, now: now(), changes: 0 };
    a.restore = () => {
      a.observer?.disconnect();
      window.fetch = fetch;
      a.release?.();
      Date.now = now;
      if (focus) Object.defineProperty(document, 'hasFocus', focus); else delete document.hasFocus;
      delete window.__away;
      window.dispatchEvent(new Event(document.hasFocus() ? 'focus' : 'blur'));
    };
    document.hasFocus = () => a.focused;
    Date.now = () => a.now;
    window.dispatchEvent(new Event('focus'));
  });
  const leave = () => ev(() => { window.__away.focused = false; window.dispatchEvent(new Event('blur')); });
  const back = (ms) => ev((s) => { window.__away.now += s; window.__away.focused = true; window.dispatchEvent(new Event('focus')); }, ms);
  const endTurn = async (hold = false) => {
    flip(sid, 'working');
    await until(() => tile(', Working'), 5000, `${second.name} working`);
    // Hold this session's preview before the server's read deadline starts. Starting
    // another turn to refresh it later would remove the waiting row altogether.
    if (hold) await ev((id) => {
      const a = window.__away, fetch = window.fetch;
      const gate = new Promise((resolve) => { a.release = () => { window.fetch = fetch; resolve(); }; });
      window.fetch = async (input, init) => {
        if (String(input?.url ?? input).includes(id)) { a.held = true; await gate; }
        return fetch(input, init);
      };
    }, sid);
    flip(sid, 'idle');
    await until(() => tile(', Unread activity'), 5000, `${second.name}'s turn ending while away`);
  };
  const ready = async () => await tile() && (await said()).title === plain;
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && await tile() && stub.fleets.length > 0, 15000, `${first.name}'s page with ${second.name} idle`);
    precondition('a numbered preview to update', Number.isFinite(rows?.at(-1)?.seq), rows?.length);
    await setup();

    // Control: away one minute; no card, and the status is there but says nothing.
    await leave();
    await endTurn();
    await back(60000);
    await until(ready, 5000, 'the unread dot cleared on the first return');
    const short = await said();
    check(`control: away for one minute while ${second.name} ends a turn, the away role=status is there, polite, and empty`,
      short.status && short.role === 'status' && short.live === 'polite' && short.text === '' && !short.card, short);

    await until(preview, 8000, 'the initial preview');
    original = await preview();
    await leave();
    await endTurn(true);
    await until(() => ev(() => window.__away.held), 5000, 'the pending preview read');
    await back(130000);
    await until(async () => await ready() && (await said()).text, 5000, 'the first away status');
    const away = await said();
    check(`with the window unfocused for 2 min (clock advanced) and ${second.name} working then idle, a role=status reads While you were away: ${second.name} replied`,
      away.card && away.role === 'status' && away.text === `While you were away: ${second.name} replied`, away);
    precondition('the reply is still listed with its preview', away.name === second.name && away.did === 'replied' && !!away.line, away);

    await ev(() => {
      const a = window.__away;
      a.observer = new MutationObserver((records) => { a.changes += records.length; });
      a.observer.observe(document.querySelector('.away-said'), { childList: true, characterData: true, subtree: true });
    });
    await leave();
    flip(sid, 'blocked');
    await until(async () => await tile(', Waiting for you') && (await said()).title === '(1) ' + plain, 5000, 'the waiting tile and tab count');
    await back(130000);
    const waiting = 'is waiting for you', words = `While you were away: ${second.name} ${waiting}`;
    await until(async () => (await said()).did === waiting, 5000, 'the visible waiting row');
    await until(async () => (await said()).text === words, 5000, words);
    const changed = await said();
    check('the same bot changing from replied to waiting is announced once',
      changed.name === second.name && changed.line === away.line && changed.changes === 1 && changed.live === 'polite', changed);

    const line = 'The pears are ready.';
    precondition('the held preview will change the row', changed.line !== line, changed);
    stub.rowsBy.set(sid, [...rows, { seq: rows.at(-1).seq + 1, role: 'assistant', source_markdown: line }]);
    await ev(() => window.__away.release());
    await until(async () => (await said()).line === line, 8000, 'the new preview on the waiting row');
    await ev(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const refreshed = await said();
    check('the new preview leaves the waiting status alone',
      refreshed.name === second.name && refreshed.did === waiting && refreshed.text === words && refreshed.changes === 1, refreshed);
  } catch (e) {
    check('the away-announce checks ran to their end', false, String(e));
  } finally {
    const changed = stub.rowsBy.get(sid) !== rows;
    if (changed) stub.rowsBy.set(sid, rows);
    try {
      if (changed) {
        flip(sid, 'working');
        await until(() => tile(', Working'), 5000, 'a turn to restore the original preview');
      }
    } finally {
      flip(sid, 'idle');
      await ev(() => window.__away?.restore());
    }
    if (changed) await until(async () => (await preview()) === original && await ev(() => document.querySelector('.away-said')?.textContent === '' && !document.querySelector('.away')), 8000, 'the original preview and an empty status');
  }
}
