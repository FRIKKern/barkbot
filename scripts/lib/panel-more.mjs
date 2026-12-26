// The details panel's line More (Details.tsx), under Voice chat: BarkBot's own cards, Notifications, Open work and Turns,
// lie under it, and the real app (Grok Bot 1.11.1) has none of them. Closed the first time; a press opens it, by mouse or
// by keyboard with the focus staying on it; a reload keeps it as it was left. Closed with the bot's desktop alerts off it
// says Notifications off, in the panel's narrowest place (208 wide, at 720) too, uncut; open it says nothing.
// Control: with the alerts on the closed line reads More alone. A headless Chrome blocks notifications, and the line would
// truly say Notifications blocked: a stub Notification, granted, stands in every page of this rule (as in bot-alerts-master.mjs).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KEY = 'barkbot.panelMore';
const LINE = 'aside.details .more-row';
const SWITCH = '.set-switch[aria-label="Desktop alerts for this bot"]';
const SOURCE = `try { if (localStorage.getItem('${KEY}') === null) localStorage.setItem('${KEY}', 'open'); } catch {}`;

const GRANTED = `(() => {
  class Note { close() {} }
  Note.permission = 'granted';
  Note.requestPermission = () => Promise.resolve('granted');
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
})();`;

/** Every page of the run starts with the line open, unless it was folded; `off` and `on` for the rule below. */
export async function moreStartsOpen(page) {
  const add = async () => (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: SOURCE })).identifier;
  let identifier = await add();
  return {
    off: async () => { await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); },
    on: async () => { identifier = await add(); },
  };
}

/** Where the panel's words begin, the titles' and the cards', and where the arrows of Voice and More end. Closed and open. */
const places = (ev) => ev(() => {
  const at = (e) => { if (!e) return null; const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left * 100) / 100; };
  const q = (s) => document.querySelector(`aside.details ${s}`), end = (s) => { const r = q(s)?.getBoundingClientRect(); return r ? Math.round(r.right * 100) / 100 : null; };
  return { more: at(q('.more-row .row-label > span')), voice: at(q('.pick:has(> .pick-value) .pick-label > span')), computer: at(q('.computer-name')), titles: [...document.querySelectorAll('aside.details .tabpanel .section-title > span')].map(at), arrows: [end('.pick-value svg path'), end('.more-row svg path')] };
});
const inLine = (p) => p.more !== null && p.titles.length > 0 && [p.voice, p.computer, ...p.titles].every((x) => x !== null && Math.abs(x - p.more) <= 1) && p.arrows.every((x) => x !== null) && Math.abs(p.arrows[0] - p.arrows[1]) <= 1;

export async function panelMore({ check, precondition, ev, open, reload, base, until, wait, live, click, key, page, moreLine, bot }) {
  const look = () => ev((l, s) => {
    const line = document.querySelector(l), label = line?.querySelector('.row-label');
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section-title > span')].map((t) => t.textContent);
    const words = [...(label?.children ?? [])].map((w) => w.textContent);
    // Uncut: each word's own box lies inside the row's, and the row inside the panel.
    const box = line?.getBoundingClientRect(), panel = document.querySelector('aside.details').getBoundingClientRect();
    const whole = !!box && box.left >= panel.left && box.right <= panel.right && [...label.children].every((w) => { const r = w.getBoundingClientRect(), o = label.getBoundingClientRect(); return r.width > 0 && r.left >= o.left - 0.5 && r.right <= o.right + 0.5 && r.top >= box.top && r.bottom <= box.bottom; });
    return { line: !!line, expanded: line?.getAttribute('aria-expanded') ?? null, words, whole, titles, focused: !!line && document.activeElement === line, alerts: document.querySelector(s)?.getAttribute('aria-checked') ?? null, panel: Math.round(panel.width) };
  }, LINE, SWITCH);
  const there = async () => {
    await until(async () => (await live()).header === bot.name, 15000, `${bot.name}'s page`).catch(() => {});
    await until(async () => (await look()).line, 5000, 'the line More').catch(() => {});
    await wait(300);
    return look();
  };
  const press = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
    return look();
  };
  const own = (s) => s.titles.filter((t) => t === 'Notifications' || t === 'Open work' || t === 'Turns');
  const forget = () => ev((k) => { try { localStorage.removeItem(k); localStorage.removeItem('barkbot.mutedBots'); } catch {} }, KEY);

  // BARKBOT_SHOTS=<folder> also saves panel-more-<closed|open>.png there (evidence for a person, no check reads it).
  const shot = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `panel-more-${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };

  await moreLine.off();
  let granted = null;
  try {
    granted = (await page.send('Page.addScriptToEvaluateOnNewDocument', { source: GRANTED })).identifier;
    await open(`${base}/?bot=${bot.id}`);
    await forget();
    await reload();
    const first = await there();
    precondition(`${bot.name}'s page shows the panel's Activity`, first.titles.includes('Computer') || first.titles.includes('Voice chat'), first);
    check('the first time, the line More is closed and none of Notifications, Open work and Turns is shown; with the alerts on it says nothing else',
      first.line && first.expanded === 'false' && own(first).length === 0 && first.words.join('|') === 'More', first);

    const shut = await places(ev);
    check('closed, More begins where Voice, Bot\'s computer and the titles do, and its arrow ends where Voice\'s does', inLine(shut), shut);
    await shot('closed');

    const opened = await press(LINE);
    const wide = await places(ev);
    check('open, it stands there still', inLine(wide) && wide.more === shut.more && wide.titles.length > shut.titles.length, wide);
    await shot('open');
    check('a press opens it: the Notifications card stands under it', opened.expanded === 'true' && opened.titles.at(-own(opened).length) === 'Notifications' && opened.alerts === 'true', opened);
    await reload();
    const kept = await there();
    check('a reload keeps it open', kept.expanded === 'true' && kept.alerts === 'true', kept);

    const off = await press(SWITCH);
    precondition(`${bot.name}'s desktop alerts are pressed off`, off.alerts === 'false', off);
    await ev((l) => document.querySelector(l)?.focus(), LINE);
    await key('Enter');
    await wait(250);
    const folded = await look();
    check('Enter on it folds the cards away, and the focus stays on it', folded.expanded === 'false' && own(folded).length === 0 && folded.focused, folded);
    check('closed with the bot\'s alerts off it says Notifications off, whole', folded.words.join('|') === 'More|Notifications off' && folded.whole, folded);
    await reload();
    const still = await there();
    check('a reload keeps it closed, still saying Notifications off', still.expanded === 'false' && still.words.join('|') === 'More|Notifications off', still);

    await page.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 760, deviceScaleFactor: 1, mobile: false });
    await wait(300);
    if ((await look()).panel < 100) await press('.bot-pill');
    await wait(500);
    const narrow = await look();
    precondition('the panel is open at 720', narrow.panel > 100, narrow);
    check('at 720, the panel at its narrowest, both words are whole', narrow.words.join('|') === 'More|Notifications off' && narrow.whole, narrow);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});
    await forget().catch(() => {});
    if (granted) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: granted }).catch(() => {});
    await moreLine.on();
  }
}
