// Edges and ink as Grok Bot 1.11.1 draws them, read from the screen (pictures h-rest, h-pill, h-mic, h-ownreply and
// h-botreply, 22 December 2026), and in Light by the same relations:
// - the bot list ends in a line, 1 wide, 28 on its 14, whole from the top of the window to its foot;
// - the name at the top has a line on both sides of its edge, 42 and 42, over a soft shade gone 12 below it;
// - Reply and More keep their ink under the pointer, on your message and the bot's: only their ground lights up, 18 to 27 (in Light 1.25:1, our own);
// - the microphone stands on its stem, with no foot;
// - the message box is 44 tall also where an edge of half a pixel is drawn as a whole one, at 1x (it was 45, which moved
//   every message up by one);
// - a sent picture has a thin edge just inside it, a tenth of white over half a pixel: 220,30,30 is 222,41,41 there, half of
//   that under a +3 (in Light dark ink, our own guess). It lies neither on the keyboard's ring nor on Reply and More.
// Control: beside the line, inside the name and 14 below it there is only the ground.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode, brightest, ground } from './pixels.mjs';
import { liveMessages } from './interactions.mjs';

const near = (v, want, by) => Math.abs(v - want) <= by;
const TONES = {
  dark: { rail: 14, page: 18, line: 28, name: 31, outer: 42, inner: 42, shade: [10, 15], lit: 27, ink: [168, 171] },
  light: { rail: 246, page: 255, line: 232, name: 239, outer: 225, inner: 228, shade: [205, 242], lit: 229, ink: null },
};

const COLOURS = { red: [220, 30, 30], white: [255, 255, 255], black: [8, 8, 8] };
/** Every sent picture in the first row becomes a plain square of one colour. */
const painter = (ev) => (colour) => ev(async (c) => {
  const board = document.createElement('canvas'); board.width = board.height = 8;
  const ink = board.getContext('2d'); ink.fillStyle = `rgb(${c.join()})`; ink.fillRect(0, 0, 8, 8);
  const src = board.toDataURL('image/png'), row = document.querySelector('.picture-tiles');
  for (const img of row.querySelectorAll('.tile-open img')) { img.src = src; await img.decode(); }
  return row.querySelectorAll('.tile-open img').length;
}, colour);
const cutter = (page) => async (x, y, width, height) => { const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } }); const img = decode(data); return { img, k: img.width / width, data }; };
// A point's colour, the mean of its pixels, so a screen of two pixels to a point reads as one of one.
const point = ({ img, k }, i, j) => [0, 1, 2].map((c) => { let sum = 0; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) sum += img.at(i * k + a, j * k + b)[c]; return Math.round(sum / (k * k)); });
const same = (a, b, by = 2) => a.every((v, c) => Math.abs(v - b[c]) <= by);

/** The edge inside a sent picture, on plain squares of our own: a red one as in the real app's picture, a white one and a near black one. */
async function pictureEdge({ check, precondition, ev, page, theme, move, box }) {
  const paint = painter(ev), cut = cutter(page);
  const alone = (on) => ev((on) => { [...document.querySelectorAll('.picture-tiles')][0].querySelectorAll('.tile').forEach((t, i) => { t.style.display = on && i ? 'none' : ''; }); }, on);
  // The first point inside at the left and the right, and one well inside, half way down.
  const sides = async (nth) => {
    const t = await box('.picture-tiles .tile', nth), y = Math.round(t.y + t.h / 2), left = await cut(t.x, y, 4, 1), right = await cut(t.x + t.w - 4, y, 4, 1);
    return { left: point(left, 0, 0), right: point(right, 3, 0), inside: point(left, 3, 0) };
  };
  const tiles = await ev(() => { const r = document.querySelector('.picture-tiles'); return { n: r?.querySelectorAll('.tile').length ?? 0, more: !!r?.querySelector('.tile:nth-child(3) > .tile-more'), whole: [...(r?.querySelectorAll('.tile') ?? [])].every((t) => Number.isInteger(t.getBoundingClientRect().x)) }; });
  precondition('three sent pictures stand on whole points, the third with its +3', tiles.n === 3 && tiles.more && tiles.whole, tiles);
  // Beside the pictures, on the page: on one it would brighten and show its buttons.
  const start = await box('.picture-tiles', 0), away = [start.x - 40, start.y + start.h / 2];
  try {
    for (const t of ['dark', 'light']) {
      await theme(t); await move(...away);
      const ink = t === 'dark' ? 255 : 17, seen = {};
      const edge = (colour, share) => colour.map((v) => Math.round(v + (ink - v) * share));
      let right = true;
      for (const [name, colour] of Object.entries(COLOURS)) {
        await paint(colour);
        const [first, second, last] = [await sides(0), await sides(1), await sides(2)];
        await alone(true); const one = await sides(0); await alone(false);
        seen[name] = { first, second, last, one, want: edge(colour, 0.05) };
        right &&= [first, second, one].every((s) => same(s.inside, colour) && same(s.left, edge(colour, 0.05)) && same(s.right, edge(colour, 0.05)));
        const under = edge(colour, 0.025).map((v) => Math.round(v / 2));
        right &&= same(last.left, under) && same(last.right, under);
        if (process.env.BARKBOT_SHOTS && name !== 'white') { const r = await box('.picture-tiles'), { data } = await cut(r.x - 8, r.y - 8, r.w + 16, r.h + 16); writeFileSync(join(process.env.BARKBOT_SHOTS, `picture-edge-${t}-${name}.png`), Buffer.from(data, 'base64')); }
      }
      check(`${t}: a sent picture has a thin edge just inside it, one alone, several, and half of it under the +3; on red, white and near black`, right, seen);
    }
  } finally {
    await alone(false).catch(() => {});
    await theme('dark'); await move(...away);
  }
}

