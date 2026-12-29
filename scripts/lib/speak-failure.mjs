// A listener hears a failed run once, after the words the bot managed to say.
// Use only each page's own conversation response. A turn can open other
// responses to look up stored rows, and those never carry live events.
const button = '.convo > .composer-wrap button[aria-label="Start voice chat"]';
const fallback = "The run failed on the bot's computer";
const start = { kind: 'turn_started' };
const delta = (text) => ({ kind: 'text_delta', native: { delta: text } });
const failed = (error) => ({ kind: 'turn_failed', error });
const reply = (text) => [start, delta(text), { kind: 'turn_completed' }];
const row = (seq, source_markdown, role = 'user') => ({ seq, role, source_markdown });
const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function install(selector, id) {
  const prompt = document.querySelectorAll('.convo .prompt[aria-label="Prompt"]');
  const buttons = document.querySelectorAll(selector);
  if (prompt.length !== 1 || prompt[0].dataset.bot !== id || prompt[0].innerText.trim() ||
      buttons.length !== 1 || buttons[0].disabled || buttons[0].getAttribute('aria-pressed') === 'true' || window.__ear) return false;
  const saved = ['speechSynthesis', 'SpeechSynthesisUtterance', '__ear'].map((k) => [k, Object.getOwnPropertyDescriptor(window, k)]);
  const events = [], voices = [{ name: 'Liv', lang: 'da-DK', voiceURI: 'Liv' }];
  const synth = {
    getVoices: () => voices, speaking: false, pending: false,
    speak: (u) => events.push([u.text, u.rate, u.lang, u.voice?.name]),
    cancel: () => events.push('cancel'),
  };
  const restore = () => {
    for (const [k, d] of saved) if (d) Object.defineProperty(window, k, d); else delete window[k];
  };
  Object.defineProperty(window, '__ear', { configurable: true, value: { events, restore } });
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(text) { this.text = text; } } });
  speechSynthesis.speak(new SpeechSynthesisUtterance('probe'));
  return speechSynthesis.getVoices()[0] === voices[0] && events.length === 1 && events[0][0] === 'probe';
}

