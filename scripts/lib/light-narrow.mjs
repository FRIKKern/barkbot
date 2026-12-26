// The light theme, and windows under 720: the screens a person meets first, looked over in light at 1280, 700, 390 and
// 320 wide and in dark at 390 and 320 (docs/PARITY-NEXT.md: nobody had compared them). The live page, with made-up words:
//   talk      a conversation with words, code, a picture and a file, the message box empty (also from its top, unpictured)
//   box       long words in the message box and a picture waiting over them
//   lines     the red line, the quiet line and "Removed <name>" with its Undo, over one of your messages
//   find      Find open with a match      menu  the message box's + menu      bots  the list of bots
//   panel     the right panel             bot-page  a bot's own page          settings  Settings > General
//   find-empty  Find's bar before a word is written (measured, not pictured)
//   account   the menu on your picture (measured, not pictured: it is on the way to Settings)
// On each it fails on
//   past      a control of a Settings card nearer than 8 to the card's side, or out over it
//   cut       words cut off by the box they stand in, or outside the window, where no scrolling brings them back
//   sideways  the page, or anything on the screen that scrolls, moving sideways
//   over      two controls over each other
//   faint     words under 4.5:1 (3:1 from 24 px, or 18.66 px bold) on the ground really behind them: that is read from a
//             picture of the same screen with its words taken away, so any wash, fade or picture under them counts
// What stands on purpose is in ALLOWED, with its reason. A screen that does not come up, or where fewer words or controls
// are found than it must have, fails; and first a control: five faults put on the page are each found.
// light-narrow-rest.mjs looks over the screens this one leaves out, with the same `look` and `measurer`, and asks for marks too:
//   dim       an icon, a dot or an edge under 3:1 on the ground behind it, read from a picture with those marks taken away
// BARKBOT_SHOTS=<folder> saves 45 pictures, <screen>-<theme>-<width>.png, for a person to look at.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { decode } from './pixels.mjs';

export const ALLOWED = [
  { fault: 'cut', sel: ".bot-pill [role='heading'], .preview-name", why: 'a name too long for its room ends in three dots, in both themes (convo.css .bot-pill, base.css .preview-name)' },
  { fault: 'cut', sel: '.file-base', why: 'a file\'s name too long for its card ends in three dots, and its kind stands whole after them ("garden n….txt"), in both themes (cards.css .file-base, .file-ext)' },
  { fault: 'sideways', sel: 'pre, .table-box', why: 'wide code and a wide table scroll in their own box, so the conversation does not (transcript.css)' },
  { fault: 'faint', sel: ":disabled, [aria-disabled='true']", why: 'a control that is off may be faint (WCAG 1.4.3; overlays.css .pill.primary:disabled, convo.css .find-step:disabled)' },
  { fault: 'over', sel: '.rail-edge', why: 'the pill that tells of news further down lies over the list it is about (rail.css)' },
  { fault: 'over', pair: ['.attach-pic-open', '.attach-pic-remove'], why: 'the cross stands in the corner of the waiting picture it takes out, as in the real app (composer.css .attach-pic-remove, oracle 1.0.3); no other pair' },
];

const COMBOS = [['light', 1280], ['light', 700], ['light', 390], ['light', 320], ['dark', 390], ['dark', 320]];
export const HEIGHT = { 1280: 800, 760: 800, 700: 800, 620: 800, 390: 844, 320: 640 }; // 760 and 620: light-narrow-rest.mjs alone
/** Which of them are pictured: 45 in all. In the widest windows the list of bots is in every picture; in dark the narrowest shows three. */
export const pictured = (screen, theme, width) => !['talk-top', 'find-empty', 'account', 'bots-wide'].includes(screen) && (
  theme === 'light' || (width === 390 ? screen !== 'box' : ['talk', 'lines', 'settings'].includes(screen)));

