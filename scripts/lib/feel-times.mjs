// How long BarkBot takes to answer the hand, on a slowed-down processor. A measuring script and no gate: it says numbers and
// fails nothing, and runs only when asked for by name: node scripts/behaviour.mjs --only feel-times
// FEEL_SLOW: how many times slower the processor is (4 by default, Chrome's own setting). FEEL_N: how often each way is played (20).
// Each time is from the press as the browser stamped it (event.timeStamp) to the end of the first frame in which the answer
// stands on the page. A movement that follows (the panel, the box) is not waited for. "longest task" is the longest piece of
// work over 50 ms from the press to 200 ms after the answer; 0 is none over 50.
// The page is the development build the rules run on, so compare two commits on one machine, never with the built app.
const SLOW = Number(process.env.FEEL_SLOW) || 4, N = Number(process.env.FEEL_N) || 20;
const ROWS = 400, BOTS = 12, MOST_MS = 20000;
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const T0 = Date.parse('2026-11-20T08:00:00Z');

/** A conversation of made-up words: a table in every tenth reply, code in others, a picture in every twentieth message. */
const talk = (name, session, stub) => Array.from({ length: ROWS }, (_, i) => {
  const seq = i + 1, at = new Date(T0 + i * 60000).toISOString();
  if (i % 2 === 0) {
    const id = `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`, pictured = i % 20 === 0;
    if (pictured) stub.pictures.set(`${session}/${id}`, { data: PNG, media_type: 'image/png' });
    return { seq, role: 'user', inserted_at: at, source_markdown: `${name} question ${seq}: which boat goes first?`, ...(pictured && { attachments: [{ id, media_type: 'image/png', byte_size: 70, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: `boat-${seq}.png` }] }) };
  }
  const more = i % 10 === 1 ? '| Boat | Berth | Out |\n| --- | --- | --- |\n| Tern | 4 | 08:10 |\n| Gull | 7 | 09:25 |' : i % 10 === 5 ? '```ts\nexport const first = (all: string[]) => all.sort()[0]\n```' : '- the **Tern** at four\n- the *Gull* at seven';
  return { seq, role: 'assistant', inserted_at: at, source_markdown: `${name} answer ${seq}: the small one, as \`plan\` says.\n\n${more}\n\nThen the rest.` };
});

// In every page from its start: the long tasks, and the watch that times one press.
const WATCH = `(() => {
  const tasks = [];
  try { new PerformanceObserver((l) => tasks.push(...l.getEntries().map((e) => [e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true }); } catch {}
  const longest = (from, to) => Math.round(Math.max(0, ...tasks.filter(([at, ms]) => at + ms > from && at < to).map(([, ms]) => ms)));
  const q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
  const NOW = {
    letter: () => q('.convo .prompt')?.textContent.length,
    sent: () => all('.transcript .bubble-user').length,
    pill: () => q('.bot-pill')?.getAttribute('aria-expanded'),
    menu: () => !!q('[role=menu]'),
    scroll: () => q('.transcript')?.scrollTop,
    last: () => all('.transcript .bubble').at(-1)?.textContent.split(' ')[0],
  };
  const drawn = (then) => { const c = new MessageChannel(); c.port1.onmessage = then; c.port2.postMessage(0); };
  window.__feel = {
    ms: null, from: 0, to: 0,
    arm(event, what) {
      const was = NOW[what](), me = window.__feel;
      me.ms = null;
      window.addEventListener(event, (e) => {
        me.from = e.timeStamp;
        const look = () => { const now = NOW[what](); if (now === was || now === undefined) return requestAnimationFrame(look); drawn(() => { me.to = performance.now(); me.ms = me.to - me.from; }); };
        requestAnimationFrame(look);
      }, { capture: true, once: true, passive: true });
    },
    task: () => longest(window.__feel.from, window.__feel.to + 200),
  };
  // The first drawing: from the reload itself to the frame in which the whole conversation stands there.
  window.__first = null;
  const first = () => (document.querySelectorAll('.transcript .bubble').length >= ${ROWS} ? drawn(() => { window.__first = performance.now(); }) : requestAnimationFrame(first));
  requestAnimationFrame(first);
  window.__firstTask = () => longest(0, window.__first + 200);
})();`;

