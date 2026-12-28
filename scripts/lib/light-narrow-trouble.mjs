// The moments when something goes wrong or a person waits, which light-narrow.mjs, light-narrow-rest.mjs and light-narrow-more.mjs do not look
// at, looked over with light-narrow's own `look` and `measurer`: each in light at 1280, 390 and 320 wide, and in dark at 390. The live page
// against the stand-in Barkpark, with made-up words:
//   load-failed   the bots could not be loaded, after one Check again that failed too
//   reconnecting  the conversation's stream and the bots' own are both gone: the line that says each is being opened again
//   no-answer     a message Barkpark gave no answer to: the red line over the box, the words back in it
//   send-again    a run that failed, its line and Send again
//   new-bot       a new bot's empty conversation, its first words in the box, not sent
//   rtl           Arabic and Hebrew lists with English and Arabic sublists, also in dark at 1280 and with large text
//   tool, typing  the bot at work: the tool it uses; and one part of its answer landed, with "Typing…" under it
//   wide          a wide table and a long code line, Copy lit under the pointer          lists  nested lists and a long link
//   drop          five files dragged over a long conversation
//   switcher      Go to bot, over three bots          shortcuts  Keyboard shortcuts
// On each it fails on what light-narrow-more fails on (cut, sideways, over, past, faint, dim), and on
//   under     words that lie over other words with no ground of their own, or against the edge of the box they stand in
//   room      wrong list styles or indent, a misplaced task box, missing ink in rtl or a one- or two-digit number outside its message
//             or against its words. The extent of 100 is reported only.
//   keys      a shortcut's keys on two lines or over its words, or in light with an edge in light ink
// A place that does not come up, or where fewer words, controls or marks are found than it must have, fails. First a control: a broken page
// where each of these is found. Motion is off (as the system's own setting), so the working line's moving light is not read here:
// scripts/contrast.test.mjs reckons that one. BARKBOT_SHOTS=<folder> saves 52 pictures, <place>-<theme>-<width>.png.
import { ALLOWED, HARBOR, HEIGHT, JUNIPER, measurer } from './light-narrow.mjs';
import { decode } from './pixels.mjs';
import { askHere } from './send-again.mjs';

const MARKS = [
  { sel: 'svg', not: '.mark, .face, .face-picture, .shape, [data-shape]', ink: 'shapes', hide: 'svg { visibility: hidden !important; }' },
  { sel: ".switcher-row[aria-selected='true']", ink: 'outlineColor', hide: '.switcher-row { outline-color: transparent !important; }' },
];
const COMBOS = [['light', 1280], ['light', 390], ['light', 320], ['dark', 390]];

const TALK = [
  { role: 'user', source_markdown: 'The ground is dry at last. What do I start with?' },
  { role: 'assistant', source_markdown: 'Rake the long bed level, then mark a row with a string so the seeds stand straight.' },
];
const LONG = Array.from({ length: 14 }, (_, i) => (i % 2
  ? { role: 'assistant', source_markdown: 'Rake the bed level, then mark a row with a string so the seeds stand straight. Water it in the evening, when the wall still holds the warmth of the day, and look at it again in the morning.' }
  : { role: 'user', source_markdown: 'What do I do first in the week when the evenings are still cold and the ground is wet, and the beans have to go somewhere before the marigolds take all the room there is?' }));
const ARABIC = [
  { role: 'user', source_markdown: 'ماذا أحضر إلى الحديقة اليوم؟' },
  { role: 'assistant', source_markdown: [
    'أحضر هذه الأشياء:', '', '9. قفازات سميكة', '10. حبل طويل', '    1. من المخزن', '    2. from the shed', '11. Tools', '    1. مجرفة',
    '', 'ثم:', '', '- [ ] اسق الزرع', '- [x] افتح الباب', '- [ ] סגור את השער', '', '99. זרעים', '100. מים',
  ].join('\n') },
];
const REPLY = '.transcript .bubble-assistant';
const RTL = {
  'ol[start="9"] > li:dir(rtl)': 2, 'ol > li:dir(rtl) > ol > li:dir(rtl)': 1, 'ol > li:dir(rtl) > ol > li:dir(ltr)': 1,
  'ol > li:dir(ltr) > ol > li:dir(rtl)': 1, 'li.task:dir(rtl) > .task-box': 3, 'ol[start="99"] > li:dir(rtl)': 2,
};
const CELL = 'marigolds_by_the_wall_and_beans_in_the_long_bed';
const WIDE = ['Here is the whole plan:', '',
  `| Bed | What goes there | And after it |`, '| --- | --- | --- |', `| Long | ${CELL} | ${CELL}_again |`, `| Round | chard | ${CELL}_and_more_chard |`, '',
  '```js', `const plan = [${Array.from({ length: 14 }, (_, i) => `'bed number ${i + 1}'`).join(', ')}];`, '```'].join('\n');