/** That edge under the keyboard's ring and under Reply and More. In a live conversation only: the still scene draws no message's
 *  buttons (Transcript.tsx gives them to `live`). */
async function edgeUnder({ check, precondition, ev, page, theme, move, box }) {
  const paint = painter(ev), cut = cutter(page), start = await box('.picture-tiles', 0), away = start && [start.x - 40, start.y + start.h / 2];
  precondition('the live conversation has a row of sent pictures', !!start, start);
  // The ring round the first picture, and its own two buttons: how strongly they are drawn.
  const shown = () => ev(() => { const t = document.querySelector('.picture-tiles .tile'), p = t.querySelector('.pic-actions'); return { ring: getComputedStyle(t).outlineStyle, buttons: p?.querySelectorAll('button').length ?? 0, seen: p && getComputedStyle(p).opacity }; });
  const walk = () => ev(() => document.querySelector('.picture-tiles .tile-open').focus({ focusVisible: true, preventScroll: true }));
  try {
    for (const t of ['dark', 'light']) {
      await theme(t); await paint(COLOURS.red); await move(...away);
      const rest = await shown();
      await walk(); await move(away[0], away[1] + 1);
      const keyed = await shown();
      check(`${t}: the keyboard on a sent picture, the pointer elsewhere: its ring, and its Reply and More to be seen (control: neither before)`, rest.ring !== 'solid' && rest.seen === '0' && keyed.ring === 'solid' && keyed.buttons === 2 && keyed.seen === '1', { rest, keyed });

      // Taken with the edge and without: only the picture's own rim differs.
      const tile = await box('.picture-tiles .tile', 0);
      await move(tile.x + tile.w / 2, tile.y + tile.h / 2);
      const on = await shown(), pill = await box('.picture-tiles .pic-actions', 0);
      precondition('the first picture has the keyboard\'s ring and its two buttons', on.ring === 'solid' && on.buttons === 2 && on.seen === '1' && !!pill, { on, pill, tile });
      const area = [tile.x - 6, Math.floor(tile.y) - 6, tile.w + 12, Math.ceil(tile.h) + 12], a = await cut(...area);
      await ev(() => { const s = document.createElement('style'); s.id = 'no-edge'; s.textContent = '.tile-open::after { content: none !important; }'; document.head.append(s); });
      const b = await cut(...area);
      await ev(() => document.getElementById('no-edge')?.remove());
      let rim = 0; const stray = [];
      for (let j = 0; j < area[3]; j++) for (let i = 0; i < area[2]; i++) {
        if (same(point(a, i, j), point(b, i, j), 1)) continue;
        const x = area[0] + i + 0.5, y = area[1] + j + 0.5;
        const outside = x < tile.x || x > tile.x + tile.w || y < tile.y - 0.5 || y > tile.y + tile.h + 0.5;
        const onPill = x > pill.x && x < pill.x + pill.w && y > pill.y && y < pill.y + pill.h;
        if (outside || onPill) stray.push([i, j]); else rim++;
      }
      check(`${t}: that edge lies neither on the keyboard's ring round a picture nor on its Reply and More`, rim > 200 && !stray.length, { rim, stray: stray.slice(0, 5), of: stray.length });
      await ev(() => document.activeElement?.blur());
    }
  } finally {
    await ev(() => document.getElementById('no-edge')?.remove()).catch(() => {});
    await theme('dark'); await move(...(away ?? [520, 380]));
  }
}