export async function feelTimes({ ev, open, base, until, wait, stub, page, key, seat, flip, reload }) {
  const [ada, bea] = seat(BOTS, (name, session) => talk(name, session, stub));
  const { identifier } = await page.send('Page.enable').then(() => page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH }));
  const found = [];
  const mid = (all) => { const s = [...all].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const tell = (name, got) => {
    const ms = got.map((g) => g.ms), task = got.map((g) => g.task);
    const line = got.length ? `${Math.round(mid(ms))} ms middle, ${Math.round(Math.max(...ms))} ms worst, longest task ${Math.max(...task)} ms` : 'no answer seen';
    found.push({ way: name, played: got.length, of: N, middle: got.length ? Math.round(mid(ms)) : null, worst: got.length ? Math.round(Math.max(...ms)) : null, task: got.length ? Math.max(...task) : null });
    console.log(`  · ${name}: ${line}${got.length < N ? ` (${got.length} of ${N} seen)` : ''}`);
  };
  /** One way, N times: `go` makes the press, `after` puts things back, neither of them timed. */
  const way = async (name, event, what, go, after = async () => {}) => {
    const got = [];
    for (let i = 0; i < N; i++) {
      try {
        await ev((e, w) => window.__feel.arm(e, w), event, what);
        await go(i);
        await until(() => ev(() => window.__feel.ms !== null), MOST_MS, name);
        await wait(300); // the browser tells of a long task some time after it
        got.push(await ev(() => ({ ms: window.__feel.ms, task: window.__feel.task() })));
      } catch (e) { console.log(`  · ${name}, time ${i + 1}: ${String(e?.message ?? e).slice(0, 160)}`); }
      await after(i).catch(() => {});
    }
    tell(name, got);
  };
  const at = (find, arg) => ev((find, arg) => {
    const el = find === 'tile' ? document.querySelector(`.rail-list [data-bot="${arg}"] .rail-tile`) : document.querySelector(find);
    const r = el?.getBoundingClientRect();
    return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
  }, find, arg);
  const press = async (where, button = 'left') => {
    if (!where) throw new Error('nothing there to press');
    const [x, y] = where, one = (type, more) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
    await one('mouseMoved', {});
    await one('mousePressed', { button, clickCount: 1 });
    await one('mouseReleased', { button, clickCount: 1 });
  };
  const letter = async (c = 'e') => {
    const k = { key: c, code: `Key${c.toUpperCase()}`, windowsVirtualKeyCode: c.toUpperCase().charCodeAt(0) };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: c, unmodifiedText: c });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  };
  const toBox = () => ev(() => document.querySelector('.convo .prompt')?.focus());
  const calm = () => wait(500);
  const here = (id, name) => until(() => ev((id, name, n) => document.querySelector('.convo .prompt')?.dataset.bot === id && document.querySelectorAll('.transcript .bubble').length >= n && document.querySelector('.bot-pill')?.textContent.includes(name), id, name, ROWS), 60000, `${name}'s conversation`);
  try {
    await open(`${base}/?bot=${ada.id}`);
    await here(ada.id, ada.name);
    await wait(2000);
    console.log(`Feel · ${ROWS} messages with pictures and tables, ${BOTS} bots, ${BOTS - 2} of them at work, processor ${SLOW} times slower, each way ${N} times (development build)`);
    await page.send('Emulation.setCPUThrottlingRate', { rate: SLOW });

    await toBox();
    await way('a letter in the message box', 'keydown', 'letter', () => letter());
    let seq = ROWS;
    await way('a letter as a message of the bot comes', 'keydown', 'letter', async () => {
      const row = { seq: ++seq, role: 'assistant', inserted_at: new Date(T0 + seq * 60000).toISOString(), source_markdown: `${ada.name} answer ${seq}: one more word.` };
      stub.rowsBy.get(ada.session).push(row);
      for (const res of stub.streams) if (res.sid === ada.session) res.write(`id: ${seq}\nevent: message\ndata: ${JSON.stringify(row)}\n\n`);
      await letter();
    }, calm);
    await way('a letter as another bot begins or ends its work', 'keydown', 'letter', async (i) => { flip(bea.session, i % 2 ? 'idle' : 'working'); await letter(); }, calm);
    flip(bea.session, 'idle');

    await way('+ to its menu', 'pointerdown', 'menu', async () => press(await at('.convo .round-act')), async () => { await key('Escape'); await calm(); });
    await way("a bot's own menu (right button)", 'pointerdown', 'menu', async () => press(await at('tile', bea.id), 'right'), async () => { await key('Escape'); await calm(); });
    await way('the panel, closed and open', 'pointerdown', 'pill', async () => press(await at('.bot-pill')), calm);
    await way('scrolling, a turn of the wheel', 'wheel', 'scroll', async (i) => {
      const [x, y] = await at('.transcript');
      await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: i < N * 0.75 ? -900 : 900 });
    });

    // Its box is emptied first: what stands there would be read back at each press.
    await toBox();
    await ev(() => { document.execCommand('selectAll'); document.execCommand('delete'); });
    await calm();
    const two = [bea, ada];
    await way('a press on another bot, to its words', 'pointerdown', 'last', async (i) => press(await at('tile', two[i % 2].id)), async (i) => { await here(two[i % 2].id, two[i % 2].name); await wait(800); });

    // The bot answers in a moment and says nothing. Enter sends nothing while it works, so each waits for that to be over.
    if (N % 2) { await press(await at('tile', ada.id)); await here(ada.id, ada.name); }
    await toBox();
    await letter();
    await calm();
    await way('Enter to the message in the conversation', 'keydown', 'sent', () => key('Enter'), async () => { await wait(3000); await toBox(); await letter(); await calm(); });

    const got = [], until4 = Date.now() + 8 * 60000;
    for (let i = 0; i < N && Date.now() < until4; i++) {
      try {
        await reload();
        await until(() => ev(() => window.__first !== null), 90000, 'the first drawing');
        await wait(300);
        got.push(await ev(() => ({ ms: window.__first, task: window.__firstTask() })));
      } catch (e) { console.log(`  · a reload, time ${i + 1}: ${String(e?.message ?? e).slice(0, 160)}`); }
    }
    tell('a reload, to the whole conversation', got);
    console.log(`Feel · as data: ${JSON.stringify({ slow: SLOW, found })}`);
  } finally {
    await page.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {});
    stub.rowsBy.clear();
    stub.stateBy.clear();
    stub.fleet = null;
  }
}