const lum = (c) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** A made-up picture: a hill under a pale sky, as a PNG. */
export function drawing(width = 480, height = 320) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const part = (type, data) => { const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0, p = 0; y < height; y++) {
    p++; // each row's filter: none
    for (let x = 0; x < width; x++) {
      const hill = y > height * (0.62 - 0.22 * Math.sin((x / width) * Math.PI));
      for (const v of hill ? [70, 130, 90] : [236, 240 - Math.round((y / height) * 20), 246]) raw[p++] = v;
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
export const PICTURE = drawing(), NOTES = Buffer.from('Seeds: beans, marigold, chard.\nWater in the evening.\n');
export const idOf = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const HARBOR = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f', JUNIPER = 'd2e3f4a5-b6c7-4d8e-9f0a-1b2c3d4e5f6a';
export const SH = '00000000-0000-4000-8000-0000000000c1', SJ = '00000000-0000-4000-8000-0000000000d1';

const CODE = "```js\n// how much water each bed takes\nconst beds = [{ name: 'beans', litres: 12 }, { name: 'chard', litres: 8 }];\nexport const total = beds.reduce((sum, bed) => sum + bed.litres, 0);\n```";
export function rows(session) {
  const file = (bytes, media_type, name) => ({ id: idOf(bytes), media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${idOf(bytes)}`, name });
  const early = Array.from({ length: 12 }, (_, i) => (i % 2
    ? { role: 'assistant', source_markdown: `Step ${(i + 1) / 2}: rake the bed level, then mark a row with a string so the seeds stand straight.` }
    : { role: 'user', source_markdown: `What do I do first in week ${i / 2 + 1}, when the evenings are still cold and the ground is wet?` }));
  return [...early,
    { role: 'user', source_markdown: 'Here is the hill behind the garden.', attachments: [file(PICTURE, 'image/png', 'the hill.png')] },
    { role: 'assistant', source_markdown: `It faces south, so put the **beans** at the top. Water by \`total\`:\n\n${CODE}\n\n- hang a lantern by the gate\n- read [the planting guide](https://example.com/guide)\n\n> Never water at noon.\n\n| Bed | Litres |\n| --- | --- |\n| Beans | 12 |\n| Chard | 8 |` },
    { role: 'user', source_markdown: 'And my notes. Do they fit with that plan, or should I move the marigolds nearer to the wall?', attachments: [file(NOTES, 'text/plain', 'garden notes.txt')] },
    { role: 'assistant', source_markdown: 'They fit. Keep the marigolds by the wall: it holds the warmth of the day.' },
  ].map((r, i) => ({ seq: i + 1, ...r }));
}

/** In the page: every word in sight within `roots` with its ink and place, every control, and the faults that show in the layout alone. */
export function look(roots, allowed, marks) {
  const out = { width: innerWidth, theme: document.documentElement.getAttribute('data-theme') ?? 'dark', words: [], marks: [], controls: 0, cut: [], sideways: [], over: [], past: [] };
  const force = document.createElement('style'); // so that what the pointer goes through is met too
  force.textContent = '*, *::before, *::after { pointer-events: auto !important; }';
  document.head.append(force);
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), known = new Map();
  const colour = (c) => { if (!known.has(c)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'rgb(0 0 0 / 0)'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; known.set(c, [d[0], d[1], d[2], d[3] / 255]); } return known.get(c); };
  const may = (fault, e) => allowed.some((a) => a.fault === fault && a.sel && e.closest(a.sel));
  const pair = (a, b) => allowed.some((x) => x.fault === 'over' && x.pair && ((a.matches(x.pair[0]) && b.matches(x.pair[1])) || (b.matches(x.pair[0]) && a.matches(x.pair[1]))) && a.parentElement === b.parentElement);
  const name = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`;
  const label = (e) => `${name(e)} "${(e.getAttribute('aria-label') || e.textContent || e.value || '').trim().slice(0, 40)}"`;
  const forReaders = (e) => { for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.clipPath.startsWith('inset(50%') || (s.overflow !== 'visible' && p.offsetWidth <= 1 && p.offsetHeight <= 1)) return true; } return false; };
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !e.closest('[inert]') && !forReaders(e);
  // The boxes that cut an element, the nearest first, each with whether it scrolls that way.
  const cutters = (e, self) => {
    const list = [];
    let place = getComputedStyle(e).position;
    for (let p = self ? e : e.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (!(p !== e && place === 'absolute' && s.position === 'static')) {
        if (p !== e && place === 'fixed') break;
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const r = p.getBoundingClientRect();
          list.push({ p, left: r.left, right: r.right, top: r.top, bottom: r.bottom, x: s.overflowX, y: s.overflowY });
        }
        place = s.position;
      }
    }
    return list;
  };
  // What of a box is in sight, or null; `cut`: what cuts it for good.
  const inSight = (r, boxes) => {
    const q = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    let cut = null;
    const scrolls = (v) => v === 'auto' || v === 'scroll';
    for (const b of [...boxes, { p: null, left: 0, right: innerWidth, top: 0, bottom: innerHeight, x: 'hidden', y: 'hidden' }]) {
      if (b.x !== 'visible') {
        if (!scrolls(b.x) && (q.left < b.left - 1 || q.right > b.right + 1)) cut ??= `${b.p ? name(b.p) : 'the window'}, ${Math.round(Math.max(b.left - q.left, q.right - b.right))} px sideways`;
        q.left = Math.max(q.left, b.left); q.right = Math.min(q.right, b.right);
      }
      if (b.y !== 'visible') {
        if (!scrolls(b.y) && (q.top < b.top - 3 || q.bottom > b.bottom + 3)) cut ??= `${b.p ? name(b.p) : 'the window'}, ${Math.round(Math.max(b.top - q.top, q.bottom - b.bottom))} px up or down`;
        q.top = Math.max(q.top, b.top); q.bottom = Math.min(q.bottom, b.bottom);
      }
      if (q.right - q.left < 1 || q.bottom - q.top < 1) return { q: null, cut };
    }
    return { q, cut };
  };
  // Whether something else is drawn over a point of `e`: then its words are not read there.
  const covered = (e, x, y) => {
    for (const h of document.elementsFromPoint(x, y)) {
      if (h === e || e.contains(h) || h.contains(e)) return false;
      const s = getComputedStyle(h);
      if (/^(img|video|canvas)$/i.test(h.tagName) || s.backgroundImage !== 'none' || colour(s.backgroundColor)[3] > 0.5) return true;
    }
    return true; // outside the window
  };
  const solid = (e) => { let o = 1; for (let p = e; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity); return o; };
  const words = (text, e, rects, ink, style, boxes) => {
    for (const r of rects) {
      if (r.width < 1 || r.height < 1) continue;
      const { q, cut } = inSight(r, boxes);
      if (cut && !may('cut', e)) out.cut.push(`"${text.slice(0, 50)}" in ${name(e)}, by ${cut}`);
      if (!q) continue;
      const y = (q.top + q.bottom) / 2;
      if ([q.left + 1, (q.left + q.right) / 2, q.right - 1].some((x) => covered(e, x, y))) continue;
      const size = parseFloat(style.fontSize), [cr, cg, cb, a] = colour(ink);
      out.words.push({ text: text.slice(0, 50), in: name(e), off: may('faint', e), ink: [cr, cg, cb], a: a * solid(e), large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700), box: [q.left, q.top, q.right, q.bottom] });
    }
  };
  try {
    const places = roots.flatMap((s) => [...document.querySelectorAll(s)]).filter(seen);
    out.roots = places.length;
    const current = [...(globalThis.CSS?.highlights?.get('find-current') ?? [])], found = current.flatMap((r) => [...r.getClientRects()]);
    const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    for (const root of places) {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const e = n.parentElement, text = n.data.trim();
        if (!/[\p{L}\p{N}]/u.test(text) || e.closest('svg, style, script') || !seen(e)) continue;
        const range = document.createRange(), style = getComputedStyle(e);
        range.selectNodeContents(n);
        // A line that holds Find's own match is read apart: the match has an ink and a ground of its own.
        words(text, e, [...range.getClientRects()].filter((r) => !found.some((f) => meets(r, f))), style.webkitTextFillColor || style.color, style, cutters(e, true));
      }
      for (const e of [root, ...root.querySelectorAll('*')]) {
        const s = getComputedStyle(e);
        if (/auto|scroll/.test(s.overflowX) && e.scrollWidth - e.clientWidth > 1 && !may('sideways', e) && seen(e)) out.sideways.push(`${name(e)} by ${e.scrollWidth - e.clientWidth}`);
        // Words that stand in no text of the page: a field's own, and the message box's when it is empty.
        const typed = e.matches('input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea') ? (e.value ? [e.value, null] : [e.placeholder, '::placeholder']) : e.matches('.prompt:empty') ? [e.dataset.placeholder, '::before'] : null;
        if (typed?.[0] && seen(e)) { const w = getComputedStyle(e, typed[1]); words(typed[0], e, [e.getBoundingClientRect()], w.color, w, cutters(e, false)); }
      }
    }
    // Marks: what is drawn and not written. `ink` says where a mark's colour is read; an icon's shapes may have several, and the clearest counts.
    // `outside`: an edge round a picture is read against what lies outside it alone, as the picture may have any colour.
    for (const m of marks) for (const e of new Set(places.flatMap((p) => [...p.querySelectorAll(m.sel)]))) {
      if (!seen(e) || (m.not && e.closest(m.not))) continue;
      const s = getComputedStyle(e), r = e.getBoundingClientRect(), quarter = r.height / 4;
      const inks = m.ink === 'shapes' ? [...e.querySelectorAll('path, circle, ellipse, rect, line, polyline, polygon')].flatMap((x) => { const c = getComputedStyle(x); return [c.stroke, c.fill].filter((v) => !/^(none|url)/.test(v)); }) : [s[m.ink]];
      const { q } = inSight(m.outside ? { left: r.left - 4, right: r.left - 1, top: r.top + quarter, bottom: r.bottom - quarter } : m.ink === 'borderLeftColor' ? { left: r.left - 2, right: r.left + 3, top: r.top + quarter, bottom: r.bottom - quarter } : r, cutters(e, false));
      if (!q || !inks.length || covered(e, Math.max(q.left, r.left) + Math.min(r.width, q.right - q.left) / 2, (q.top + q.bottom) / 2)) continue;
      out.marks.push({ of: `${name(e)} in ${label(e.closest('button, a, [role]') ?? e.parentElement)}`, off: may('faint', e), a: solid(e), inks: [...new Set(inks)].map(colour), box: [q.left, q.top, q.right, q.bottom] });
    }
    for (const r of current) {
      const e = r.startContainer.parentElement;
      if (places.some((p) => p.contains(e))) words(r.toString(), e, [...r.getClientRects()], getComputedStyle(e, '::highlight(find-current)').color, getComputedStyle(e), cutters(e, true));
    }
    const all = document.scrollingElement;
    if (all.scrollWidth - innerWidth > 1) out.sideways.push(`the page by ${all.scrollWidth - innerWidth}`);

    const CONTROL = "button, a[href], input:not([type=file]), textarea, [contenteditable='true'], [role='button'], [role='menuitem'], [role='tab'], [role='option'], [role='switch'], [role='combobox']";
    const list = [...new Set(places.flatMap((p) => [...p.querySelectorAll(CONTROL)]))].filter(seen).flatMap((e) => {
      const boxes = cutters(e, false), bits = [];
      for (const r of e.matches('a') ? e.getClientRects() : [e.getBoundingClientRect()]) {
        const { q, cut } = inSight(r, boxes);
        if (cut && r.width > 1 && r.height > 1 && !may('cut', e)) out.cut.push(`the control ${label(e)}, by ${cut}`);
        if (q) bits.push(q);
      }
      const card = e.closest('.set-card')?.getBoundingClientRect(), own = e.getBoundingClientRect();
      if (card && bits.length && (own.right > card.right - 8 || own.left < card.left + 8)) out.past.push(`${label(e)}, ${Math.round(Math.min(card.right - own.right, own.left - card.left))} from the card's side`);
      return bits.length ? [{ e, bits, talk: !!e.closest('.transcript') }] : [];
    });
    out.controls = list.length;
    // The conversation scrolls under the message box, its lines and Jump to latest: those are not over it by mistake.
    for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) {
      if (a.talk !== b.talk || a.e.contains(b.e) || b.e.contains(a.e) || may('over', a.e) || may('over', b.e) || pair(a.e, b.e)) continue;
      if (a.bits.some((p) => b.bits.some((q) => meets(p, q)))) out.over.push(`${label(a.e)} and ${label(b.e)}`);
    }
  } finally { force.remove(); }
  return out;
}