const LINK = 'https://example.com/garden/plans/the-long-bed-by-the-wall/what-goes-where-after-the-last-frost-and-before-the-summer';
const LISTS = [`It is all written down here: ${LINK}`, '', 'In short:', '', '1. Rake the long bed', '   - by the wall first', '     - where it is warm in the evening', '     - and dry in the morning', '   - then by the gate', '2. Sow the beans', '   - [x] the seeds are bought', '   - [ ] the string is up', '3. Water them'].join('\n');
const FIRST = 'Help me plan today. Ask what I have on, then give me a short list in order.';

/** In the page: whether the label's words can be read where they lie. `label` over words of `under`, inside `zone`. */
function overWords(label, zone, under) {
  const l = document.querySelector(label), z = document.querySelector(zone)?.getBoundingClientRect();
  if (!l || !z) return 'no label';
  const r = l.getBoundingClientRect(), near = Math.min(r.left - z.left, z.right - r.right);
  if (near < 8) return `the words stand ${Math.round(near)} from the edge`;
  let n = 0;
  for (const e of document.querySelectorAll(under)) {
    const range = document.createRange(); range.selectNodeContents(e);
    for (const q of range.getClientRects()) if (Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1) n++;
  }
  if (!n) return 'no words lie under it, so nothing is asked';
  const alpha = /^rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)$/.exec(getComputedStyle(l).backgroundColor);
  return (!!alpha && Number(alpha[1] ?? 1) === 1) || `the words lie over ${n} lines of the conversation with no ground of their own`;
}
/** Check list styles and layout. For the rtl reply also return each first line for a reading of the ink in Chrome. */
function listRoom(box, needs, size) {
  const rows = [];
  for (const [s, n] of Object.entries(needs)) { const got = document.querySelectorAll(`${box} ${s}`).length; if (got < n) return `${got || 'no'} ${s}, not ${n}`; }
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const clear = (color) => Number((/^rgba\(.*,\s*([\d.]+)\)$/.exec(color) ?? /\/\s*([\d.]+)\)$/.exec(color))?.[1] ?? 1) < 0.1;
  for (const li of document.querySelectorAll(`${box} li`)) {
    const name = `"${li.textContent.slice(0, 30)}"`, rtl = getComputedStyle(li).direction === 'rtl';
    const b = li.closest(box).getBoundingClientRect(), r = li.getBoundingClientRect(), list = li.parentElement.getBoundingClientRect();
    // Its middle by height: the letters' own box may be taller than their line.
    const inside = (q) => q.left > b.left - 1 && q.right < b.right + 1 && (q.top + q.bottom) / 2 > b.top && (q.top + q.bottom) / 2 < b.bottom;
    const room = rtl ? b.right - r.right : r.left - b.left, step = rtl ? list.right - r.right : r.left - list.left;
    if (room < 30) return `${name} has ${Math.round(room)} for its number inside the message`;
    if (Math.abs(step - 22) > 1) return `${name} stands ${Math.round(step)} in from its list, not 22`;
    const words = [...li.childNodes].find((n) => n.nodeType === 3 && n.data.trim()) ?? [...li.children].find((n) => !n.matches('ul, ol, .task-box'));
    const range = document.createRange(); if (words) range.selectNodeContents(words);
    const lines = words ? [...range.getClientRects()].filter((q) => q.width > 1 && q.height > 1) : [];
    if (!lines.length || !seen(li) || !lines.every(inside)) return `${name} has no words to be read inside the message`;
    const style = getComputedStyle(li);
    if (size && parseFloat(style.fontSize) !== size) return `${name} has ${style.fontSize} text, expected ${size}px`;
    for (let node = li; node && !node.matches(box); node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.clipPath !== 'none' || (node.matches('ol, ul, li') && s.overflowX !== 'visible')) return `${name} has a clipped list or item`;
    }
    const row = { rtl, top: r.top, bottom: r.top + parseFloat(style.lineHeight), left: b.left, right: b.right,
      words: rtl ? lines[0].right : lines[0].left, room };
    if (!li.matches('.task')) {
      const mark = getComputedStyle(li, '::marker'), ol = li.parentElement;
      const type = ol.matches('ol') ? 'decimal' : ol.parentElement.closest('li') ? 'circle' : 'disc';
      if (style.display !== 'list-item' || style.listStyleType === 'none' || mark.content !== 'normal' || clear(mark.color)) return `${name} has no number or bullet drawn`;
      if (style.listStyleType !== type || style.listStyleImage !== 'none' || style.listStylePosition !== 'outside') return `${name} needs an outside ${type} marker, got ${style.listStyle}`;
      if (mark.fontSize !== style.fontSize || !(parseFloat(mark.fontSize) > 0)) return `${name} has marker size ${mark.fontSize} for ${style.fontSize} text`;
      if (size) {
        if (type !== 'decimal' || ol.reversed || li.hasAttribute('value')) return `${name} is not in a forward numbered list`;
        rows.push({ ...row, number: ol.start + [...ol.children].indexOf(li) });
      }
      continue;
    }
    if (style.listStyleType !== 'none' || style.listStyleImage !== 'none') return `${name} has a marker beside its task box`;
    const e = li.querySelector(':scope > .task-box'), t = e?.getBoundingClientRect(), edge = e && getComputedStyle(e);
    if (!e || !seen(e) || t.width < 10 || t.height < 10 || !(parseFloat(edge.borderTopWidth) > 0) || clear(edge.borderTopColor)) return `${name} has no box to be seen`;
    if (edge.clipPath !== 'none') return `the box of ${name} is clipped`;
    if (t.left < b.left || t.right > b.right || t.top < b.top || t.bottom > b.bottom) return `the box of ${name} is outside the message`;
    if (lines.some((q) => Math.min(q.right, t.right) - Math.max(q.left, t.left) > 1 && Math.min(q.bottom, t.bottom) - Math.max(q.top, t.top) > 1)) return `the box of ${name} lies over its words`;
    const gap = rtl ? t.left - lines[0].right : lines[0].left - t.right, level = Math.min(lines[0].bottom, t.bottom) - Math.max(lines[0].top, t.top);
    if (gap < 4 || gap > 12 || level < t.height / 2) return `the box of ${name} is not beside its words: ${Math.round(gap)} from them, ${Math.round(level)} of it on their line`;
    rows.push({ ...row, number: null });
  }
  if (!size) return true;
  const order = rows.map((r) => r.number ?? 'box').join(' ');
  return order === '9 10 1 2 11 1 box box box 99 100' ? rows : `unexpected list order: ${order}`;
}

