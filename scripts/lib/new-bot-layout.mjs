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

/** The colours that read under 3:1 by themselves on the looks' ground in light, 240, and have an edge there (styles/light.css). */
export const PALE = ['Orange', 'Amber', 'Yellow', 'Green', 'Cyan'];

/** The looks in the box `q` (Create new Bot, or the avatar editor) as the browser says they are drawn, in `theme` (null: dark), with each of
 *  `picks` picked in turn. Of every dot, picked or not, of the 13 shapes and of the bot above (Create new Bot has one): how clearly its fill
 *  and its edge read on what they really stand on. What is see-through counts for what is seen of it, and an edge that is not there, or not
 *  to be seen, is 0. Of the picked dot also its ring. `spoil` is css laid over the page meanwhile, for a control. The colour that was picked,
 *  the theme and the css are put back whatever happens. */
export const looksSeen = (ev, q, theme, picks, spoil = '') => ev(async (q, theme, picks, spoil) => {
  const root = document.documentElement, d = document.querySelector(q), themed = root.getAttribute('data-theme'), first = d.querySelector('.swatch[aria-pressed="true"]');
  const css = Object.assign(document.createElement('style'), { textContent: spoil }), ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const named = (b) => b.getAttribute('aria-label').split(' ')[0];
  // Any way of writing a colour, as [r, g, b, a]: drawn on nothing and read.
  const colour = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'rgb(0 0 0 / 0)'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const p = ctx.getImageData(0, 0, 1, 1).data; return [p[0], p[1], p[2], p[3] / 255]; };
  const over = (c, ground, a = c[3]) => [0, 1, 2].map((i) => c[i] * a + ground[i] * (1 - a));
  const light = (c) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0) + 0.05;
  const reads = (a, b) => Math.max(light(a), light(b)) / Math.min(light(a), light(b));
  // The first ground that is not see-through, with every wash between it and the element laid on it.
  const ground = (e) => { const washes = []; for (let x = e; x; x = x.parentElement) { const c = colour(getComputedStyle(x).backgroundColor); washes.push(c); if (c[3] === 1) break; } return washes.reverse().reduce((g, c) => over(c, g), [255, 255, 255]); };
  // How much of an element is seen: its own opacity and all it stands in; nothing while it is hidden.
  const seen = (e) => { let o = getComputedStyle(e).visibility === 'visible' ? 1 : 0; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); o *= s.display === 'none' ? 0 : Number(s.opacity); } return o; };
  const dot = (b) => {
    const e = b.firstElementChild, s = getComputedStyle(e), g = ground(b), o = seen(e), fill = over(colour(s.backgroundColor), g);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((x) => [s[`border${x}Style`], s[`border${x}Width`], s[`border${x}Color`]].join());
    const c = colour(s.borderTopColor), drawn = sides.every((x) => x === sides[0]) && s.borderTopStyle === 'solid' && parseFloat(s.borderTopWidth) >= 1 && c[3] > 0;
    return [reads(over([...fill, 1], g, o), g), drawn ? reads(over([...over(c, fill), 1], g, o), g) : 0];
  };
  const shape = (p) => {
    const s = getComputedStyle(p), g = ground(p.closest('button, .new-bot-preview')), o = seen(p), f = colour(s.fill), l = s.stroke === 'none' ? [0, 0, 0, 0] : colour(s.stroke), a = l[3] * Number(s.strokeOpacity) * o;
    return [reads(over(f, g, f[3] * Number(s.fillOpacity) * o), g), parseFloat(s.strokeWidth) >= 1 && a > 0 ? reads(over(l, g, a), g) : 0];
  };
  // The ring of the picked dot: 1 wide, 3 out, on 3 of its ground. How it reads, or 0.
  const ring = (b) => {
    const g = ground(b), layers = getComputedStyle(b.firstElementChild).boxShadow.split(/,\s*(?![^(]*\))/).map((x) => /^(.+\)) 0px 0px 0px (\d+)px$/.exec(x));
    if (layers.length !== 2 || !layers.every(Boolean) || layers[0][2] !== '3' || layers[1][2] !== '4' || reads(over(colour(layers[0][1]), g), g) > 1.01) return 0;
    return reads(over(colour(layers[1][1]), g), g);
  };
  const swatches = [...d.querySelectorAll('.swatch')], lands = async (b) => { b.click(); for (let i = 0; i < 50 && b.getAttribute('aria-pressed') !== 'true'; i++) await new Promise((ok) => requestAnimationFrame(ok)); return b.getAttribute('aria-pressed') === 'true'; };
  const out = { ground: ground(d.querySelector('.shape-btn'))[0], page: ground(d.querySelector('.new-bot-preview') ?? d)[0], picks: [], back: false };
  try {
    document.head.append(css);
    if (theme) root.setAttribute('data-theme', theme); else root.removeAttribute('data-theme');
    out.ground = ground(d.querySelector('.shape-btn'))[0];
    out.page = ground(d.querySelector('.new-bot-preview') ?? d)[0];
    for (const name of picks) {
      const b = swatches.find((x) => named(x) === name), landed = await lands(b), bot = d.querySelector('.new-bot-preview .shape > path:first-child');
      out.picks.push({ name, landed, ring: ring(b), dots: swatches.map((x) => ({ name: named(x), picked: x.getAttribute('aria-pressed') === 'true', reads: dot(x) })),
        shapes: [...d.querySelectorAll('.shape-btn .shape > path:first-child')].map(shape), bot: bot && shape(bot) });
    }
  } finally {
    out.back = await lands(first);
    css.remove();
    if (themed === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', themed);
  }
  return out;
}, q, theme, picks, spoil);
/** What was read is all there: each pick landed and alone, 12 dots and 13 shapes at each, the first colour back at the end. */
export const allRead = (r, picks) => !!r && r.back && r.picks.map((p) => p.name).join() === picks.join() && r.picks.every((p) => p.landed && p.dots.length === 12 && p.shapes.length === 13 && p.dots.filter((x) => x.picked).map((x) => x.name).join() === p.name);
/** All that reads under 3:1 both by its fill and by its edge, by name; a pick's ring too. */
export const faint = (r) => r.picks.flatMap((p) => [...p.dots.map((x) => [`${x.name}'s dot, ${x.picked ? 'picked' : 'not picked'}`, x.reads]), ...p.shapes.map((x, i) => [`shape ${i + 1} in ${p.name}`, x]), ...(p.bot ? [[`the bot in ${p.name}`, p.bot]] : []), [`the ring round ${p.name}`, [p.ring, 0]]].filter(([, x]) => Math.max(...x) < 3).map(([what, x]) => `${what}: ${Math.max(...x).toFixed(2)}`));
/** Where an edge is, or is not, against `has`: which colours are to have one. */
export const edgesOff = (r, has) => r.picks.flatMap((p) => [...p.dots.map((x) => [x.name, x.reads]), ...p.shapes.map((x) => [p.name, x]), ...(p.bot ? [[p.name, p.bot]] : [])].filter(([name, [, edge]]) => (edge > 0) !== has.includes(name)).map(([name]) => name));
/** Two ways the edge could go missing where it is needed: on the dots not picked, and as a stroke nobody sees. */
export const SPOILS = { 'no edge on a dot that is not picked': ".swatch[aria-pressed='false'] > span { border: 0 !important; }", 'a see-through edge on the shapes': '.shape > path:first-child { stroke: transparent !important; }' };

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
      if (l && width === 390 && height === 844) {
        const all = await ev((q) => [...document.querySelectorAll(`${q} .swatch`)].map((b) => b.getAttribute('aria-label').split(' ')[0]), DIALOG);
        tones = { all, light: await looksSeen(ev, DIALOG, 'light', all), dark: await looksSeen(ev, DIALOG, null, PALE), spoilt: [] };
        for (const css of Object.values(SPOILS)) tones.spoilt.push(await looksSeen(ev, DIALOG, 'light', ['Yellow'], css));
      }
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
    // The grounds prove which theme was drawn: in light 240 (the looks' card) and 255 (the bot above), in dark 31 and 18.
    precondition('New Bot\'s twelve colours were picked in light and the five pale ones in dark, on each theme\'s own grounds, and Blue came back', tones?.all.length === 12 && allRead(tones.light, tones.all) && allRead(tones.dark, PALE)
      && [tones.light.ground, tones.light.page, tones.dark.ground, tones.dark.page].join() === '240,255,31,18', tones);
    check('New Bot in light: every dot, picked or not, all 13 shapes and the bot above in each of the twelve colours, and the picked dot\'s ring read 3:1 or more', !faint(tones.light).length, faint(tones.light));
    check('New Bot in light: the edge is on the five colours that read under 3:1 by themselves on the card, and on no other; in dark there is none',
      tones.light.picks[0].dots.filter((x) => x.reads[0] < 3).map((x) => x.name).join() === tones.all.filter((x) => PALE.includes(x)).join() && !edgesOff(tones.light, PALE).length && !edgesOff(tones.dark, []).length, { light: edgesOff(tones.light, PALE), dark: edgesOff(tones.dark, []) });
    check(`control: ${Object.keys(SPOILS).join(', and ')}, is each found`, tones.spoilt.length === 2 && tones.spoilt.every((r) => allRead(r, ['Yellow'])) && faint(tones.spoilt[0]).filter((x) => /dot, not picked/.test(x)).length === 4 && faint(tones.spoilt[1]).filter((x) => /^shape/.test(x)).length === 13, tones.spoilt.map(faint));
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
