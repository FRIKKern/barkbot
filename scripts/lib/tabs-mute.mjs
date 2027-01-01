// A bot's desktop alerts switched off in one tab (chat/mute.ts) are off in the other open tabs at
// once: each tab drops its copy of barkbot.mutedBots on the storage event. Two tabs as
// fleet-tabs.mjs opens them: this page is A, a second tab B from CDP Target.createTarget on the
// browser's own connection. Control: B shows the switch on before A's press.
// And the tab behind does not tell of a reply in the bot that the other one shows with the focus (chat/notify.ts useFront): before, it did.
// Of another bot's it still tells, as the one in front says nothing of it.
const SWITCH = '.set-switch[aria-label="Desktop alerts for this bot"]';
const state = (s) => document.querySelector(s)?.getAttribute('aria-checked') ?? null;

export async function tabsMute({ check, precondition, connect, chromeJson, ev, open, base, until, wait, bot: { name, id } }) {
  const url = `${base}/?bot=${id}`;
  await open(url);
  await ev(() => localStorage.removeItem('barkbot.mutedBots'));
  await open(url);
  await until(async () => (await ev(state, SWITCH)) === 'true', 15000, `${name}'s Desktop alerts switch in A`).catch(() => {});
  const browser = await connect(await chromeJson('version'));
  const { targetId } = await browser.send('Target.createTarget', { url });
  const t = (await chromeJson('list')).find((x) => x.id === targetId);
  const b = await connect(t);
  const inB = () => b.evaluate(state, SWITCH).catch(() => null);
  try {
    await until(async () => (await inB()) === 'true', 20000, `${name}'s Desktop alerts switch in B`).catch(() => {});
    const before = { a: await ev(state, SWITCH), b: await inB() };
    precondition(`${name}'s page is open in two tabs, Desktop alerts for this bot on in both`, before.a === 'true' && before.b === 'true', before);
    await ev((s) => document.querySelector(s)?.click(), SWITCH);
    await until(async () => (await inB()) === 'false', 3000, "B's switch to turn off").catch(() => {});
    const after = { a: await ev(state, SWITCH), b: await inB(), kept: await b.evaluate(() => localStorage.getItem('barkbot.mutedBots')).catch(() => null) };
    check(`switching Desktop alerts for ${name} off in tab A flips tab B's switch to off without a reload (control: B showed on before)`,
      before.b === 'true' && after.a === 'false' && after.b === 'false' && JSON.parse(after.kept ?? '[]').includes(id), { before, after });

    // B is read in, A is behind: a reply A hears in B's bot is not told by A, one in another bot is. Once B is closed, the first is too. A stub Notification (granted)
    // in A keeps what it is given; notifyReply is called as the page calls it.
    await b.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const inFront = await b.evaluate(() => (window.dispatchEvent(new Event('focus')), document.hasFocus() && !document.hidden)).catch(() => null);
    const behind = await ev(() => {
      window.__notes = [];
      class Note {
        constructor(title, o = {}) {
          for (const note of window.__notes) if (o.tag && note.tag === o.tag) note.replaced = true;
          this.record = { title, body: o.body ?? null, tag: o.tag, closes: 0, replaced: false };
          window.__notes.push(this.record);
        }
        close() { this.record.closes++; }
      }
      Note.permission = 'granted';
      Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
      document.hasFocus = () => false;
      window.dispatchEvent(new Event('blur'));
      return !document.hasFocus();
    });
    await wait(200);
    precondition(`${name}'s page has the focus in tab B and not in tab A`, inFront === true && behind === true, { inFront, behind });
    const reply = (to, words) => ev(async ([i, n, w]) => {
      const { notifyReply } = await import('/src/chat/notify.ts');
      notifyReply(i, n, w, () => {});
      await new Promise((ok) => setTimeout(ok, 300));
      return window.__notes.map((x) => x.body);
    }, [to, name, words]);
    // The Ada/Bea pair from behaviour.mjs. Cal only needs a distinct notification tag.
    const bea = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
    const front = (who, bot) => b.evaluate(async ([n, i]) => {
      const held = (await navigator.locks.query()).held.filter((l) => l.name.startsWith('barkbot.front '));
      return document.hasFocus() && !document.hidden && document.querySelector('.convo-head [role=heading]')?.textContent.trim() === n &&
        new URLSearchParams(location.search).get('bot') === i && held.length === 1 && held[0].name.endsWith(' ' + i);
    }, [who, bot]);
    const ready = async (who, bot) => {
      await until(() => front(who, bot), 10000, who + ' in front').catch(() => {});
      precondition('B shows ' + who + ' and holds the front lock', await front(who, bot));
    };
    const pick = async (who, bot) => {
      await b.evaluate((n) => [...document.querySelectorAll('.rail-tile')].find((t) => t.getAttribute('aria-label')?.split(', ')[0] === n)?.click(), who);
      await ready(who, bot);
    };
    const notes = () => ev(() => ({ behind: !document.hasFocus(), alerts: window.__notes }));
    const openNote = (note) => note?.closes === 0 && !note.replaced;
    await ready(name, id);
    await ev(async (i) => {
      const { notifyReply } = await import('/src/chat/notify.ts');
      notifyReply(i, 'Bea', 'Ready.', () => {});
      notifyReply('cal', 'Cal', 'Done.', () => {});
    }, bea);
    await until(async () => (await notes()).alerts.length === 2, 5000, 'both replies in A').catch(() => {});
    const shown = await notes();
    precondition('A is behind with open replies for Bea and Cal', shown.behind && shown.alerts.length === 2 &&
      shown.alerts.every(openNote) && shown.alerts.some((n) => n.tag === 'barkbot:' + bea && n.body === 'Ready.') &&
      shown.alerts.some((n) => n.tag === 'barkbot:cal' && n.body === 'Done.'), shown);

    await pick('Bea', bea);
    await until(async () => (await notes()).alerts.some((n) => n.title === 'Bea' && n.closes), 5000, 'Bea’s reply to close').catch(() => {});
    const seen = await notes();
    check('picking Bea in B closes her reply once in A while Cal stays open and A stays behind',
      seen.behind && seen.alerts.length === 2 && seen.alerts.find((n) => n.title === 'Bea')?.closes === 1 &&
      openNote(seen.alerts.find((n) => n.title === 'Cal')), seen);

    await pick(name, id);
    await ev(async (i) => (await import('/src/chat/notify.ts')).notifyReply(i, 'Bea', 'More.', () => {}), bea);
    await until(async () => (await notes()).alerts.length === 3, 5000, 'a fresh reply').catch(() => {});
    const fresh = await notes();
    check('a new Bea reply alerts again after B leaves Bea', fresh.behind && fresh.alerts.length === 3 &&
      fresh.alerts[2].body === 'More.' && openNote(fresh.alerts[2]), fresh);

    await ev(async (i) => (await import('/src/chat/notify.ts')).notifyAsk(i, 'Bea', { what: 'Continue?' }, () => {}), bea);
    await until(async () => (await notes()).alerts.at(-1)?.title === 'Bea is waiting for you', 5000, 'Bea’s ask').catch(() => {});
    const ask = await notes();
    precondition('Bea has an open ask in A', ask.alerts.at(-1)?.title === 'Bea is waiting for you' && openNote(ask.alerts.at(-1)), ask);
    await pick('Bea', bea);
    await wait(300);
    const kept = await notes();
    check('reading Bea leaves her ask and Cal’s reply open in A', kept.behind && kept.alerts.length === ask.alerts.length &&
      openNote(kept.alerts.at(-1)) && openNote(kept.alerts.find((n) => n.title === 'Cal')), kept);
    await pick(name, id);
    await ev(() => { window.__notes = []; });

    const read = await reply(id, 'Read in the other tab.');
    const other = await reply('made-up', 'In a bot nobody looks at.');
    await browser.send('Target.closeTarget', { targetId });
    await until(() => ev(async () => !(await navigator.locks.query()).held.some((l) => l.name.startsWith('barkbot.front '))), 5000, "B's lock to go").catch(() => {});
    const alone = await reply(id, 'Nobody reads this.');
    check('a reply heard in tab A while tab B has the focus on that bot shows no notification, and one in another bot does; once B is closed, the first does too',
      read.length === 0 && other.join() === 'In a bot nobody looks at.' && alone.join() === 'In a bot nobody looks at.,Nobody reads this.', { read, other, alone });
  } finally {
    await ev(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); }).catch(() => {});
    await ev(() => localStorage.removeItem('barkbot.mutedBots')).catch(() => {});
    await wait(200);
    await browser.send('Target.closeTarget', { targetId }).catch(() => {});
    b.close(); browser.close();
  }
}