// Keep the layout fixed. Only the ink of the markers and task boxes disappears in the second picture.
async function withListStyle(ev, css, read) {
  await ev((rule) => {
    const s = document.createElement('style'); s.className = 'list-room-control'; s.textContent = rule; document.head.append(s);
  }, css);
  try { return await read(); } finally { await ev(() => [...document.querySelectorAll('style.list-room-control')].at(-1).remove()); }
}

async function readLists(ev, page, width, size) {
  const theme = await ev(async () => { await document.fonts.ready; return document.documentElement.dataset.theme; });
  const rows = await ev(listRoom, REPLY, RTL, size);
  if (!Array.isArray(rows)) return rows;
  const photo = async () => decode((await page.send('Page.captureScreenshot', { format: 'png' })).data);
  const ink = await photo();
  const bare = await withListStyle(ev, `${REPLY} ol > li::marker { color:transparent !important } ${REPLY} .task-box { visibility:hidden !important }`, photo);
  if (ink.width !== bare.width || ink.height !== bare.height) return 'list pictures changed size';
  const scale = ink.width / width, faults = [];
  for (const { number, rtl, top, bottom, left, right, words, room } of rows) {
    // Include space outside the bubble. A clipped search at its edge could never see an overhang.
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    const start = Math.max(0, Math.floor((left - 24) * scale)), end = Math.min(ink.width, Math.ceil((right + 24) * scale));
    for (let y = Math.max(0, Math.round(top * scale)); y < Math.min(ink.height, Math.round(bottom * scale)); y++) {
      for (let x = start; x < end; x++) {
        const a = ink.at(x, y), g = bare.at(x, y);
        if (!a.some((v, i) => Math.abs(v - g[i]) > 16)) continue;
        l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1);
      }
    }
    const w = (r - l) / scale, h = (b - t) / scale;
    const gap = rtl ? l / scale - words : words - r / scale, inset = rtl ? right - r / scale : l / scale - left;
    const label = number ?? 'box', detail = w > 0 ? `${label}: ${w} × ${h}px, inset ${inset.toFixed(2)}, gap ${gap.toFixed(2)}, room ${room}` : `${label}: no ink`;
    // 100 has the same fixed indent as English before this change. Report its reach at both sizes.
    if (number === 100) { console.log(`  rtl ${theme}, ${width} wide at ${size}px, observation only, ${detail}`); continue; }
    // Ignore at most the fraction of a device pixel straddling the edge. A dot alone is too short for a digit.
    if (inset <= -1 / scale || gap < 1 || (number ? h < size / 2 || w < String(number).length * size * 0.4 : w < 12 || h < 12)) faults.push(detail);
  }
  return faults.length ? faults.join(', ') : true;
}

