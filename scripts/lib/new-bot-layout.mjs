// The New Bot dialog as Grok 1.11.1 lays it out, on the live page, at 1040 x 760, on a phone
// (390 x 844, 375 x 667 and 320 x 568, also with 15 px of it taken by a scrollbar that always shows) and in a short window (390 x 480): 13 shapes in 7 and 6; 12 colours in one row, on
// a phone in two of 6, 6 px or more between two dots, and Down goes to the dot under; the picked shape's ring inside its
// own button, also the star's and the sparkle's, which reach furthest; nothing cut off sideways, every target 24 px or more (WCAG 2.5.8). The labels Name and Avatar name what is under them. Tab goes on in the order seen, and in
// each window the field and the two picked looks come into view as they are reached, Cancel and Create always are.
// Control: the shapes and dots the dialog holds are all there, and Create is off until there is a name.
// Its edges, from film-newbot: the name's edge is brighter while it is written in (78 on 31; 53 at rest, as the looks' card), and in
// dark the dialog has no line round it, only a shade. Before, the name's edge never changed and a line of 41 stood round the dialog.
// BARKBOT_SHOTS=<folder> also saves new-bot.png there, 1042 x 760 as the film (evidence for a person, no check reads it).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIALOG = '.dialog.new-bot';
const WINDOWS = [[1040, 760], [390, 844], [390, 480], [375, 667], [320, 568], [305, 568]];
const ORDER = ['Bot name', 'shape', 'color', 'Cancel', 'Create'];

