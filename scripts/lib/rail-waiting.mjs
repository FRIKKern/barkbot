// A bot that is not open and halts to ask (the fleet stream says blocked) says so on its rail tile,
// '<bot>, Waiting for you', with a mark on its face, and raises one desktop alert '<bot> is waiting
// for you' while BarkBot is away (routes/index.tsx's waiting list; Rail.tsx; chat/notify.ts). Before,
// only the open bot's ask was seen, so a bot in the background could wait unseen for hours. `first`
// is open; a stub Notification (granted) and a stub document.hasFocus (false) go in after the load.
// Control: `first` blocked on its own page adds nothing to its tile. Idle takes the label away.
export async function railWaiting({ check, precondition, ev, open, base, until, wait, live, flip, first, second }) {
  const tile = (n) => ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.getAttribute('aria-label') ?? null, n);
  const mark = (n) => ev((n) => !![...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.querySelector('.rail-waiting'), n);
  const notes = () => ev(() => window.__notes ?? null);
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(1000);
  await ev(() => {
    window.__notes = [];
    document.hasFocus = () => false;
    class Note {
      constructor(title, o = {}) {
        this.rec = { title, body: o.body ?? null, tag: o.tag ?? null, closed: false };
        window.__notes.push(this.rec);
        (window.__noteObjs ??= []).push(this);
      }
      close() { this.rec.closed = true; this.onclose?.(); }
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });
  const before = { header: (await live()).header, first: await tile(first.name), second: await tile(second.name) };
  precondition(`${first.name}'s page is open and ${second.name}'s tile reads plain ${second.name}`, before.header === first.name && before.second === second.name, before);

  // Control: the open bot blocked on its own page: its tile gains nothing, and no alert.
  flip(first.session, 'blocked');
  await wait(800);
  const own = { tile: await tile(first.name), mark: await mark(first.name), notes: await notes() };
  check(`control: ${first.name} blocked on her own page adds nothing to her tile and raises no waiting alert`, own.tile === first.name && !own.mark && Array.isArray(own.notes) && own.notes.length === 0, own);
  flip(first.session, 'idle');
  await wait(300);

  // The other bot halts to ask: its tile says Waiting for you, with the mark, and one alert.
  flip(second.session, 'blocked');
  await until(async () => (await tile(second.name)) === `${second.name}, Waiting for you`, 5000, `${second.name}'s Waiting for you`).catch(() => {});
  await wait(300);
  const asking = { tile: await tile(second.name), mark: await mark(second.name), notes: await notes() };
  check(`${second.name}'s fleet flips to blocked while ${first.name} is open: her tile reads '${second.name}, Waiting for you' with a mark, and with no window focus one '${second.name} is waiting for you' alert`,
    asking.tile === `${second.name}, Waiting for you` && asking.mark && asking.notes?.length === 1 && asking.notes[0].title === `${second.name} is waiting for you`, asking);

  // The live rail has Main, then the two pinned bots. Meta is the key Rail listens for on both platforms.
  const shortcuts = async (unread) => {
    const label = second.name + (unread ? ', Unread activity' : '') + ', Waiting for you';
    const theme = (value) => ev((v) => {
      const root = document.documentElement;
      if (v === null) root.removeAttribute('data-theme');
      else root.dataset.theme = v;
    }, value);
    const meta = (down) => ev(async (down) => {
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: 'Meta', code: 'MetaLeft', metaKey: down }));
      await new Promise(requestAnimationFrame);
    }, down);
    const read = () => ev(([a, b]) => {
      const t = document.querySelector(`.rail-tile[data-pick-bot="${b}"]`);
      const r = t.getBoundingClientRect();
      // The three shadows are solid, centred rings. Include their spread outside the border box.
      const box = (selector) => {
        const e = t.querySelector(selector);
        if (!e) return null;
        const s = getComputedStyle(e), rect = e.getBoundingClientRect();
        const ring = Number(s.boxShadow.match(/ ([\d.]+)px$/)?.[1]);
        const x = rect.x - r.x, y = rect.y - r.y;
        return { x, y, w: rect.width, h: rect.height, ring, left: x - ring, top: y - ring,
          right: x + rect.width + ring, bottom: y + rect.height + ring, visible: s.visibility === 'visible' && s.opacity === '1' };
      };
      return {
        open: document.querySelector('.rail-tile[aria-current="page"]')?.dataset.pickBot === a,
        clear: !document.querySelector('[role=dialog], [role=menu], [role=listbox]'),
        shown: r.width === 54 && r.height === 54 && t.contains(document.elementFromPoint(r.x + 27, r.y + 27)),
        scheme: getComputedStyle(document.documentElement).colorScheme, label: t.getAttribute('aria-label'),
        hints: document.querySelectorAll('.rail-hint').length, number: t.querySelector('.rail-hint')?.textContent,
        hint: box('.rail-hint'), mark: box('.rail-waiting'), dot: box('.unread'),
      };
    }, [first.id, second.id]);
    const at = (b, x, y, w, h, ring) => b?.visible && b.x === x && b.y === y && b.w === w && b.h === h && b.ring === ring;
    const ready = (v, mode) => v.open && v.clear && v.shown && v.scheme === mode && v.label === label &&
      (unread ? at(v.dot, 35, 35, 8, 8, 2) : !v.dot);
    const resting = (v) => v.hints === 0 && at(v.mark, 35, 11, 8, 8, 1.5);
    const saved = await ev(() => document.documentElement.getAttribute('data-theme'));
    try {
      for (const mode of ['dark', 'light']) {
        const which = mode + (unread ? ' with Unread' : ' without Unread');
        await theme(mode);
        const start = await read();
        precondition(which + ': first bot open, second waiting in view, no overlay or number', ready(start, mode) && resting(start), start);
        let held;
        try {
          await meta(true);
          held = await read();
        } finally { await meta(false); }
        const end = await read();
        const { hint, mark: m, dot } = held;
        check(which + ': Meta shows the fixed number with the waiting mark clear below it and clear of Unread',
          ready(held, mode) && held.number === '⌘3' && at(hint, 24.5, 5, 26.5, 19, 2) &&
          m?.visible && m.w === 8 && m.h === 8 && m.ring === 1.5 && m.top > hint.bottom &&
          m.left >= 0 && m.right <= 54 && m.bottom <= 54 && m.right > hint.left && m.left < hint.right &&
          (!dot || m.right < dot.left), held);
        check(which + ': releasing Meta removes every number and puts the mark back', ready(end, mode) && resting(end), end);
      }
    } finally { await theme(saved); }
  };
  await shortcuts(false);

  // Idle again takes the label and the mark away; no second alert.
  flip(second.session, 'idle');
  await until(async () => (await tile(second.name)) === second.name, 5000, `${second.name}'s plain tile`).catch(() => {});
  const done = { tile: await tile(second.name), mark: await mark(second.name), notes: (await notes())?.length };
  check(`${second.name} idle again: her tile reads '${second.name}' with no mark, and no second alert`, done.tile === second.name && !done.mark && done.notes === 1, done);
  await until(async () => (await notes())[0]?.closed, 2000, 'the waiting alert to close').catch(() => {});
  const ended = { focused: await ev(() => document.hasFocus()), notes: await notes() };
  check('idle closes the other bot’s waiting alert while the window is still behind',
    asking.notes?.[0]?.closed === false && !ended.focused && ended.notes?.length === 1 && ended.notes[0].closed, ended);

  // A newer reply under the same tag is not the waiting alert. The other bot's alert stays too.
  flip(second.session, 'blocked');
  await until(async () => (await notes()).length === 2, 3000, 'the next waiting alert').catch(() => {});
  await ev(async ([a, b]) => {
    const { notifyReply } = await import('/src/chat/notify.ts');
    for (const bot of [a, b]) notifyReply(bot.id, bot.name, 'Ready now.', () => {});
  }, [first, second]);
  await until(async () => (await notes()).length === 4, 3000, 'both replies').catch(() => {});
  flip(second.session, 'idle');
  await until(async () => (await tile(second.name)) === second.name, 5000, 'the waiting mark to go again').catch(() => {});
  await wait(200);
  const resumed = { tile: await tile(second.name), notes: await notes() };
  const replies = resumed.notes.slice(2);
  check('idle after another wait and a reply under the same tag leaves both replies open',
    resumed.tile === second.name && resumed.notes[1]?.title === `${second.name} is waiting for you` &&
    replies.length === 2 && replies.every((n) => n.body === 'Ready now.' && !n.closed) &&
    [first, second].every((b) => replies.some((n) => n.tag === `barkbot:${b.id}`)), resumed);
  flip(second.session, 'blocked');
  await until(async () => (await notes()).length === 5, 3000, 'a fresh wait').catch(() => {});
  const fresh = (await notes())[4];
  flip(second.session, 'working');
  await until(async () => (await notes())[4]?.closed, 3000, 'the alert to close on resuming work').catch(() => {});
  const back = { tile: await tile(second.name), notes: await notes() };
  check('work resumes without a reply and only the waiting bot’s alert closes',
    fresh?.title === `${second.name} is waiting for you` && !fresh.closed && back.tile === `${second.name}, Working` &&
    back.notes.length === 5 && back.notes[4].closed && back.notes.some((n) => n.tag === `barkbot:${first.id}` && !n.closed), back);
  // Leaving Working while away gives the same bot a real unread dot. Let it ask again before focus clears it.
  try {
    flip(second.session, 'idle');
    await until(async () => (await tile(second.name)) === `${second.name}, Unread activity`, 5000, 'the unread reply');
    flip(second.session, 'blocked');
    await until(async () => (await tile(second.name)) === `${second.name}, Unread activity, Waiting for you`, 5000, 'both marks');
    await wait(300);
    await shortcuts(true);
  } finally {
    await ev(() => { document.hasFocus = () => true; window.dispatchEvent(new Event('focus')); });
    flip(second.session, 'idle');
  }
}