const BARE = `*, *::before, *::after, *::placeholder { -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important; caret-color: transparent !important; }
::highlight(find) { -webkit-text-fill-color: transparent; } ::highlight(find-current) { -webkit-text-fill-color: transparent; color: transparent; }`;

/** Looks at what is on the screen, with a picture saved in `shots` as `name` when one is asked for. `marks`: which marks must be seen too,
 *  [{ sel, not, ink, outside, hide }]; `hide` is the rule that takes them away for the picture their ground is read from. */
export const measurer = ({ ev, page, shots, allowed = ALLOWED, marks = [] }) => {
  const photo = async () => (await page.send('Page.captureScreenshot', { format: 'png' })).data;
  const frame = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
  const without = async (rule) => {
    await ev((css) => { const s = document.createElement('style'); s.id = 'light-narrow-bare'; s.textContent = css; document.head.append(s); }, rule);
    try { await frame(); return decode(await photo()); } finally { await ev(() => document.getElementById('light-narrow-bare')?.remove()); }
  };
  return async (roots, width, name) => {
    const got = await ev(look, roots, allowed, marks.map(({ sel, not, ink, outside }) => ({ sel, not, ink, outside })));
    if (name && shots) writeFileSync(join(shots, `${name}.png`), Buffer.from(await photo(), 'base64'));
    const img = await without(BARE);
    const by = img.width / width;
    let read = 0, marked = 0;
    const faint = [], dim = [], asked = []; // asked: which marks were measured, by name
    for (const w of got.words) {
      if (w.off) continue;
      const [l, t, r, b] = w.box, floor = w.large ? 3 : 4.5, seen = [];
      for (const part of [0.3, 0.5, 0.7]) for (let x = l + 1; x < r - 0.5; x += Math.max(2, (r - l) / 60)) {
        const px = Math.min(img.width - 1, Math.round(x * by)), py = Math.min(img.height - 1, Math.round((t + (b - t) * part) * by)), ground = img.at(px, py);
        seen.push({ is: ratio(ground.map((v, i) => w.ink[i] * w.a + v * (1 - w.a)), ground), ground });
      }
      if (!seen.length) continue;
      read++;
      seen.sort((x, y) => x.is - y.is);
      // A tenth of the ground: a single stray point (an underline, a round corner) is no ground of the words.
      const worst = seen[Math.floor(seen.length / 10)];
      if (worst.is < floor) faint.push(`"${w.text}" in ${w.in}: ${worst.is.toFixed(2)}:1 of ${floor}, on ${worst.ground.join(' ')}`);
    }
    if (got.marks.length) {
      const clear = await without(`${BARE} ${marks.map((m) => m.hide).join(' ')}`);
      for (const m of got.marks) {
        if (m.off) continue;
        const [l, t, r, b] = m.box, seen = [], parts = [0.1, 0.3, 0.5, 0.7, 0.9];
        for (const fx of parts) for (const fy of parts) {
          const ground = clear.at(Math.min(clear.width - 1, Math.max(0, Math.round((l + (r - l) * fx) * by))), Math.min(clear.height - 1, Math.max(0, Math.round((t + (b - t) * fy) * by))));
          seen.push({ is: Math.max(...m.inks.map(([cr, cg, cb, a]) => ratio(ground.map((v, i) => [cr, cg, cb][i] * a * m.a + v * (1 - a * m.a)), ground))), ground });
        }
        marked++;
        asked.push(m.of);
        seen.sort((x, y) => x.is - y.is);
        const worst = seen[Math.floor(seen.length / 10)];
        if (worst.is < 3) dim.push(`${m.of}: ${worst.is.toFixed(2)}:1 of 3, on ${worst.ground.join(' ')}`);
      }
    }
    const few = (list) => [...new Set(list)].slice(0, 12);
    return { theme: got.theme, width: got.width, roots: got.roots, words: read, controls: got.controls, ...(marks.length ? { marks: marked, asked: [...new Set(asked)], dim: few(dim) } : {}), cut: few(got.cut), sideways: few(got.sideways), over: few(got.over), past: few(got.past), faint: few(faint) };
  };
};