async function listControls(check, ev, read) {
  const item = 'ol > li', box = '.task-box';
  for (const [selector, change, reason] of [
    [item, 'list-style:none', /no number or bullet/], [item, 'color:transparent', /no number or bullet/],
    [box, 'display:none', /no box to be seen/], [box, 'visibility:hidden', /no box to be seen/],
    [box, 'border-color:transparent', /no box to be seen/], [box, 'margin-inline:-60px 46px', /is outside the message/],
    [box, 'margin-inline:0 -14px', /lies over its words/], [box, 'margin-inline:-22px 40px', /not beside its words/],
    [item, 'list-style:disc', /needs an outside decimal marker/], ['ol > li::marker', 'font-size:80px', /marker size 80px/],
    [box, 'clip-path:inset(50%)', /box of .* is clipped/],
  ]) {
    const result = await withListStyle(ev, `${REPLY} ${selector} { ${change} !important }`, read);
    check(`control: dark at 1280, the reply fails for ${selector} with ${change}`, reason.test(String(result)), { result });
  }
}

/** In the page: whether each row's keys stand on one line, clear of its words, and in light have an edge in dark ink. */
function keysRead(row, light) {
  const rows = [...document.querySelectorAll(row)];
  if (!rows.length) return `no ${row}`;
  for (const e of rows) {
    const keys = [...e.querySelectorAll('kbd')], at = keys.map((k) => k.getBoundingClientRect()), words = e.querySelector('dd')?.getBoundingClientRect();
    if (!keys.length || !words) return 'a row with no keys or no words';
    if (Math.max(...at.map((r) => r.top)) - Math.min(...at.map((r) => r.top)) > 4) return `the keys ${keys.map((k) => k.textContent).join(' ')} stand on two lines`;
    if (Math.max(...at.map((r) => r.right)) > words.left) return `the keys ${keys.map((k) => k.textContent).join(' ')} lie over "${e.querySelector('dd').textContent}"`;
    const edge = /^(color\(srgb |rgba?\()\s*([\d.]+)/.exec(getComputedStyle(keys[0]).boxShadow);
    if (light && (!edge || Number(edge[2]) * (edge[1].startsWith('color') ? 255 : 1) > 127)) return `the keys' edge is in light ink on a light page: ${getComputedStyle(keys[0]).boxShadow}`;
  }
  return true;
}

export async function lightNarrowTrouble({ check, ev, open, base, until, wait, key, stub, page, session, host, say, windowFocus, leave }) {
  const measure = measurer({ ev, page, shots: process.env.BARKBOT_SHOTS, allowed: ALLOWED, marks: MARKS });
  const shown = (sel) => ev((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1), sel);
  const words = (sel) => ev((s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
  const comes = async (what, ms = 8000) => { await until(what, ms, 'it').catch(() => {}); await wait(350); };
  const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const toEnd = async () => { await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); }); await wait(250); };
  const size = async (width) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT[width], deviceScaleFactor: width < 600 ? 2 : 1, mobile: false }); await until(() => ev((w) => innerWidth === w, width), 5000, 'the size').catch(() => {}); };
  /** The live page with `rows` in the open conversation. */
  const live = async (rows = TALK) => {
    stub.rows = rows.map((r, i) => ({ seq: i + 1, ...r }));
    await open(`${base}/`);
    await until(() => ev((n) => document.querySelectorAll('.transcript .bubble').length >= n, rows.length), 30000, 'the conversation').catch(() => {});
    await windowFocus(true); await toEnd();
  };
  const write = async (text) => { await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text }); await wait(100); };
  const clear = () => ev(() => { const p = document.querySelector('.prompt'); if (!p) return; p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  const command = async (k) => {
    const meta = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: 4, ...meta });
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, modifiers: 4, ...k });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 0, ...meta });
  };
  const part = (type) => ({ native: { params: { item: { type } } } });

  /** One place. `there`: true when it is up, else what is missing. `need`: the fewest words, controls and marks it must have. `on`: what the
   *  pointer is on, brought to the middle; else it is out of the way. */
  const place = async (name, [t, width], roots, there, need, on) => {
    const at = on && await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, on);
    await move(...(at ?? [width - 2, HEIGHT[width] - 2])); await wait(200);
    const up = await there().catch((e) => String(e)), got = await measure(roots, width, `${name}-${t}-${width}`);
    const whole = up === true && got.theme === t && got.width === width && got.words >= need[0] && got.controls >= need[1] && got.marks >= need[2];
    check(`${t}, ${width} wide, ${name}: it is up, no words are cut off, faint or laid over others, no icon or edge is hard to see, nothing moves sideways and no two controls lie over each other`,
      whole && !got.cut.length && !got.sideways.length && !got.over.length && !got.past.length && !got.faint.length && !got.dim.length, { up, need, ...got });
  };

  const kept = { rows: stub.rows, fleet: stub.fleet, hosts: stub.hosts, prefs: new Map(stub.prefs), state: stub.stateBy.get(session), failHosts: stub.failHosts };
  const sends = { sent: stub.sent, to: stub.to, keyed: stub.keyed, idem: stub.idem };
  try {
    Object.assign(stub, { sent: [], to: [], keyed: [], idem: new Map() });
    stub.fleet = null; stub.stateBy.delete(session);
    stub.hosts = host(true);
    stub.prefs.set('barkbot.bots', { ids: [...(kept.prefs.get('barkbot.bots')?.ids ?? []), HARBOR, JUNIPER] });
    for (const [id, name] of [[HARBOR, 'Harbor'], [JUNIPER, 'Juniper']]) stub.prefs.set(`barkbot.bot.${id}`, { name, host_id: stub.hosts[0].id, session_id: null, created_at: '2026-11-15T09:00:00Z' });
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

    let first = true;
    for (const at of COMBOS) {
      const [t, width] = at, narrow = width < 600;
      await size(width);
      await ev((v) => localStorage.setItem('barkbot.theme', v), t);
      await live();

      if (first) {
        first = false;
        await ev(() => {
          const d = document.createElement('div'); d.id = 'light-narrow-probe';
          d.style.cssText = 'position:fixed;left:20px;top:80px;width:320px;height:460px;z-index:99;background:rgb(255,255,255);color:rgb(17,17,17);font-size:14px;line-height:20px';
          const icon = (c, x) => `<svg viewBox="0 0 16 16" width="16" height="16" style="position:absolute;left:${x}px;top:10px;color:${c}"><path d="M2 8h12" stroke="currentColor" fill="none"/></svg>`;
          const line = (top, css, text, cls = '') => `<p class="${cls}" style="position:absolute;margin:0;left:10px;top:${top}px;${css}">${text}</p>`;
          const button = (x, text) => `<button style="position:absolute;left:${x}px;top:120px;width:60px;height:24px">${text}</button>`;
          const zone = (top, name, css, left = 40) => `<div class="${name}" style="position:absolute;left:10px;top:${top}px;width:280px;height:30px"><span style="position:absolute;left:${left}px;top:5px;${css}">drop here</span></div>`;
          const list = (top, name, css) => `<div class="${name}" style="position:absolute;left:10px;top:${top}px;width:200px;padding:0 12px"><ol style="margin:0;padding:0"><li dir="rtl" style="${css}">أحضر حبلا</li></ol></div>`;
          const keys = (top, name, ink) => `<dl class="${name}" style="position:absolute;margin:0;left:10px;top:${top}px;width:200px;display:flex;gap:10px"><dt><kbd style="box-shadow:${ink} 0 0 0 1px inset">K</kbd></dt><dd style="margin:0">go on</dd></dl>`;
          d.innerHTML = icon('rgb(200,200,200)', 10) + icon('rgb(60,60,60)', 50)
            + line(40, 'color:rgb(150,150,150)', 'pale words') + line(65, 'width:60px;overflow:hidden;white-space:nowrap', 'words cut short here') + line(90, '', 'good words')
            + button(10, 'one') + button(50, 'two')
            + line(165, '', 'a line of the talk behind it all', 'probe-talk') + zone(160, 'probe-bare', 'background:rgba(17,17,17,0.04)')
            + line(205, '', 'a line of the talk behind it all', 'probe-talk') + zone(200, 'probe-near', 'background:rgb(240,240,240)', 2)
            + line(245, '', 'a line of the talk behind it all', 'probe-talk') + zone(240, 'probe-ground', 'background:rgb(240,240,240)')
            + list(290, 'probe-tight', '') + list(320, 'probe-room', 'margin-inline-start:22px') + keys(360, 'probe-pale', 'rgba(245,245,245,0.15)') + keys(390, 'probe-key', 'rgba(17,17,17,0.15)');
          document.body.append(d);
        });
        const p = await measure(['#light-narrow-probe'], width, null);
        const own = {
          bare: await ev(overWords, '.probe-bare > span', '.probe-bare', '.probe-talk'), near: await ev(overWords, '.probe-near > span', '.probe-near', '.probe-talk'), ground: await ev(overWords, '.probe-ground > span', '.probe-ground', '.probe-talk'),
          tight: await ev(listRoom, '.probe-tight', { li: 1 }), room: await ev(listRoom, '.probe-room', { li: 1 }), pale: await ev(keysRead, '.probe-pale', true), key: await ev(keysRead, '.probe-key', true),
        };
        await ev(() => document.getElementById('light-narrow-probe')?.remove());
        check('control: pale words, words cut short, two buttons over each other, a pale icon, words laid bare over others or against an edge, a number with no room and a key\'s edge in light ink are each found, and the good ones beside them are not',
          p.faint.length === 1 && p.faint[0].includes('pale words') && p.cut.length === 1 && p.cut[0].includes('cut short') && p.over.length === 1 && p.marks === 2 && p.dim.length === 1
          && /no ground of their own/.test(String(own.bare)) && /from the edge/.test(String(own.near)) && own.ground === true && /for its number inside the message/.test(String(own.tight)) && own.room === true && /light ink/.test(String(own.pale)) && own.key === true, { ...p, own });
      }

      // 1. The bots could not be loaded, and Check again finds it so once more. That page has no .app, so `open` cannot wait for it.
      stub.failHosts = 503;
      await leave(() => page.send('Page.navigate', { url: `${base}/` }));
      // The heading has the focus once the page is live; before that a press of Check again would do nothing.
      await comes(() => ev(() => !!document.activeElement?.matches('.load-failed h1')), 15000);
      await ev(() => document.querySelector('.load-failed button')?.click());
      await comes(async () => /still unavailable/.test((await words('.load-failed .load-status')) ?? ''));
      await place('load-failed', at, ['.load-failed'], async () => ((await words('.load-failed button')) === 'Check again' && /still unavailable/.test((await words('.load-failed .load-status')) ?? '')) || 'no Check again, or no word of what it found', [4, 1, 0]);
      stub.failHosts = kept.failHosts;

      // 2. Both streams go, and are refused as they are opened again.
      await live();
      stub.refuseStreams = 99; stub.refuseFleet = 99;
      for (const r of [...stub.streams, ...stub.fleets]) r.destroy();
      const lines = async () => (/^Reconnecting to the conversation/.test((await words('.chat-error')) ?? '') && /^Live status is reconnecting/.test((await words('.fleet-note')) ?? '')) || 'not both lines';
      await comes(async () => (await lines()) === true, 10000); await toEnd();
      await place('reconnecting', at, ['main.convo'], lines, [5, 3, 2]);
      stub.refuseStreams = 0; stub.refuseFleet = 0;

      // 2 and 3. A message Barkpark never answers: the socket drops. Then a run that fails.
      await live();
      stub.dropAnswer = true;
      await write('Is the string long enough for the whole bed?'); await key('Enter');
      const lost = async () => /had no answer from Barkpark/.test((await words('.composer-refused .picture-refused')) ?? '') || 'no line that says there was no answer';
      await comes(async () => (await lost()) === true, 10000); stub.dropAnswer = false; await toEnd();
      await place('no-answer', at, ['main.convo'], lost, [5, 4, 2]);
      await clear();
      await live();
      await askHere({ stub, ev, page, key, until }, 'Is the string long enough for the whole bed?');
      say('turn_started'); say('turn_failed', { error: 'The model was busy and gave no answer this time' });
      await until(() => shown('.chat-error .chat-retry'), 8000, 'Send again on the local failure'); await toEnd();
      await place('send-again', at, ['main.convo'], async () => ((await words('.chat-error .chat-retry')) === 'Send again' && (await shown('.chat-error .chat-retry'))) || 'no Send again', [5, 4, 2]);

      // 4. A new bot with no conversation, its template's first words in the box. And Arabic.
      await open(`${base}/?bot=${JUNIPER}`);
      await comes(async () => (await words('.convo-head [role=heading]')) === 'Juniper', 15000);
      await write(FIRST);
      await place('new-bot', at, ['main.convo'], async () => ((await words('.convo-head [role=heading]')) === 'Juniper' && (await words('.prompt')) === FIRST && !(await shown('.transcript .bubble'))) || 'not a new bot with its words in the box', [2, 3, 2]);
      await clear();
      await live(ARABIC);
      const arabic = () => readLists(ev, page, width, 15);
      const large = async (theme) => {
        const saved = await ev(() => {
          const root = document.documentElement, old = root.getAttribute('data-text');
          root.dataset.text = 'large'; return old;
        });
        try {
          await toEnd();
          const room = await readLists(ev, page, width, 18);
          check(`${theme}, ${width} wide, rtl at 18px: 9, 10 and 99 fit, as do the mixed sublists and task boxes`, room === true, { room });
        } finally {
          await ev((v) => {
            const root = document.documentElement;
            if (v === null) root.removeAttribute('data-text'); else root.dataset.text = v;
          }, saved);
        }
      };
      await place('rtl', at, ['main.convo'], arabic, [6, 3, 2]);
      await large(t);
      if (width === 1280) {
        // The same page in dark: its words are light then, so the theme did turn.
        const ink = () => ev(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()), light = await ink();
        await ev(() => { document.documentElement.dataset.theme = 'dark'; }); await wait(250);
        const dark = { room: await arabic().catch((e) => String(e)), ink: await ink(), ...(await ev(() => ({ width: innerWidth, theme: document.documentElement.dataset.theme }))) };
        check('dark, 1280 wide, rtl: one- and two-digit numbers and task boxes are inside the message beside their words',
          dark.room === true && dark.width === 1280 && dark.theme === 'dark' && !!dark.ink && dark.ink !== light, { dark, light });
        try {
          await listControls(check, ev, arabic);
          await large('dark');
        } finally {
          await ev((v) => { document.documentElement.dataset.theme = v; }, t); await wait(250);
        }
      }

      // 5. The bot at work.
      await live();
      say('turn_started'); say('item_started', { native: { params: { item: { type: 'tool', name: 'mcp__github__create_issue', input: { title: 'The string' } } } } });
      const label = (want) => async () => ((await words('.working:not(.leaving) .work-label')) === want && (await shown('.working .work-mark')) && (await shown('.working .work-label'))) || `the working line does not say ${want}`;
      const tool = label('Using GitHub: create issue'), typing = label('Typing…');
      await comes(async () => (await tool()) === true); await toEnd();
      await place('tool', at, ['main.convo'], tool, [4, 3, 2]);
      say('item_started', part('text')); say('text_delta', { native: { delta: 'The beans go by the wall, where it is warm in the evening.' } }); say('item_completed', part('text'));
      await comes(() => ev(() => [...document.querySelectorAll('.bubble-assistant')].at(-1)?.textContent.includes('The beans go by the wall') ?? false));
      say('item_started', part('text')); say('text_delta', { native: { delta: 'And the chard goes' } });
      await comes(async () => (await typing()) === true); await toEnd();
      await place('typing', at, ['main.convo'], typing, [5, 3, 2]);
      say('turn_completed'); await wait(300);

      // 6. An answer with a wide table and a long code line, and one with nested lists and a long link.
      await live([TALK[0], { role: 'assistant', source_markdown: WIDE }]);
      await place('wide', at, ['main.convo'], () => ev(() => {
        const table = document.querySelector('.transcript .table-box'), pre = document.querySelector('.transcript .code-box pre'), copy = document.querySelector('.transcript .code-copy');
        if (!table || !pre || !copy) return 'no table and code';
        if (table.scrollWidth <= table.clientWidth || pre.scrollWidth <= pre.clientWidth) return 'the table and the code are not wider than their boxes';
        return getComputedStyle(copy).opacity === '1' || 'Copy is not lit under the pointer';
      }), [4, 4, 2], '.transcript .code-box');
      await live([TALK[0], { role: 'assistant', source_markdown: LISTS }]);
      await place('lists', at, ['main.convo'], async () => ((await ev((href) => [...document.querySelectorAll('.transcript .bubble-assistant a')].some((a) => a.getAttribute('href') === href), LINK)) ? ev(listRoom, '.transcript .bubble-assistant', { 'ol > li': 3, 'ol > li > ul > li > ul > li': 2, 'li.task > .task-box': 2 }) : 'no long link'), [9, 4, 2]);

      // 7. Files dragged over a long conversation; Go to bot; the shortcuts.
      await live(LONG);
      await ev(() => {
        const dt = new DataTransfer();
        for (let i = 0; i < 5; i++) dt.items.add(new File(['hi'], `note${i}.txt`, { type: 'text/plain' }));
        document.querySelector('.transcript').dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
      });
      await comes(() => shown('.drop-zone'));
      await place('drop', at, ['.drop-zone'], async () => (/5 dragged, 4 fit, 1 will be left out/.test((await words('.drop-zone')) ?? '') ? ev(overWords, '.drop-zone > span', '.drop-zone', '.transcript .bubble-text') : 'no drop zone with its count'), [2, 0, 0]);
      await key('Escape'); await wait(250);

      await live();
      await command({ key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75 });
      await comes(() => shown('.switcher .switcher-row'));
      await place('switcher', at, ['.switcher'], async () => ((await ev(() => document.querySelectorAll('.switcher .switcher-row').length)) >= 3 && (await shown(".switcher-row[aria-selected='true']"))) || 'not three bots with one picked', [4, 4, 1]);
      await key('Escape'); await wait(250);
      await command({ key: '/', code: 'Slash', windowsVirtualKeyCode: 191 });
      await comes(() => shown('.shortcuts .shortcuts-row'));
      await place('shortcuts', at, ['.shortcuts'], () => ev(keysRead, '.shortcuts .shortcuts-row', t === 'light'), [narrow ? 14 : 30, 1, 1]);
      await key('Escape'); await wait(250);
    }
  } finally {
    Object.assign(stub, sends);
    stub.failHosts = kept.failHosts; stub.refuseStreams = 0; stub.refuseFleet = 0; stub.dropAnswer = false;
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = kept.rows; stub.fleet = kept.fleet; stub.hosts = kept.hosts;
    stub.prefs.clear(); for (const [k, v] of kept.prefs) stub.prefs.set(k, v);
    if (kept.state === undefined) stub.stateBy.delete(session); else stub.stateBy.set(session, kept.state);
    await open(`${base}/`).catch(() => {}); // the theme goes too
  }
}
