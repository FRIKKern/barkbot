// The row the words of a message stand on, read from the screen as it was from the pictures of the real app, 1.11.1 (1x,
// dark: h-rest, h-prompt, h-gear, t-00, t-09, h-jump, 22 December 2026): the baseline is 23 under the bubble's top, 45 on
// the second line, in your own messages and the bot's, and 30 under the top of a question card. Ours was 24, 46 and 31.
// At 2x no picture of the real app exists: there it holds ours where it was, 47 and 91.
// The bubble's size is held beside it (36, and 58 with two lines), so the words cannot be right by moving the bubble.
//
// 1x is a Chrome of its own, started at 1x: the run's own is started at 2x, and the override does not make it a 1x screen
// (edges-look.mjs, cmd-hints.mjs). Judged on macOS: another system draws another face, and other rows. There the bubble's size is
// held at 1x all the same, and the row of the words, where it is another, stops the rule at the end: a red that says it is the machine's letters.
import { connect } from '../oracle/cdp.mjs';
import { CHROME, chromeReady, dropProfile, startChrome, stopChrome } from './chrome-launch.mjs';
import { path } from './data.mjs';
import { assertBrowserAllowed } from './no-browser.mjs';
import { decode } from './pixels.mjs';

const WANT = {
  1: { one: { tall: 36, rows: [23] }, two: { tall: 58, rows: [23, 45] }, card: [30] },
  2: { one: { tall: 72, rows: [47] }, two: { tall: 116, rows: [47, 91] }, card: [61] },
};
const PAD = 7, LINE = 22, CARD_PAD = 14; // points

/** The baseline of one line of words, in pixels under `y`, its line box's first row: the last row before the ink falls most.
 *  Tails (g, p, q) go on under it, but hold far less ink. x0 to x1: where the words are. */
export function baseline(img, k, y, x0, x1) {
  const ink = Array.from({ length: LINE * k }, (_, j) => {
    const row = Array.from({ length: x1 - x0 }, (_, i) => { const c = img.at(x0 + i, y + j); return (c[0] + c[1] + c[2]) / 3; });
    const n = new Map(); for (const v of row) n.set(v, (n.get(v) ?? 0) + 1);
    const ground = [...n].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    return row.reduce((t, v) => t + Math.abs(v - ground), 0) / row.length;
  });
  let at = 11 * k;
  for (let j = at; j < 20 * k; j++) if (ink[j] - ink[j + 1] > ink[at] - ink[at + 1]) at = j;
  return at + 1;
}

/** A bubble as drawn: how tall it is, and each line's baseline under its top edge. `box` in points: x, y, w, h of the bubble, x0
 *  and x1 of its words. Its edges are looked for from its empty rim out, in its middle column, till the page's own colour. */
export function bubbleRows(img, k, { x, y, w, h, x0, x1 }, page) {
  const mid = Math.round((x + w / 2) * k), tone = (j) => { const c = img.at(mid, j); return (c[0] + c[1] + c[2]) / 3; };
  const edge = (from, step) => { let j = from; while (j + step >= 0 && j + step < img.height && Math.abs(tone(j + step) - page) > 2.5) j += step; return j; };
  const top = edge(Math.round((y + 4) * k), -1), foot = edge(Math.round((y + h - 4) * k) - 1, 1), lines = Math.round((h - 2 * PAD) / LINE);
  return { tall: foot - top + 1, rows: Array.from({ length: lines }, (_, n) => (PAD + n * LINE) * k + baseline(img, k, top + (PAD + n * LINE) * k, Math.round(x0 * k), Math.round(x1 * k))) };
}

// What is wholly on the screen, between the name at the top and the message box: the bubbles, and the question of a card.
const PLACES = () => {
  const foot = document.querySelector('.convo .composer').getBoundingClientRect().top, seen = (r) => r.top >= 62 && r.bottom <= foot;
  const words = (e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return { x0: r.left, x1: r.right }; };
  const bubbles = [...document.querySelectorAll('.transcript .bubble')].map((b) => ({ role: b.dataset.role, r: b.getBoundingClientRect(), p: b.querySelector('.bubble-text p') }))
    .filter(({ r, p }) => p && seen(r)).map(({ role, r, p }) => ({ role, x: r.x, y: r.y, w: r.width, h: r.height, ...words(p) }));
  const c = document.querySelector('.transcript .qcard-box'), q = c?.querySelector('.qcard-q span'), r = c?.getBoundingClientRect();
  return { bubbles, card: q && seen(r) ? { y: r.y, ...words(q) } : null };
};