export async function edgesLook({ check, precondition, ev, open, base, until, wait, windowFocus, page }) {
  const move = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await wait(450); };
  // What is drawn at a place given in points: read(i, j) is the red of the point at its i, j, the mean of the pixels in
  // it, so a screen of two pixels to a point reads as the pictures of 1x do.
  const drawn = async (x, y, width, height) => {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } });
    const img = decode(data), k = img.width / width;
    return { img, k, read: (i, j) => { let sum = 0; for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) sum += img.at(i * k + a, j * k + b)[0]; return Math.round(sum / (k * k)); } };
  };
  const box = (sel, nth = 0) => ev(([s, n]) => { const r = [...document.querySelectorAll(s)].at(n)?.getBoundingClientRect(); return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; }, [sel, nth]);
  const theme = (t) => ev((t) => (t === 'light' ? document.documentElement.setAttribute('data-theme', 'light') : document.documentElement.removeAttribute('data-theme')), t);
  const AWAY = [400, 380];
  try {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(async () => !!(await box('.bot-pill')) && !!(await box('button[aria-label="Start voice input"]')), 15000, 'the oracle scene').catch(() => {});
    await ev(() => document.activeElement?.blur());
    const rail = await box('.rail'), pill = await box('.bot-pill'), mic = await box('button[aria-label="Start voice input"]');
    precondition('the oracle scene shows the bot list 88 wide down to the foot, the name and the microphone', rail?.w === 88 && rail.y === 0 && rail.h === (await ev(() => innerHeight)) && !!pill && pill.h === 40 && !!mic, { rail, pill, mic });

    for (const [t, tone] of Object.entries(TONES)) {
      await theme(t); await move(...AWAY);
      const strip = await drawn(85, 0, 5, rail.h);
      const gaps = Array.from({ length: Math.floor(rail.h) }, (_, y) => y).filter((y) => !near(strip.read(2, y), tone.line, 1));
      const beside = [strip.read(1, 300), strip.read(3, 300)];
      check(`${t}: the bot list ends in a line of ${tone.line}, 1 wide, whole from the top of the window to its foot`, gaps.length === 0 && near(beside[0], tone.rail, 1) && near(beside[1], tone.page, 1), { gaps: gaps.slice(0, 5), of: gaps.length, line: strip.read(2, 300), beside });

      // The conversation taken away under the name: its shade is read on the page alone, as in the pictures.
      await ev(() => { document.querySelector('.transcript').style.visibility = 'hidden'; });
      // Down through the name's edge at its foot and at its top, over its straight part, left of its picture and words.
      const x = Math.round(pill.x + 20);
      let foot, top;
      try { foot = await drawn(x, pill.y + 37, 1, 18); top = await drawn(x, pill.y - 3, 1, 6); }
      finally { await ev(() => { document.querySelector('.transcript').style.visibility = ''; }); }
      const seen = { inside: foot.read(0, 0), inner: [top.read(0, 3), foot.read(0, 2)], outer: top.read(0, 2), under: [4, 6, 8, 10].map((y) => foot.read(0, y)), gone: foot.read(0, 17) };
      const deepens = seen.under.every((v, i) => i === 0 || v >= seen.under[i - 1]);
      check(`${t}: the name's edge is a line outside and one inside it, over a soft shade gone below`, near(seen.inside, tone.name, 1) && seen.inner.every((v) => near(v, tone.inner, 2)) && near(seen.outer, tone.outer, 6) && seen.under[0] >= tone.shade[0] && seen.under[0] <= tone.shade[1] && deepens && near(seen.gone, tone.page, 1), seen);
    }
    await theme('dark');

    await pictureEdge({ check, precondition, ev, page, theme, move, box });

    // The microphone's icon, read below its cup: the last two points that hold ink, and how wide it is there.
    const icon = await box('button[aria-label="Start voice input"] svg'), cut = await drawn(icon.x, icon.y, icon.w, icon.h), under = ground(cut.img)[0];
    const rows = Array.from({ length: cut.img.height }, (_, y) => Array.from({ length: cut.img.width }, (_, i) => i).filter((i) => cut.img.at(i, y)[0] - under > 25)).map((c) => (c.length ? (c.at(-1) - c[0] + 1) / cut.k : 0));
    const last = rows.findLastIndex((w) => w > 0), stem = Math.max(...rows.slice(Math.max(0, last - 2 * cut.k + 1), last + 1));
    check('The microphone stands on its stem: its last two points down are no wider than the stem (control: its cup is wider)', last > 0 && stem > 0 && stem <= 2.5 && Math.max(...rows) >= 8, { stem, widest: Math.max(...rows) });

    // The message box on a screen of two pixels to a point and on one of one, where its half-pixel edge is drawn whole. A
    // browser started at 2x does not become a 1x screen by the override: it goes on drawing the half (cmd-hints.mjs), and the
    // page's own rule for 1x (`--edge`, composer.css) was not on either (45 in a hosted run). So both are put
    // in here; that the page has them at 1x is composer-legible.test.mjs's, and was seen in pictures from a browser at 1x.
    const heights = {};
    for (const dpr of [2, 1]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: 760, deviceScaleFactor: dpr, mobile: false });
      await until(() => ev((k) => devicePixelRatio === k, dpr), 3000, `${dpr} pixels to a point`).catch(() => {});
      heights[dpr] = await ev((k) => { const c = document.querySelector('.convo .composer'), read = () => c.getBoundingClientRect().height, edge = (v) => { c.style.borderWidth = v; c.style.setProperty('--edge', v); }; if (k === 1) edge('1px'); const line = read(); c.classList.add('waiting'); const waiting = read(); c.classList.remove('waiting'); const drawn = getComputedStyle(c).borderTopWidth; edge(''); return { dpr: devicePixelRatio, edge: drawn, line, waiting }; }, dpr);
    }
    await page.send('Emulation.clearDeviceMetricsOverride');
    check('The message box is 44 tall with its edge of half a pixel at 2x and its whole one at 1x, and as tall at both when a file waits in it', heights[2].dpr === 2 && heights[1].dpr === 1 && heights[2].edge === '0.5px' && heights[1].edge === '1px' && heights[2].line === 44 && heights[1].line === 44 && heights[2].waiting > 0 && heights[2].waiting === heights[1].waiting, heights);

    // Reply and More, on your last message and the bot's: at rest beside the message, then under the pointer.
    await liveMessages({ ev, wait });
    await edgeUnder({ check, precondition, ev, page, theme, move, box });
    // A button as drawn: its ground, and its icon's strongest ink.
    const button = async (at, t) => { const { img } = await drawn(at.x, at.y, at.w, at.h); return { ground: ground(img)[0], ink: t === 'dark' ? brightest(img)[0] : Math.min(...Array.from({ length: img.width * img.height }, (_, i) => img.at(i % img.width, Math.floor(i / img.width))[0])) }; };
    // How far two greys are from each other (WCAG).
    const light = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), ratio = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    for (const t of ['dark', 'light']) {
      await theme(t);
      for (const role of ['user', 'assistant']) {
        const ink = {};
        for (const act of ['reply', 'more']) {
          const bubble = await box(`.bubble[data-role=${role}]`, -1);
          await move(bubble.x + bubble.w / 2, bubble.y + bubble.h / 2);
          const at = await ev(([r, a]) => { const e = [...document.querySelectorAll(`.bubble[data-role=${r}]`)].at(-1).closest('.turn').querySelector(`[data-act=${a}]`).getBoundingClientRect(); return { x: e.x, y: e.y, w: e.width, h: e.height }; }, [role, act]);
          const look = () => button(at, t);
          const rest = await look(); await move(at.x + at.w / 2, at.y + at.h / 2); const on = await look();
          ink[act] = { rest, on };
        }
        const tone = TONES[t];
        const keeps = ({ rest, on }) => near(rest.ground, tone.page, 1) && near(on.ground, tone.lit, 1) && near(on.ink - rest.ink, 0.34 * (on.ground - rest.ground), 4) && (!tone.ink || (near(rest.ink, tone.ink[0], 4) && near(on.ink, tone.ink[1], 4)));
        check(`${t}: Reply and More on ${role === 'user' ? 'your' : "the bot's"} message light up their ground under the pointer and keep their ink`, Object.values(ink).every(keeps), ink);
      }
      // The same two on a picture, on their pill: the square is easier to see there, 31 to 44 as Share's; Light 1.2:1 or more.
      const tile = await box('.picture-tiles .tile'), pic = {};
      for (const act of ['reply', 'more']) {
        await move(tile.x + tile.w / 2, tile.y + tile.h / 2);
        const at = await box(`.pic-actions [data-act=${act}]`), rest = await button(at, t);
        await move(at.x + at.w / 2, at.y + at.h / 2);
        const on = await button(at, t);
        pic[act] = { rest, on, ratio: Math.round(ratio(rest.ground, on.ground) * 100) / 100 };
      }
      check(`${t}: on a picture Reply and More light up their ground, easy to see, and keep their ink`, Object.values(pic).every((p) => near(p.rest.ground, t === 'dark' ? 31 : 240, 1) && p.ratio >= (t === 'dark' ? 1.15 : 1.2) && near(p.on.ink - p.rest.ink, 0.34 * (p.on.ground - p.rest.ground), 4)), pic);
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await theme('dark').catch(() => {});
    await ev(() => document.activeElement?.blur?.()).catch(() => {});
    await move(520, 380);
  }
}