export async function lightNarrow({ check, ev, open, base, until, wait, click, key, stub, page, session, host }) {
  const shots = process.env.BARKBOT_SHOTS;
  const scale = (width) => (width < 600 ? 2 : 1);
  const shown = (sel) => ev((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1), sel);
  const comes = async (what) => { await until(what, 8000, 'it').catch(() => {}); await wait(350); };
  const press = async (sel, text = '') => {
    const at = await ev((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility({ visibilityProperty: true }) && x.textContent.trim().startsWith(t)); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, text);
    if (at) await click(...at);
    return !!at;
  };
  const away = async (width) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: width - 2, y: HEIGHT[width] - 2 }); }; // so that nothing is lit under the pointer
  const scrollTo = (where) => ev((w) => { const el = document.querySelector('.transcript'); el.scrollTop = w === 'end' ? el.scrollHeight : w; el.dispatchEvent(new Event('scroll')); }, where);

  const measure = measurer({ ev, page, shots });

  const kept = { rows: stub.rows, fleet: stub.fleet, hosts: stub.hosts, sessions: stub.sessions, prefs: new Map(stub.prefs) };
  const theme = (t) => ev((v) => localStorage.setItem('barkbot.theme', v), t);
  const size = async (width) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT[width], deviceScaleFactor: scale(width), mobile: false }); await until(() => ev((w) => innerWidth === w, width), 5000, 'the size').catch(() => {}); };
  const words = '.transcript .bubble';
  const live = async () => {
    await open(`${base}/`);
    await until(async () => (await ev((s) => document.querySelectorAll(s).length, words)) >= 16, 30000, 'the conversation').catch(() => {});
    await until(() => ev(() => { const i = document.querySelector('.tile-open img'); return !!i?.complete && i.naturalWidth > 0; }), 8000, 'the picture').catch(() => {});
    await scrollTo('end'); await wait(300);
  };
  /** One screen: `there` says that it is up, `need` how many words and controls it must have at least. */
  const screen = async (name, [t, width], roots, there, need) => {
    await away(width); await wait(120);
    const up = await there().catch((e) => String(e)), got = await measure(roots, width, pictured(name, t, width) ? `${name}-${t}-${width}` : null);
    const whole = up === true && got.theme === t && got.width === width && got.words >= need[0] && got.controls >= need[1];
    check(`${t}, ${width} wide, ${name}: it is up, and no words are cut off or faint, nothing moves sideways and no two controls lie over each other`,
      whole && !got.cut.length && !got.sideways.length && !got.over.length && !got.past.length && !got.faint.length, { up, need, ...got });
  };

  try {
    stub.fleet = null;
    stub.hosts = host(true);
    stub.rows = rows(session);
    stub.pictures.set(`${session}/${idOf(PICTURE)}`, { data: PICTURE.toString('base64'), media_type: 'image/png' });
    stub.pictures.set(`${session}/${idOf(NOTES)}`, { data: NOTES.toString('base64'), media_type: 'text/plain' });
    // Two more bots in the list, each with a conversation of its own.
    const own = (id) => ({ id, execution_target: 'registered_host', execution_host_id: stub.hosts[0].id, inserted_at: '2026-11-15T09:00:00Z', status: 'active' });
    stub.sessions = [...stub.sessions, own(SH), own(SJ)];
    stub.prefs.set('barkbot.bots', { ids: [...(kept.prefs.get('barkbot.bots')?.ids ?? []), HARBOR, JUNIPER] });
    for (const [id, name, session_id] of [[HARBOR, 'Harbor', SH], [JUNIPER, 'Juniper', SJ]]) stub.prefs.set(`barkbot.bot.${id}`, { name, host_id: stub.hosts[0].id, session_id, created_at: '2026-11-15T09:00:00Z' });
    for (const [id, text] of [[SH, 'The boats are in.'], [SJ, 'The hedge is cut.']]) stub.rowsBy.set(id, [{ seq: 1, role: 'user', source_markdown: 'How is it going?' }, { seq: 2, role: 'assistant', source_markdown: text }]);
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    let first = true;
    for (const at of COMBOS) {
      const [t, width] = at, phone = width < 600;
      await size(width);
      await theme(t);
      await live();

      if (first) {
        // The control: what is looked for is found, each on a line of its own that has it.
        first = false;
        await ev(() => {
          const d = document.createElement('div'); d.id = 'light-narrow-probe';
          d.style.cssText = 'position:fixed;left:20px;top:100px;width:300px;height:220px;z-index:99;background:rgb(255,255,255);color:rgb(17,17,17);font-size:14px';
          d.innerHTML = '<p style="color:rgb(150,150,150)">pale words</p><p style="width:60px;overflow:hidden;white-space:nowrap">words cut short here</p><p>good words</p><div style="overflow-x:auto;width:200px"><div style="width:400px">wide words</div></div><button style="position:absolute;left:10px;top:180px;width:60px;height:24px">one</button><button style="position:absolute;left:50px;top:180px;width:60px;height:24px">two</button><p style="position:fixed;left:-30px;top:340px;width:100px;margin:0;color:rgb(17,17,17)">outside words</p>';
          document.body.append(d);
        });
        const p = await measure(['#light-narrow-probe'], width, null);
        await ev(() => document.getElementById('light-narrow-probe')?.remove());
        check('control: pale words, words cut short, words outside the window, a box that moves sideways and two buttons over each other are each found, and good words are not',
          p.words >= 4 && p.controls === 2 && p.faint.length === 1 && p.faint[0].includes('pale words') && p.cut.length === 2 && p.cut.some((x) => x.includes('cut short')) && p.cut.some((x) => x.includes('outside words')) && p.sideways.length === 1 && p.over.length === 1, p);
      }

      await screen('talk', at, ['.app'], async () => (await shown(words)) && (await ev(() => ['.bubble-text pre', '.tile-open img', '.file-box'].every((s) => !!document.querySelector(`.transcript ${s}`)))), [6, 5]);
      await ev(() => { const el = document.querySelector('.transcript'), tile = el.querySelector('.tile'); el.scrollTop += tile.getBoundingClientRect().top - 80; el.dispatchEvent(new Event('scroll')); });
      await wait(300);
      await screen('talk-top', at, ['main.convo'], () => shown('.transcript .tile-open'), [4, 4]);
      await scrollTo('end'); await wait(200);

      const cmd = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
      await ev(() => document.querySelector('.transcript').focus());
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: cmd });
      await comes(() => ev(() => !!document.activeElement?.classList.contains('find-field')));
      await screen('find-empty', at, ['.find-bar'], () => ev(() => document.querySelector('.find-field')?.value === ''), [1, 2]);
      await page.send('Input.insertText', { text: 'lantern' });
      await comes(() => ev(() => document.querySelector('.find-count')?.textContent === '1 of 1'));
      await screen('find', at, ['main.convo'], () => ev(() => document.querySelector('.find-count')?.textContent === '1 of 1'), [5, 7]);
      await key('Escape'); await wait(200);

      await press('button[aria-label="Composer actions"]'); await comes(() => shown('.composer-menu'));
      await screen('menu', at, ['.composer-menu'], () => shown('.composer-menu'), [2, 2]);
      await key('Escape'); await wait(200);

      if (!(await shown('aside.details .close'))) await press('button[aria-label="View conversation details"]');
      await comes(() => shown('aside.details button[aria-label="Bot settings"]'));
      await screen('panel', at, ['aside.details'], () => shown('aside.details button[aria-label="Bot settings"]'), [5, 5]);
      await press('aside.details button[aria-label="Bot settings"]'); await comes(() => shown('.bot-page'));
      await screen('bot-page', at, ['.bot-page'], () => shown('.bot-page'), [4, 4]);
      await press('.bot-page-close'); await wait(300);
      if (width < 792) { await press('aside.details button[aria-label="Close"]'); await wait(300); }

      if (phone) { await press('.rail-toggle'); await comes(() => shown('.app[data-rail-open] aside.rail .rail-me')); }
      // The names of the bots are their tiles' labels: the list itself may have no words, but it has its buttons.
      await screen(phone ? 'bots' : 'bots-wide', at, ['aside.rail'], () => ev(() => document.querySelectorAll('.rail-list .rail-tile').length >= 2), [0, 5]);
      await press('button[aria-label^="Open account menu"]'); await comes(() => shown('.account-menu'));
      await screen('account', at, ['.account-menu'], () => shown('.account-menu'), [4, 4]);
      await press('.account-menu [role=menuitem]', 'Settings');
      const SETTINGS = '[role=dialog][aria-label="BarkBot settings"]';
      await comes(() => shown(SETTINGS));
      await screen('settings', at, [SETTINGS], () => shown(SETTINGS), [6, 6]);

      await live();
      await ev(() => document.querySelector('.convo .prompt').focus());
      await page.send('Input.insertText', { text: 'Could you read this through and tell me which beds want the most sun, which can stand in the shade of the wall, and what I should sow first when the evenings turn mild?' });
      const drop = (names) => ev((all, png) => {
        const dt = new DataTransfer(), bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
        for (const n of all) dt.items.add(n.endsWith('.png') ? new File([bytes], n, { type: 'image/png' }) : new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], n, { type: 'image/heic' }));
        document.querySelector('.convo .composer').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      }, names, PICTURE.toString('base64'));
      const waiting = '.convo .attach-pic:not([data-read=reading]) .attach-pic-open img';
      await drop(['the lake.png']); await comes(() => shown(waiting));
      await scrollTo('end'); await wait(200);
      await screen('box', at, ['main.convo'], async () => (await shown(waiting)) && (await ev(() => document.querySelector('.convo .prompt').textContent.length > 100)), [5, 5]);
      // An empty box again, so that nothing is asked on the way out.
      await ev(() => { document.querySelector('.convo .attach-pic-remove')?.click(); const p = document.querySelector('.convo .prompt'); p.focus(); getSelection().selectAllChildren(p); });
      await key('Backspace'); await wait(500);

      await live();
      await drop(['the first picture from the walk.heic', 'the second picture from the walk.heic', 'the lake.png']);
      await comes(() => shown(waiting));
      // One of your messages behind the lines; then the picture is taken out, and its Undo stands for five seconds.
      await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight - el.clientHeight - 420; el.dispatchEvent(new Event('scroll')); });
      await wait(250);
      await ev(() => document.querySelector('.convo .attach-pic-remove')?.click());
      await until(() => shown('.convo .composer-undo button'), 3000, 'Undo').catch(() => {});
      await ev(() => {
        document.querySelector('.convo > .composer-wrap .composer-quiet').textContent = 'BarkBot is still answering. Send this after.';
        const el = document.querySelector('.transcript'), lines = document.querySelector('.convo > .composer-wrap > .composer-lines').getBoundingClientRect(), middle = (lines.top + lines.bottom) / 2;
        const far = (b) => { const r = b.getBoundingClientRect(); return (r.top + r.bottom) / 2 - middle; };
        const mine = [...el.querySelectorAll('.bubble-user')].sort((a, b) => Math.abs(far(a)) - Math.abs(far(b)))[0];
        el.scrollTop += far(mine); el.dispatchEvent(new Event('scroll'));
      });
      await screen('lines', at, ['main.convo'], () => ev(() => {
        const box = (s) => document.querySelector(`.convo > .composer-wrap ${s}`)?.getBoundingClientRect(), all = ['.picture-refused', '.composer-quiet', '.composer-undo button'].map(box), lines = box('.composer-lines');
        return all.every((r) => r && r.width > 1 && r.height > 1) && [...document.querySelectorAll('.bubble-user')].some((b) => { const r = b.getBoundingClientRect(); return r.top < lines.bottom && r.bottom > lines.top; });
      }), [5, 4]);
      await ev(() => { const q = document.querySelector('.convo > .composer-wrap .composer-quiet'); if (q) q.textContent = ''; });
    }
  } finally {
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = []; stub.fleet = kept.fleet; stub.hosts = kept.hosts; stub.sessions = kept.sessions;
    stub.prefs.clear(); for (const [k, v] of kept.prefs) stub.prefs.set(k, v);
    for (const id of [SH, SJ]) stub.rowsBy.delete(id);
    await open(`${base}/`).catch(() => {}); // the theme goes from the page too
  }
}