export async function wordsHeight({ check, precondition, ev, open, base, page, until, freePort, own }) {
  // The oracle's scene in the window of the pictures. The bot's last message is made narrow, so it has two lines too.
  const others = [], mac = process.platform === 'darwin';
  const hold = async (k, { ev, send }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: k, mobile: false });
    await until(() => ev(() => !!document.querySelector('.transcript .qcard-q') && document.querySelectorAll('.transcript .bubble').length >= 5), 30000, `the oracle scene at ${k}x`).catch(() => {});
    await ev(() => {
      const b = [...document.querySelectorAll('.bubble[data-role=assistant]')].at(-1), p = b?.querySelector('p');
      if (p) { b.style.maxWidth = '200px'; p.style.height = ''; }
      return document.fonts.ready.then(() => null);
    });
    for (const theme of ['dark', 'light']) {
      await ev((t) => { if (t === 'light') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }, theme);
      // What has an end is brought to it (a bubble comes in, a colour changes), and the picture is taken till two are the same.
      const take = async () => {
        await ev(() => { for (const a of document.getAnimations()) if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish(); });
        return { at: await ev(PLACES), png: (await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1042, height: 760, scale: 1 } })).data };
      };
      let was = null, now = await take();
      for (let n = 0; n < 40 && !(was && was.png === now.png && JSON.stringify(was.at) === JSON.stringify(now.at)); n++) { was = now; now = await take(); }
      const img = decode(now.png), side = img.at(94 * k, 300 * k), ground = (side[0] + side[1] + side[2]) / 3;
      const screen = await ev(() => { const e = document.body.appendChild(document.createElement('i')); e.style.border = '0.5px solid'; const edge = getComputedStyle(e).borderTopWidth; e.remove(); return { dpr: devicePixelRatio, edge, one: matchMedia('(resolution: 1dppx)').matches, face: getComputedStyle(document.body).fontFamily }; });
      const read = now.at.bubbles.map((b) => ({ who: b.role === 'user' ? 'own' : 'bot', lines: Math.round((b.h - 2 * PAD) / LINE), ...bubbleRows(img, k, b, ground) }));
      const card = now.at.card && [CARD_PAD * k + baseline(img, k, Math.round((now.at.card.y + CARD_PAD) * k), Math.round(now.at.card.x0 * k), Math.round(now.at.card.x1 * k))];
      const kinds = ['own', 'bot'].flatMap((who) => [1, 2].map((lines) => read.filter((b) => b.who === who && b.lines === lines).length));
      precondition(`${k}x, ${theme}: a screen of ${k} to a point, with a message of one line and of two, own and the bot's, and an answered question`, img.width === 1042 * k && screen.dpr === k && screen.one === (k === 1) && screen.edge === (k === 1 ? '1px' : '0.5px') && kinds.every((n) => n > 0) && !!card, { width: img.width, screen, kinds, card });
      // Said also when it holds, so the numbers can be read in every run.
      console.log(`  · ${k}x, ${theme}, pixels: ${read.map((b) => `${b.who} ${b.tall} tall, baseline ${b.rows.join(' and ')}`).join(' · ')} · question card, baseline ${card[0]}`);
      const want = WANT[k];
      if (k === 1 && !mac) {
        check(`1x, ${theme}: every message's bubble is ${want.one.tall} tall, ${want.two.tall} with two lines`, read.every((b) => b.tall === (b.lines === 1 ? want.one : want.two).tall), { read });
        if (card[0] !== want.card[0] || read.some((b) => b.rows.join() !== (b.lines === 1 ? want.one : want.two).rows.join())) others.push({ theme, face: screen.face, rows: read.map((b) => b.rows), card });
        continue;
      }
      check(`${k}x, ${theme}: every message's words stand ${want.two.rows.join(' and ')} under its top, in a bubble ${want.one.tall} tall, ${want.two.tall} with two lines`, read.every((b) => { const w = b.lines === 1 ? want.one : want.two; return b.tall === w.tall && b.rows.join() === w.rows.join(); }), { read });
      check(`${k}x, ${theme}: a question card's words stand ${want.card[0]} under its top`, card[0] === want.card[0], { card });
    }
  };

  try {
    await open(`${base}/gate/oracle-turn-1040`);
    await hold(2, { ev, send: page.send });
  } finally {
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await open(`${base}/gate/oracle-turn-1040`).catch(() => {});
  }

  assertBrowserAllowed(); // never on a machine marked no-browser; before anything starts
  const port = await freePort(), profile = path('.cache', `behaviour-1x-${port}`);
  const child = startChrome(CHROME, { port, profile }, ['--window-size=1042,760', '--force-device-scale-factor=1', 'about:blank']);
  own(child, profile);
  let one = null;
  try {
    await chromeReady(child, port, 'a Chrome at 1x');
    one = await connect(undefined, port);
    await one.send('Page.navigate', { url: `${base}/gate/oracle-turn-1040` });
    await until(() => one.evaluate(() => { const a = document.querySelector('.app'); return document.readyState === 'complete' && !!a && Object.keys(a).some((n) => n.startsWith('__reactFiber$')); }), 30000, 'the oracle scene at 1x');
    await hold(1, { ev: one.evaluate, send: one.send });
  } finally {
    one?.close();
    await stopChrome(child);
    dropProfile(profile);
  }
  precondition("at 1x the words' rows are judged by the letters of macOS, which this machine does not have: that is the machine, not the app; sizes, and all at 2x, are held above", others.length === 0, { platform: process.platform, others });
}
