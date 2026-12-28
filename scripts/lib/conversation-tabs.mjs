// Five real conversations share one fleet. Only visibility is staged, so the
// test can choose which pages go behind together even in headless Chrome.
// Count the stand-in's actual connections, including a repeated bot. No
// knowledge of stream-room.ts's locks is needed on either side of the fix.
export async function conversationTabs({ check, precondition, stub, connect, chromeJson, page, ev, open, base, until, flip, insertText, key, ADA, BEA, SA, SB }) {
  const url = (id) => `${base}/?bot=${id}`;
  const browser = await connect(await chromeJson('version'));
  const targets = new Map();
  const saved = { rowsBy: stub.rowsBy, stateBy: stub.stateBy, sent: stub.sent, to: stub.to, holdTake: stub.holdTake, heldSends: stub.heldSends };
  const held = [];
  const rows = [{ seq: 1, role: 'user', source_markdown: 'First request' }, { seq: 2, role: 'assistant', source_markdown: 'First reply' }];
  const counts = () => [SA, SB].map((id) => stub.streams.filter((r) => r.sid === id).length);
  const have = (a, b) => stub.fleets.length === 1 && stub.streams.length === a + b && counts().join() === [a, b].join();
  const hide = (c, hidden) => c.evaluate((value) => {
    window.behind = value;
    document.dispatchEvent(new Event('visibilitychange'));
    return document.hidden;
  }, hidden);
  const tab = async (id, hidden) => {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    targets.set(targetId, null);
    const c = await connect((await chromeJson('list')).find((t) => t.id === targetId));
    targets.set(targetId, c);
    await c.send('Page.enable');
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.behind = ${hidden};
      Object.defineProperties(document, {
        hidden: { get: () => window.behind },
        visibilityState: { get: () => window.behind ? 'hidden' : 'visible' }
      });` });
    const since = stub.opened.length;
    await c.send('Page.navigate', { url: url(id) });
    await until(async () => stub.opened.slice(since).includes(id === ADA ? SA : SB) &&
      await c.evaluate((id, hidden) => document.hidden === hidden && document.querySelector('.convo .prompt')?.dataset.bot === id &&
        document.querySelector('.transcript')?.textContent.includes('First reply'), id, hidden), 30000, 'the new conversation and its own rows');
    return { c, targetId };
  };
  const close = async (id) => {
    try { await browser.send('Target.closeTarget', { targetId: id }); }
    finally { targets.get(id)?.close(); targets.delete(id); }
  };
  try {
    Object.assign(stub, { rowsBy: new Map([[SA, rows], [SB, rows]]), stateBy: new Map([[SA, 'idle'], [SB, 'idle']]), sent: [], to: [], heldSends: held });
    await open(url(ADA));
    await until(async () => have(1, 0) && await ev(() => document.querySelector('.transcript')?.textContent.includes('First reply')), 20000, 'one live Ada');
    const first = stub.streams[0];
    const { c: bea } = await tab(BEA, true);
    const { c: x } = await tab(ADA, false), { c: y } = await tab(ADA, false);
    await until(() => have(3, 1), 20000, 'all four simultaneous connections before the fifth tab');
    const before = stub.streams.slice();
    precondition('four open, including hidden Bea, with one fleet', have(3, 1) && before.includes(first), counts());
    const last = await tab(ADA, false);
    await until(() => have(4, 0), 20000, 'the fifth conversation to displace only hidden Bea');
    const ada = stub.streams.slice(), fifth = ada.find((s) => !before.includes(s));
    check('four keep their streams until the fifth opens, then only the hidden conversation lets go', !!fifth && before.filter((s) => ada.includes(s)).length === 3, counts());
    const voice = 'button[aria-label="Start voice chat"]';
    await last.c.evaluate((s) => document.querySelector(s).click(), voice);
    await until(() => last.c.evaluate((s) => document.querySelector(s)?.getAttribute('aria-pressed') === 'true', voice), 5000, 'voice chat on in the fifth tab');
    await hide(last.c, true);

    const question = { seq: 4, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'tab-day', tool_name: 'AskUserQuestion',
      approval_status: 'allowed', input: { questions: [{ question: 'Which day?', options: ['Tuesday', 'Friday'] }] }, answers: { 'Which day?': 'Friday' } } };
    const more = [...rows, { seq: 3, role: 'user', source_markdown: 'Plan it' }, question, { seq: 5, role: 'assistant', source_markdown: 'Planned it' }];
    const read = () => bea.evaluate(() => ({
      text: [...document.querySelectorAll('.transcript .bubble .bubble-text')].map((e) => e.textContent.trim()),
      answers: [...document.querySelectorAll('.turn-card [aria-label="Your answer"] .ask-label')].map((e) => e.textContent.trim()),
      asks: [...document.querySelectorAll('.ask .ask-allow')].length,
    }));
    const whole = (r) => r.text.join('|') === 'First request|First reply|Plan it|Planned it' && r.answers.join('|') === 'Friday';
    const oneBehind = () => have(3, 1) && stub.streams.includes(first) && stub.streams.includes(fifth) && ada.filter((r) => stub.streams.includes(r)).length === 3;
    const initial = await read();
    precondition('the hidden page has only its original pair', initial.text.length === 2 && !initial.answers.length && !initial.asks, initial);
    stub.rowsBy.set(SB, more);
    await bea.send('Page.bringToFront');
    const behind = await Promise.all([hide(x, true), hide(y, true)]);
    precondition('two newly hidden and Bea shown', behind.every(Boolean) && !(await hide(bea, false)), behind);
    await until(async () => oneBehind() && whole(await read()), 20000, 'one of the two to give way and the stored answer to appear');
    const shown = await read();
    check('showing Bea brings each message and the answered question back once, and exactly one newly hidden Ada rests', whole(shown) && oneBehind(), shown);

    await hide(bea, true);
    await Promise.all([hide(x, false), hide(y, false)]);
    await until(() => have(4, 0), 20000, 'both shown conversations back and Bea at rest again');
    const back = stub.streams.slice();
    // Installed only in the disposable tab, after the first replay. A
    // fallback without the new question's words cannot satisfy this wait.
    await bea.evaluate(() => {
      window.notices = [];
      window.Notification = class {
        static permission = 'granted';
        constructor(title, { body }) { window.notices.push([title, body]); }
        close() {}
      };
    });
    const told = () => bea.evaluate(() => window.notices);
    await Promise.all([hide(x, true), hide(y, true)]);
    const plain = await ev(() => document.title);
    precondition('no count, question or notice before the new request', plain === 'Ada · BarkBot' &&
      have(4, 0) && !(await read()).asks && !(await told()).length, { plain, streams: counts() });
    stub.rowsBy.set(SB, [...more, { seq: 6, role: 'approval', source_markdown: 'Write', metadata: { request_id: 'tab-write', tool_name: 'Write',
      input: { file_path: '/example/plan.txt', content: 'Friday' }, approval_status: 'pending' } }]);
    flip(SB, 'blocked');
    await until(async () => have(3, 1) && (await read()).asks === 1 && (await told()).some(([name, body]) =>
      name === 'Bea is waiting for you' && body.includes('plan.txt')) && await ev(() => document.title === '(1) Ada · BarkBot'), 20000, 'the new question, its notice and the title in Ada');
    const asked = await read();
    check('a question wakes hidden Bea, with her earlier answer still there once and both the visible and hidden voice streams intact',
      whole(asked) && asked.asks === 1 && stub.streams.includes(first) && stub.streams.includes(fifth) && back.filter((s) => stub.streams.includes(s)).length === 3, asked);

    await page.send('Page.bringToFront');
    const words = 'Room for this message';
    const empty = await ev(() => { const box = document.querySelector('.convo .prompt'); box.focus(); return !document.hidden && !box.innerText.trim(); });
    precondition('the sender is visible with an empty prompt and five tabs still open', empty && have(3, 1) && targets.size === 4, counts());
    await insertText(words);
    await until(() => ev((w) => document.querySelector('.convo .prompt')?.innerText.trim() === w, words), 5000, 'the words in Prompt');
    // Keep the response until the fourth connection returns. The stand-in's
    // quick turn can start extra history reads in the other Ada tabs.
    const start = stub.sent.length, to = stub.to.length;
    stub.holdTake = true;
    await key('Enter');
    await until(() => held.length === 1 && stub.sent.slice(start).some((m) => m.content === words), 15000, 'the new send to reach the stand-in');
    check('Enter reaches the right bot once before any tab closes', stub.sent.length === start + 1 && stub.to.slice(to).join() === SA && targets.size === 4, counts());
    const opens = stub.opened.length;
    await close(last.targetId);
    await until(() => stub.opened.slice(opens).includes(SA) && have(3, 1) && !stub.streams.includes(fifth) && stub.streams.some((r) => r.sid === SA && !back.includes(r)), 25000, 'a fresh stream in the remaining hidden tab after the voice tab closes');
    const notices = await told();
    check('at four, all four listen again including blocked Bea, and the question was told once', have(3, 1) && (await read()).asks === 1 && notices.length === 1, { counts: counts(), notices });
    held.shift()();
    await until(() => ev((w) => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].some((e) => e.textContent.trim() === w), words), 15000, 'the sender to see the acceptance');
    check('the message was taken once', stub.sent.length === start + 1 && !held.length, { taken: stub.sent.length - start });
  } finally {
    try {
      stub.holdTake = saved.holdTake;
      for (const release of held.splice(0)) release();
      await Promise.all([...targets.keys()].map(close));
    }
    finally {
      browser.close();
      Object.assign(stub, saved);
      await open(url(ADA));
    }
  }
}