export async function speakFailure({ check, precondition, stub, connect, chromeJson, page, open, base, until, flip, ADA, BEA, SA, SB }) {
  const saved = { rowsBy: stub.rowsBy, stateBy: stub.stateBy, fleet: stub.fleet, prefs: stub.prefs, slow: stub.slow };
  const rows = [row(1, 'Read the report')], url = (id) => `${base}/?bot=${id}`;
  const browser = await connect(await chromeJson('version'));
  const tabs = new Map(), ears = [];
  const live = (r) => stub.streams.includes(r) && r.sid === SA && !r.destroyed && !r.writableEnded;
  const send = (r, ...events) => {
    precondition('the same live Ada stream is open', live(r), events);
    r.write(events.map((e) => frame(e.type ? 'chat' : 'runtime', e)).join(''));
  };
  const here = (c, text) => c.evaluate((s) => [...document.querySelectorAll('.transcript .bubble-text')].some((b) => b.textContent.trim() === s), text);
  const fresh = async (c, bot, sid, words) => {
    const before = stub.streams.slice(), at = stub.opened.length;
    if (c === page) await open(url(bot));
    else await c.send('Page.navigate', { url: url(bot) });
    const added = () => stub.streams.filter((r) => r.sid === sid && !before.includes(r) && !r.destroyed);
    await until(async () => stub.opened.slice(at).includes(sid) && added().length === 1 &&
      await c.evaluate((id) => document.querySelector('.convo .prompt')?.dataset.bot === id, bot) && await here(c, words), 30000, 'the new bot stream and its own history');
    if (bot === ADA) {
      ears.push(c);
      precondition('Ada has an empty Prompt, one voice control off and a working synth', await c.evaluate(install, button, ADA));
    }
    return added()[0];
  };
  const tab = async (bot, sid, words, hidden) => {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    tabs.set(targetId, null);
    const target = (await chromeJson('list')).find((t) => t.id === targetId);
    precondition('the new tab has its own target', !!target);
    const c = await connect(target);
    tabs.set(targetId, c);
    await c.send('Page.enable');
    const stream = await fresh(c, bot, sid, words);
    // Only disposable tabs stage visibility. The other Ada will be the only one eligible to rest.
    await c.evaluate((hidden) => {
      Object.defineProperties(document, { hidden: { configurable: true, value: hidden }, visibilityState: { configurable: true, value: hidden ? 'hidden' : 'visible' } });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    return { c, stream };
  };
  const closeTabs = async () => {
    await Promise.all([...tabs].map(async ([targetId, c]) => {
      try { await browser.send('Target.closeTarget', { targetId }); }
      finally { c?.close(); tabs.delete(targetId); }
    }));
  };
  const on = (c) => c.evaluate((s) => {
    const buttons = document.querySelectorAll(s);
    if (buttons.length !== 1 || buttons[0].disabled) throw new Error('Missing voice control');
    return buttons[0].getAttribute('aria-pressed') === 'true';
  }, button);
  const log = (c = page) => c.evaluate(() => window.__ear.events);
  const toggle = async (c, want) => {
    const at = (await log(c)).length;
    precondition('one enabled voice button in the opposite state', await c.evaluate((s, want) => {
      const b = document.querySelectorAll(s);
      if (b.length !== 1 || b[0].disabled || (b[0].getAttribute('aria-pressed') === 'true') === want) return false;
      b[0].click();
      return true;
    }, button, want));
    await until(async () => (await on(c)) === want, 10000, 'the new voice chat state');
    const events = (await log(c)).slice(at);
    check('the toggle itself never reads an old error and turning off hushes once', want ? !events.length : events.length === 1 && events[0] === 'cancel', events);
  };
  const line = (c) => c.evaluate(() => {
    const all = document.querySelectorAll('.chat-error[role=alert]');
    if (all.length !== 1) return null;
    const copy = all[0].cloneNode(true);
    copy.querySelectorAll('button, .chat-acts').forEach((b) => b.remove());
    return copy.textContent.trim();
  });
  const working = (c) => c.evaluate(() => document.querySelectorAll('.working').length);
  const shown = (c, why) => until(async () => await line(c) === why && await working(c) === 0, 15000, `the working line gone and alert “${why}”`);
  const exact = async (c, at, expected, rule) => {
    const got = (await log(c)).slice(at);
    const wanted = expected.map((text) => [text, 1.5, 'da-DK', 'Liv']);
    check(rule, JSON.stringify(got) === JSON.stringify(wanted), { got, wanted });
  };
  let n = 0;
  const through = async (c, r, at, expected, rule) => {
    const word = `Next reply ${++n}.`, from = (await log(c)).length;
    precondition('voice chat on for the next reply', await on(c));
    send(r, ...reply(word));
    await until(async () => (await log(c)).slice(from).some((e) => e[0] === word) && await here(c, word) && !await working(c), 15000, word);
    await exact(c, at, [...expected, word], rule);
  };

  try {
    Object.assign(stub, { rowsBy: new Map([[SA, rows], [SB, [row(1, 'Other conversation')]]]), stateBy: new Map(), fleet: 'idle', prefs: new Map(saved.prefs), slow: new Set() });
    stub.prefs.set(`barkbot.voice.${ADA}`, { voice: 'Helix', speed: 1.5, language: 'Danish' });
    let main = await fresh(page, ADA, SA, rows[0].source_markdown);
    const { c: other, stream: second } = await tab(ADA, SA, rows[0].source_markdown, true);
    await page.send('Page.bringToFront');
    await toggle(page, true);
    const reason = 'Run A failed', first = (await log()).length, off = (await log(other)).length;
    precondition('two distinct Ada streams and only the first listening', main !== second && live(main) && live(second) && await on(page) && !await on(other));
    flip(SA, 'working');
    send(main, start);
    send(second, start);
    await until(async () => await working(page) === 1 && await working(other) === 1, 15000, 'both working lines');
    send(main, failed(reason));
    send(second, failed(reason));
    await Promise.all([shown(page, reason), shown(other, reason)]);
    await exact(page, first, [reason], 'a live failure is heard when work ends');
    await exact(other, off, [], 'the same failure in the other tab stays silent');
    check('no Send again for a question from history alone', await page.evaluate(() => !document.querySelector('.chat-error .chat-retry')));

    // Keep the stream down until the page itself shows Reconnecting.
    const opened = stub.opened.length, before = stub.streams.slice();
    stub.slow.add(SA);
    try {
      main.destroy();
      await until(async () => /^Reconnecting to the conversation/.test(await line(page)), 15000, 'Reconnecting over the failure');
      rows.push(row(2, 'A stored answer', 'assistant'));
    } finally { stub.slow.delete(SA); }
    const back = () => stub.streams.filter((r) => live(r) && !before.includes(r));
    await until(async () => stub.opened.slice(opened).includes(SA) && back().length === 1 && await line(page) === reason && await here(page, 'A stored answer'), 20000, 'fresh stream, restored line and replay');
    main = back()[0];
    send(main, failed('More detail arrived'));
    await shown(page, 'More detail arrived');
    await through(page, main, first, [reason], 'reconnect, restored failure, replay and later detail do not repeat the cue');
    await toggle(page, false);
    await toggle(other, true);
    send(second, failed('Later detail while listening'));
    await shown(other, 'Later detail while listening');
    // A late history row after the next reply can keep this tab from resting.
    await until(() => here(other, 'A stored answer'), 10000, 'the stored answer in the second tab');
    await through(other, second, off, [], 'enabling voice chat after the alert reads only a new reply');
    await toggle(other, false);
    await toggle(page, true);

    // Retiring the error lets the hidden, quiet page rest. A real fifth tab
    // closes its response. Turning voice on there brings history back from 0.
    flip(SA, 'idle');
    await until(() => stub.streams.length === 2 && live(main) && live(second), 20000, 'just the two main responses after history lookups');
    for (let i = 0; i < 3; i++) await tab(BEA, SB, 'Other conversation', false);
    await until(() => !stub.streams.includes(second) && live(main) && stub.streams.filter((r) => r.sid === SB).length === 3, 30000, 'the hidden Ada at rest');
    rows.push(row(3, 'Old failure in history', 'assistant'));
    const since = stub.opened.length, cursor = stub.lastIds.length, wake = (await log(other)).length;
    await toggle(other, true);
    await until(async () => stub.opened.slice(since).includes(SA) && await here(other, 'Old failure in history'), 30000, 'the waking tab to replay its new row');
    const resumed = stub.streams.filter((r) => live(r) && r !== main);
    precondition('a single new Ada response from row zero', resumed.length === 1 && resumed[0] !== second && stub.lastIds[cursor + stub.opened.slice(since).indexOf(SA)] === '0');
    await through(other, resumed[0], wake, [], 'waking and replaying from zero never repeats an old failure');
    await toggle(other, false);
    await other.evaluate(() => window.__ear.restore());
    ears.pop();
    await closeTabs();
    await page.send('Page.bringToFront');
    flip(SA, 'working');

    const begin = async (events = [start]) => {
      await until(async () => await working(page) === 0 && await on(page), 15000, 'voice on between turns');
      const at = (await log()).length;
      send(main, ...events);
      await until(async () => await working(page) === 1, 15000, 'this turn working');
      return at;
    };
    const partial = await begin();
    // This start also fetches the row that only the waking tab has seen.
    await until(() => here(page, 'Old failure in history'), 10000, 'the waking tab’s stored row in the main tab');
    send(main, delta('First.'), failed(reason));
    await shown(page, reason);
    await until(() => here(page, 'First.'), 10000, 'the partial reply landed');
    await through(page, main, partial, ['First.', reason], 'the partial reply comes first, then the same reason on a new turn');

    const kinds = ['error', 'process_failed', 'protocol_error', 'turn_failed'];
    const reports = kinds.map((kind) => ({ kind, error: reason }));
    const burst = await begin();
    send(main, ...reports);
    await shown(page, reason);
    await through(page, main, burst, [reason], 'four terminal reports together give one cue');
    const apart = await begin();
    for (const event of reports) {
      // An ordered row after each report proves a new render even when the alert text is unchanged.
      const marker = row(rows.length + 1, `After ${event.kind}`);
      send(main, event);
      main.write(frame('message', marker));
      await until(() => here(page, marker.source_markdown), 10000, marker.source_markdown);
      rows.push(marker);
      await shown(page, reason);
    }
    await through(page, main, apart, [reason], 'four reports across renders give one cue');
    const alone = (await log()).length;
    send(main, failed('Only the end'));
    await shown(page, 'Only the end');
    send(main, failed('Last detail'));
    await shown(page, 'Last detail');
    await through(page, main, alone, ['Only the end'], 'the end heard alone counts once even when its reason changes');

    for (const [event, why, said = why] of [
      [{ kind: 'error', native: { error: { message: 'Native failure' } } }, 'Native failure'],
      [{ kind: 'process_failed' }, fallback],
      [failed('❌'), '❌', fallback],
      [{ type: 'result', is_error: true, result: 'Older host failed' }, 'Older host failed'],
      [{ type: 'result', is_error: true }, 'The run failed'],
    ]) {
      const at = await begin(event.type ? [{ type: 'system', subtype: 'init' }] : [start]);
      send(main, event);
      await shown(page, why);
      await through(page, main, at, [said], `the failure “${why}” reaches the listener once`);
    }
    const stop = await begin();
    send(main, { kind: 'turn_interrupted' });
    await until(async () => !await working(page), 15000, 'the stopped turn to end');
    await through(page, main, stop, [], 'stopping does not announce a failure');
    const busy = await begin();
    send(main, delta('Still here.'), { kind: 'error', error: 'already has an active turn' });
    await until(async () => await here(page, 'Still here.') && await working(page) === 1, 10000, 'busy refusal with the original reply still running');
    send(main, delta('And continuing.'), { kind: 'turn_completed' });
    await until(() => here(page, 'And continuing.'), 10000, 'the running reply to finish');
    await through(page, main, busy, ['Still here.', 'And continuing.'], 'a busy refusal leaves the original answer running and adds no cue');

    // On returning mid-answer the only stored question can be retried. Its
    // button must remain on the screen without ever being read as part of the reason.
    await toggle(page, false);
    await page.evaluate(() => window.__ear.restore());
    ears.pop();
    stub.rowsBy.set(SA, [row(1, 'The unanswered question')]);
    main = await fresh(page, ADA, SA, 'The unanswered question');
    await toggle(page, true);
    const returned = (await log()).length;
    send(main, delta('Only a tail'), failed('Failed after returning'));
    await shown(page, 'Failed after returning');
    const retry = () => page.evaluate(() => [...document.querySelectorAll('.chat-error button')].map((b) => b.textContent));
    await until(async () => (await retry()).join() === 'Send again', 15000, 'Send again after a mid-answer return');
    await through(page, main, returned, ['Failed after returning'], 'the failure is heard without the tail or Send again');
    check('a new turn clears the error and Send again', await line(page) === null && !(await retry()).length);
  } finally {
    try {
      await Promise.all(ears.map((c) => c.evaluate(() => window.__ear?.restore())));
    } finally {
      try { await closeTabs(); }
      finally {
        browser.close();
        Object.assign(stub, saved);
        await page.send('Page.bringToFront');
        await open(url(ADA));
      }
    }
  }
}