export async function newBotLayout({ check, precondition, ev, open, base, until, wait, live, key, click, page, id, name }) {
  const look = () => ev((q) => {
    const d = document.querySelector(q);
    if (!d) return null;
    const rows = (sel) => { const n = new Map(); for (const b of d.querySelectorAll(sel)) { const t = Math.round(b.getBoundingClientRect().top); n.set(t, (n.get(t) ?? 0) + 1); } return [...n].sort((a, b) => a[0] - b[0]).map((x) => x[1]); };
    const box = d.getBoundingClientRect(), body = d.querySelector('.dialog-body');
    const targets = [...d.querySelectorAll('button, input, textarea')].map((b) => { const r = b.getBoundingClientRect(); return { name: b.getAttribute('aria-label') ?? b.textContent, w: r.width, h: r.height, l: r.left, r: r.right }; });
    const field = d.querySelector('.new-bot-name'), looks = d.querySelector('.new-bot-looks');
    return {
      window: [innerWidth, innerHeight], shapes: rows('.shape-btn'), dots: rows('.swatch'), sideways: body.scrollWidth - body.clientWidth,
      inWindow: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
      small: targets.filter((t) => t.w < 24 || t.h < 24), cut: targets.filter((t) => t.l < box.left || t.r > box.right),
      field: [...field.labels].map((l) => l.textContent.trim()), group: [looks.getAttribute('role'), document.getElementById(looks.getAttribute('aria-labelledby'))?.textContent.trim()],
      off: d.querySelector('.pill.primary').disabled,
      // The least room between two dots beside or under each other: from edge to edge, as they are drawn.
      apart: (() => { const c = [...d.querySelectorAll('.swatch > span')].map((s) => { const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; }); let least = Infinity; c.forEach(([x, y, w], i) => c.slice(i + 1).forEach(([a, b]) => { least = Math.min(least, Math.hypot(a - x, b - y) - w); })); return Math.round(least * 10) / 10; })(),
    };
  }, DIALOG);
  // What has the focus, and whether it is there to be seen: its middle is in the window with nothing over it.
  const at = () => ev((q) => {
    const e = document.activeElement, label = e.getAttribute('aria-label') ?? e.textContent.trim(), r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { name: /character (shape|color)$/.exec(label)?.[1] ?? label, picked: e.getAttribute('aria-pressed'), in: !!e.closest(q), seen: !!hit && (e === hit || e.contains(hit)) };
  }, DIALOG);
  const buttons = () => ev((q) => [...document.querySelectorAll(`${q} .dialog-foot > .pill`)].map((e) => { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (e === hit || e.contains(hit)); }), DIALOG);
  // Each colour picked in turn, in one theme: how its dot, the shapes in it and the bot above read on what they stand on, by their fill and by
  // their edge (0 with none), as the browser says they are drawn. Any way of writing a colour is read by drawing it.
  const looksSeen = (theme) => ev(async (q, theme) => {
    const root = document.documentElement, was = root.dataset.theme, d = document.querySelector(q), ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const drawn = (...colours) => { ctx.clearRect(0, 0, 1, 1); for (const c of colours) { ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); } return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const light = (c) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0) + 0.05;
    const reads = (a, b) => { const [x, y] = [light(a), light(b)]; return Math.round((Math.max(x, y) / Math.min(x, y)) * 100) / 100; };
    const shape = (path, ground) => { const s = getComputedStyle(path); return [reads(drawn(s.fill), ground), s.stroke !== 'none' && parseFloat(s.strokeWidth) >= 1 ? reads(drawn(s.stroke), ground) : 0]; };
    if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
    const card = drawn(getComputedStyle(d.querySelector('.new-bot-looks')).backgroundColor), page = drawn(getComputedStyle(d).backgroundColor), out = {};
    for (const b of d.querySelectorAll('.swatch')) {
      b.click();
      for (let i = 0; i < 50 && b.getAttribute('aria-pressed') !== 'true'; i++) await new Promise((ok) => requestAnimationFrame(ok));
      const s = getComputedStyle(b.firstElementChild), edge = s.borderTopStyle === 'solid' && parseFloat(s.borderTopWidth) >= 1;
      out[b.getAttribute('aria-label').split(' ')[0]] = { picked: b.getAttribute('aria-pressed'), ring: s.boxShadow !== 'none', dot: [reads(drawn(s.backgroundColor), card), edge ? reads(drawn(s.backgroundColor, s.borderTopColor), card) : 0],
        shapes: [...d.querySelectorAll('.shape-btn .shape > path:first-child')].map((p) => shape(p, card)), bot: shape(d.querySelector('.new-bot-preview .shape > path:first-child'), page) };
    }
    if (was === undefined) delete root.dataset.theme; else root.dataset.theme = was;
    d.querySelector('[aria-label="Blue character color"]').click();
    return { card, page, out };
  }, DIALOG, theme);
  const seen = {};
  let tones = null;
  try {
    for (const [width, height] of WINDOWS) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
      await open(`${base}/?bot=${id}`);
      await until(async () => (await live()).header === name, 15000, `${name}'s page`).catch(() => {});
      await until(() => ev(() => !!document.querySelector('button[aria-label="New Bot"]:not(.rail-tile)')), 5000, 'the New Bot button').catch(() => {});
      await ev(() => document.querySelector('button[aria-label="New Bot"]:not(.rail-tile)')?.click());
      await until(async () => !!(await look()), 5000, 'the New Bot dialog').catch(() => {});
      await wait(200);
      if (width === 1040 && process.env.BARKBOT_SHOTS) {
        const size = async (w) => { await page.send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 0, mobile: false }); await until(() => ev((n) => innerWidth === n, w), 3000, 'the size').catch(() => {}); await wait(200); };
        await size(1042);
        writeFileSync(join(process.env.BARKBOT_SHOTS, 'new-bot.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        await size(width);
      }
      const l = await look();
      // How strong the name's edge is with the focus, which it has as the dialog opens, and without; and the dialog's own line and shade.
      l && (l.edges = await ev((q) => {
        const d = document.querySelector(q), f = d.querySelector('.new-bot-name'), alpha = (c) => (c === 'transparent' ? 0 : Number(/[,/]\s*([\d.]+)\)$/.exec(c)?.[1] ?? 1)), edge = () => alpha(getComputedStyle(f).borderTopColor);
        const opened = document.activeElement === f, on = edge(); f.blur(); const off = edge(); f.focus();
        return { opened, on, off, dialog: alpha(getComputedStyle(d).borderTopColor), shade: getComputedStyle(d).boxShadow, theme: document.documentElement.dataset.theme ?? null };
      }, DIALOG));
      // Each of the two that reach furthest, picked: how far its ring stands out of its button, 0 or less when inside.
      l && (l.out = await ev(async (q) => {
        const d = document.querySelector(q), was = d.querySelector('.shape-btn[aria-pressed=true]'), out = {};
        for (const s of ['star', 'sparkle']) {
          const b = d.querySelector(`[aria-label="${s} character shape"]`); b.click();
          for (let i = 0; i < 50 && !b.querySelector('.shape-on'); i++) await new Promise((ok) => requestAnimationFrame(ok));
          const r = b.getBoundingClientRect(), o = b.querySelector('.shape-on').getBoundingClientRect();
          out[s] = Math.round(Math.max(r.left - o.left, o.right - r.right, r.top - o.top, o.bottom - r.bottom) * 100) / 100;
        }
        was.click(); return out;
      }, DIALOG));
      // Down from the first dot: the one under it where there are two rows, nowhere where there is one.
      const down = async () => {
        await ev((q) => { const b = document.querySelector(`${q} .swatch`); b.click(); b.focus(); }, DIALOG); await wait(50);
        await key('ArrowDown'); await wait(50);
        const to = await ev((q) => [...document.querySelectorAll(`${q} .swatch`)].indexOf(document.activeElement), DIALOG);
        await ev((q) => document.querySelector(`${q} [aria-label="Blue character color"]`).click(), DIALOG); await wait(50);
        return to;
      };
      if (l) l.down = await down();
      if (l && width === 390 && height === 844) tones = { dark: await looksSeen(null), light: await looksSeen('light') };
      precondition(`New Bot is open at ${width} x ${height}`, l?.window.join() === `${width},${height}`, l);
      // A press on the word Name goes to the field; then Tab, with a name so that Create can be reached. The dots reached
      // above have scrolled a short window: the word is brought back first, or the press lands outside and closes the dialog.
      const word = await ev((q) => { document.activeElement.blur(); const w = document.querySelector(`${q} label`); w.scrollIntoView({ block: 'center' }); const r = w.getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; }, DIALOG);
      await click(...word);
      const walk = [await at()], foot = [await buttons()];
      await page.send('Input.insertText', { text: 'Pip' });
      for (let i = 1; i < ORDER.length; i++) { await key('Tab'); await wait(50); walk.push(await at()); foot.push(await buttons()); }
      seen[`${width} x ${height}`] = { ...l, walk, foot };
      await ev((q) => { const f = document.querySelector(`${q} .new-bot-name`); f?.focus(); f?.select(); }, DIALOG);
      await key('Backspace');
      await key('Escape');
      await until(async () => !(await look()), 3000, 'the dialog to close').catch(() => {});
    }
    const each = (f) => Object.values(seen).every(f);
    check('New Bot: 13 shapes in rows of 7 and 6, and 12 colours in one row at 1040 px, in two of 6 on a phone, with 6 px or more between any two', each((l) => l.shapes.join() === '7,6' && l.dots.join() === (l.window[0] === 1040 ? '12' : '6,6') && l.apart >= 6), seen);
    // Every part as [fill, edge]. Read in light on 240 (the card) and 255 (the page), in dark on 31 and 18: the grounds prove which theme was drawn.
    const parts = (c) => [c.dot, c.bot, ...c.shapes], each12 = (t, f) => { const all = Object.entries(t?.out ?? {}); return all.length === 12 && all.every(([name, c]) => c.picked === 'true' && c.shapes.length === 13 && f(name, c)); };
    const PALE = ['Orange', 'Amber', 'Yellow', 'Green', 'Cyan'];
    precondition('New Bot was read in light and in dark, on each theme\'s own grounds', tones?.light.card[0] === 240 && tones.light.page[0] === 255 && tones.dark.card[0] === 31 && tones.dark.page[0] === 18, tones);
    check('New Bot in light: each of the twelve colours reads 3:1 or more, by itself or by its edge, as a dot, on all 13 shapes and on the bot above', each12(tones.light, (n, c) => c.ring && parts(c).every((p) => Math.max(...p) >= 3)), tones.light);
    check('New Bot in light: the edge is on the five that read under 3:1 by themselves on the card, and on no other (control: none in dark)',
      each12(tones.light, (n, c) => PALE.includes(n) === c.dot[0] < 3 && parts(c).every(([, edge]) => edge > 0 === PALE.includes(n))) && each12(tones.dark, (n, c) => parts(c).every(([, edge]) => edge === 0)), tones);
    check('New Bot: the ring round a picked star or sparkle stays inside its button', each((l) => l.out.star <= 0.5 && l.out.sparkle <= 0.5), seen);
    check('New Bot: Down from the first dot goes to the one under it on a phone, and stays where the dots are one row (control)', each((l) => l.down === (l.window[0] === 1040 ? 0 : 6)), seen);
    check('New Bot: it stays in the window, nothing in it is cut off sideways, and every target is 24 px or more', each((l) => l.inWindow && l.sideways <= 0 && !l.cut.length && !l.small.length), seen);
    check('New Bot: it opens with the focus in the name, whose edge is then 22 % ink, and 10 % without the focus (1.11.1, film-newbot)', each((l) => l.edges.opened && Math.abs(l.edges.on - 0.22) < 0.01 && Math.abs(l.edges.off - 0.1) < 0.01), seen);
    check('New Bot: in dark no line stands round the dialog, only a shade (1.11.1, film-newbot)', each((l) => l.edges.theme !== 'light' && l.edges.dialog === 0 && l.edges.shade !== 'none'), seen);
    check('New Bot: the label Name is the field\'s and Avatar the looks\', and Create is off until there is a name', each((l) => l.field.join() === 'Name' && l.group.join() === 'group,Avatar' && l.off), seen);
    check('New Bot: a press on Name and then Tab goes field, picked shape, picked colour, Cancel, Create, each in view as it is reached', each((l) => l.walk.map((w) => w.name).join() === ORDER.join() && l.walk.every((w) => w.in && w.seen) && l.walk[1].picked === 'true' && l.walk[2].picked === 'true'), seen);
    check('New Bot: Cancel and Create are in view all the way, however short the window', each((l) => l.foot.every((f) => f.length === 2 && f.every(Boolean))), seen);
  } finally {
    if (await look().catch(() => null)) await key('Escape').catch(() => {});
    await ev(() => localStorage.removeItem('barkbot.draft.:new-bot')).catch(() => {}); // the name typed here
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
