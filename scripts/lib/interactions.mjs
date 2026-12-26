// What a person feels on a control, held to what is recorded of the oracle: the hover look, the tooltip, the
// fade. Gate A scores a hover state by the named controls it lists, and only their box, ground, ink and type, so
// a hover that paints a background-image (Share, Close) passed 1/1 on ours with no hover look at all. Here the
// hovered control is read twice on each side, at rest and under the pointer, by one instrument
// (oracle/collect.mjs), and its own style under the pointer must be the oracle's.
//
// The table is built from the recordings, never written by hand. 1.11.1 where it has a value, 1.3.0 for the rest:
//   fixtures/oracle-1.11.1/interactions.json   read from pictures, so ours is too (pixels.mjs): the ground at rest and
//     under the pointer (the most common colour inside), a word, a picture and an edge that light up; how long
//     a tooltip waits, the face that turns upright, the keyboard's ring, a message's actions, the name pill with the
//     panel closed; and what does not happen: no change while pressed, no motion as a menu or dialog opens
//   fixtures/states/oracle-hover-*.json against oracle-turn-1040.json (1.3.0: the same screen, pointer away): the
//     ink under the pointer, and the tooltip or chat preview it brings up, or that it brings up none
//   oracle-turn-1040.json: how many icons a control draws at rest, and where; the composer's edge while Prompt has
//     the focus (and has not: the hover states); oracle-focus-bot-name.json
//   traces: the fades of a dialog's buttons, the composer's edge, the Bot name field, the composer's icon
// The overlays' focus, Escape and outside click are overlay-keys.mjs's; the panel's curve is panel-curve.mjs's.
//
// KNOWN lists, by name, what differs today. A listed gap that now matches is a failure too, so the list only
// shrinks; a name that is not in the table is one as well. scripts/interactions.mjs measures every control, also
// those with no recording, with the same functions and writes parity/interactions.json.
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { path, readJSON, readState } from './data.mjs';
import { controls } from './controls.mjs';
import { collect } from '../oracle/collect.mjs';
import { built, judged, onto } from './versions.mjs';
import { brightest, changed, decode, differ, ground, line } from './pixels.mjs';
import { SEEN_GAPS, readSeen, sameSeen, seenRows } from './interactions-seen.mjs';

export const REST = 'oracle-turn-1040';
// Ours: the same scene, with the line the second tile's chat preview reads in its capture (gate/scenes.ts).
export const SCENE = 'oracle-hover-bot-tile-2';
// A page of the app with no Shell on it (no such scene), where a live one is put.
export const EMPTY = 'none';
export const KNOWN = {
  'react bot message': 'left out on purpose: there is nowhere to save a reaction yet (N2)',
};
// ms from the page's own event (the click, the pointer's landing, the wheel) to what it brings: no sooner, no later.
const OPENS = [0, 350], JUMP = [0, 600], HINT = (real) => [real.ms - real.within, real.ms + real.within + 220];
const TOO_SLOW = 'too slow to judge';
const SHOWN = '[role=tooltip], .preview';
// Whose hint is still there while the button is held down (1.11.1, film-newbot). The avatar's is too (film-avatar); ours goes there.
const HINT_STAYS = new Set(['New Bot', 'Edit Bot avatar']);
/** The whole list: this file's, and what only an eye had found (interactions-seen.mjs). */
export const GAPS = { ...KNOWN, ...SEEN_GAPS };
const LIGHTS = { Hide: 'aside.details .section-hide', 'Picture tile': '.transcript button[aria-label^="Open image"]', 'Panel edge': 'aside.details .details-edge' };
// A 1.3.0 state with what 1.11.1 draws otherwise laid over it, as Gate A reads it (decision 0014).
export const view = (file) => onto(judged(readState(file)), built());
const feel = () => readJSON('fixtures', 'oracle-1.11.1', 'interactions.json');

const PAINT = ['background-color', 'background-image', 'color', 'opacity', 'border-top-width', 'border-top-color', 'border-radius', 'box-shadow'];
const NONE = { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', opacity: '1', 'border-top-width': '0px', 'border-top-color': 'none', 'border-radius': '0px', 'box-shadow': 'none' };
const ART = new Set(['g', 'use', 'path', 'rect', 'circle', 'line', 'polyline', 'polygon', 'ellipse', 'img']); // drawn art: ours is a stand-in (O2)
// A shadow with no ink in it draws nothing, and a ring is a ring whether a border or an inset shadow draws it.
export function paint(e) {
  const p = Object.fromEntries(PAINT.map((k) => [k, e?.style[k] ?? NONE[k]]));
  let layers = p['box-shadow'].split(/, (?=rgb)/).filter((l) => l !== 'none' && !/^rgba\([^)]*, 0\)/.test(l));
  const ring = p['border-top-width'] === '0px' && layers.map((l) => /^(rgba?\([^)]*\)) 0px 0px 0px ([\d.]+px) inset$/.exec(l)).find(Boolean);
  if (ring) { [, p['border-top-color'], p['border-top-width']] = ring; layers = layers.filter((l) => l !== ring[0]); }
  p['box-shadow'] = layers.join(', ') || 'none';
  return p;
}
const inside = (els, e) => els.filter((x) => { let p = x.parent; while (p !== undefined && p !== e.i) p = els[p].parent; return p === e.i; });

/** The control by that name in a collect() state (lib/controls.mjs names both sides alike). */
export const find = (state, name, nth = 0) => controls(state).filter((c) => c.name === name)[nth]?.e ?? null;

/** What changes between two readings of one control: its own paint, and the colours that change on what it holds
 *  (sets of "+ property value" that came and "- property value" that went: the two sides nest their parts
 *  differently), and whether a part of 12 pt or more shows that did not (the avatar's pencil). A part's opacity is
 *  left out: the sleeping computer in its card breathes at rest, and its z's are under 12 pt. */
export function change(rest, now, name, nth = 0) {
  const a = find(rest, name, nth), b = find(now, name, nth);
  if (!a || !b) return null;
  const pa = paint(a), pb = paint(b);
  const own = Object.fromEntries(PAINT.filter((k) => pa[k] !== pb[k]).map((k) => [k, [pa[k], pb[k]]]));
  const colours = (state, e) => new Set(inside(state.elements, e).filter((x) => !ART.has(x.tag)).flatMap((x) => ['background-color', 'color'].map((k) => `${k} ${x.style[k] ?? NONE[k]}`)));
  const was = colours(rest, a), is = colours(now, b);
  const parts = [...[...is].filter((c) => !was.has(c)).map((c) => `+ ${c}`), ...[...was].filter((c) => !is.has(c)).map((c) => `- ${c}`)].sort();
  const count = (state, e) => inside(state.elements, e).filter((x) => !ART.has(x.tag) && x.box[2] >= 12 && x.box[3] >= 12).length;
  return { own, parts, appears: count(now, b) > count(rest, a), paint: pb };
}

const rgba = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c ?? ''); return m ? [m[1], m[2], m[3], m[4] ?? 1].map(Number) : null; };

/** The tooltip or chat preview on screen: its words (a preview's are the bot's, so none), its box from its control's
 *  corner, and its paint. */
export function tip(state, name, nth = 0) {
  const els = state.elements;
  const e = els.find((x) => x.role === 'tooltip' || / chat preview$/.test(x.label ?? ''));
  if (!e) return null;
  const words = e.role === 'tooltip' ? [e, ...inside(els, e)].map((x) => x.text ?? '').join(' ').replace(/\s+/g, ' ').trim() : 'chat preview';
  const { 'background-color': under, color, 'border-radius': radius } = paint(e);
  const c = name ? find(state, name, nth)?.box : null;
  return { words, box: c ? [e.box[0] - c[0], e.box[1] - c[1], e.box[2], e.box[3]].map((v) => Math.round(v * 10) / 10) : e.box, ground: under, color, radius, type: [e.style['font-size'], e.style['line-height']].join('/') };
}

// A colour laid on a ground, as drawn; and the ink of a control's first line icon.
const over = (ink, on) => (ink && on ? on.map((v, i) => Math.round(ink[i] * ink[3] + v * (1 - ink[3]))) : null);
const iconInk = (state, name, nth) => { const e = find(state, name, nth); return e && rgba(inside(state.elements, e).find((x) => x.icon)?.style.color ?? e.style.color); };
const inkOnly = (c) => c && ({ colour: c.paint.color, parts: c.parts.filter((p) => /^. color/.test(p)), appears: c.appears });
// Every edge within 1 pt, as Gate A.
export const near = (a, b) => [0, 1].every((i) => Math.abs(a[i] - b[i]) <= 1 && Math.abs(a[i] + a[i + 2] - b[i] - b[i + 2]) <= 1);
export const sameTip = (real, ours) => (!real || !ours ? real === ours
  : real.words === ours.words && near(real.box, ours.box) && ['ground', 'color', 'radius', 'type'].every((k) => real[k] === ours[k]));
/** Ours under the pointer is the oracle's: every property either side changes ends at the oracle's value. */
export const sameChange = (real, ours) => !!real && !!ours
  && [...new Set([...Object.keys(real.own), ...Object.keys(ours.own)])].every((k) => real.paint[k] === ours.paint[k])
  && JSON.stringify(real.parts) === JSON.stringify(ours.parts) && real.appears === ours.appears;

/** The line icons a button draws, by their middles from its corner: the oracle's are <i>, ours <svg>, 14 pt or more. */
export function icons(state, name, nth = 0) {
  const e = find(state, name, nth);
  return e ? inside(state.elements, e).filter((x) => (x.tag === 'i' || x.icon) && x.box[2] >= 14).map((x) => [x.box[0] - e.box[0] + x.box[2] / 2, x.box[1] - e.box[1] + x.box[3] / 2].map((v) => Math.round(v * 10) / 10)) : null;
}
const sameIcons = (real, ours) => !!ours && real.length === ours.length && real.every((r) => ours.some((o) => Math.abs(o[0] - r[0]) <= 1 && Math.abs(o[1] - r[1]) <= 1));

// The composer's rounded box: Prompt's nearest ancestor with a border.
const composerBorder = (state) => {
  let e = find(state, 'Prompt');
  while (e && e.style['border-top-width'] === undefined) e = state.elements[e.parent];
  return e?.style['border-top-color'] ?? null;
};

// A transition as {property, ms, easing}, sorted: a border's four sides are one, seconds are ms.
export const fades = (list) => [...new Map(list.map((t) => { const p = t.property.replace(/^border-(top|right|bottom|left)-color$/, 'border-color'); return [p, { property: p, ms: t.ms, easing: t.easing }]; })).values()].sort((a, b) => a.property.localeCompare(b.property));
/** Every recorded fade is ours, with the same time and curve. */
export const sameFades = (real, ours) => real.length > 0 && real.every((r) => ours.some((o) => (o.property === r.property || o.property === 'all') && o.ms === r.ms && o.easing === r.easing));

/** Every interaction with a recorded value: { id, kind, control, nth, file, real }. */
export function recorded() {
  const now = feel(), newest = 'fixtures/oracle-1.11.1/interactions.json';
  const rest = view(`${REST}.json`);
  const rows = [];
  const files = readdirSync(path('fixtures', 'states')).filter((f) => /^oracle-(hover|focus)-.*\.json$/.test(f)).sort();
  let away = null;
  for (const f of files) {
    const s = view(f);
    const { over: control, nth = 0 } = s.pointer;
    if (now.movedAway.some((x) => x.control === control)) continue; // 1.11.1 has it elsewhere: its own row says so
    const file = `fixtures/states/${f}`, at = { control, nth, file };
    const real = change(rest, s, control, nth);
    if (!real) throw new Error(`${f}: no control "${control}" #${nth} in it and in ${REST}`);
    if (s.focus) { rows.push({ id: `focus ${control}`, kind: 'focus', ...at, real }); continue; }
    away ??= { file, colour: composerBorder(s) };
    // 1.11.1 has the ground; the ink over it is 1.3.0's.
    if (now.glyph.some((g) => g.control === control)); // 1.11.1's own ink, below
    else if (now.ground.some((g) => g.control === control)) rows.push({ id: `ink ${control}`, kind: 'ink', ...at, real: inkOnly(real) });
    else rows.push({ id: `hover ${control}`, kind: 'hover', ...at, real });
    rows.push({ id: `tip ${control}`, kind: 'tip', ...at, real: tip(s, control, nth) });
    // The buttons that are an icon and nothing else (a tile and the computer card hold art, a row has words).
    const drawn = icons(readState(`${REST}.json`), control, nth), only = find(rest, control, nth);
    if (drawn.length && only.box[2] <= 36 && only.tag === 'button') rows.push({ id: `icon ${control}`, kind: 'icon', ...at, file: `fixtures/states/${REST}.json`, real: drawn });
  }
  rows.push({ id: 'focus Prompt', kind: 'composer', control: 'Prompt', nth: 0, file: `fixtures/states/${REST}.json`, real: { away: away?.colour ?? null, focused: composerBorder(rest) } });

  const more = (kind, list, real) => list.forEach(({ control, nth = 0, ...x }) => rows.push({ id: `${kind} ${control}`, kind, control, nth, file: newest, real: real(x) }));
  more('ground', now.ground, ({ rest: a, hover: b }) => ({ rest: a, hover: b, within: now.tolerance.colour }));
  more('glyph', now.glyph, ({ ink }) => ({ ink, within: now.tolerance.colour }));
  more('lights', now.lights, (x) => ({ ...x, within: now.tolerance.colour }));
  more('tip after', now.tipAfterMs, ({ ms }) => ({ ms, within: now.tolerance.ms }));
  more('upright', now.faceTurnsUpright, () => true);
  more('ring', now.ring.controls, () => ({ colour: now.ring.colour, width: now.ring.width, within: now.tolerance.colour }));
  more('press', now.pressChangesNothing, () => 'nothing changes');
  more('opens', now.opensWithNoMotion, () => 'no motion');
  if (now.pillWidensWhenPanelClosed) more('widens', [{ control: 'View conversation details' }], () => true);
  more('actions', now.messageActions.map((m) => ({ control: m.message === 'user' ? 'own message' : 'bot message', ...m })), ({ message, side, centres, size, names }) => {
    // React is left out on purpose and has a row of its own, so the others are still held: in order, from the bubble out.
    const here = names.filter((n) => n !== 'react').length, near = side === 'right' ? centres.slice(0, here) : centres.slice(-here);
    return { message, side, centres: near, size, lit: now.messageAction, within: now.tolerance.colour };
  });
  more('react', [{ control: 'bot message' }], () => true);
  more('message ring', now.messageRing, ({ colour, width }) => ({ colour, width, within: now.tolerance.colour }));
  if (now.tabStopsOnMessages) more('stop', [{ control: 'message' }], () => 'a message');
  more('jump', [{ control: 'Jump to latest' }], () => ({ ...now.jump, within: now.tolerance.colour }));
  more('menu', [{ control: 'More on a message' }], () => now.messageMenu);
  more('gone', now.movedAway, () => 'not in the panel');

  const anims = (trace) => readJSON('traces', `${trace}.json`).animations.map((a) => ({ ...a, property: a.name, ms: a.durationMs ?? a.timing?.duration, easing: a.easing ?? a.timing?.easing }));
  const create = '2026-11-08-create-oracle', typed = '2026-11-10-say-hi';
  const button = (word) => fades(anims(create).filter((a) => a.type === 'CSSTransition' && a.target?.tag === 'button' && a.target.text === word));
  const fade = (control, trace, real, where) => rows.push({ id: `fade ${control}`, kind: 'fade', control, nth: 0, file: `traces/${trace}.json`, real, ...where });
  fade('Cancel', create, button('Cancel'), { dialog: true });
  fade('Create', create, button('Creating…'), { dialog: true }); // the same button, its word while it creates
  fade('Composer border', create, fades(anims(create).filter((a) => a.target?.kind === 'main' && /^border-/.test(a.property))));
  const css = readJSON('traces', '2026-11-09-rename.json').steps[0].before.css.transition;
  fade('Bot name', '2026-11-09-rename', fades(css.split(', ').map((t) => { const [property, s, easing = 'ease'] = t.split(' '); return { property, ms: parseFloat(s) * 1000, easing }; })));
  fade('Composer icon', typed, fades(anims(typed).filter((a) => a.type === 'CSSTransition' && ['opacity', 'transform'].includes(a.property) && a.ms === 200)));
  return [...rows, ...seenRows()];
}

/** In the page: an element's own transitions, as fades() takes them (none: []). */
export function transitionsOf(el) {
  const cs = getComputedStyle(el);
  const list = (v) => v.split(/, (?![^(]*\))/); // commas inside cubic-bezier(...) stay
  const d = list(cs.transitionDuration), e = list(cs.transitionTimingFunction);
  return list(cs.transitionProperty).map((property, i) => ({ property, ms: Math.round(parseFloat(d[i % d.length]) * 1000), easing: e[i % e.length] })).filter((t) => t.ms > 0);
}

// A colour (or one grey, for all three channels) within the tolerance; a pair of them, at rest and under the pointer.
const close = (real, ours, by) => Array.isArray(ours) && [0, 1, 2].every((i) => Math.abs(ours[i] - (Array.isArray(real) ? real[i] : real)) <= by);
const pair = (real, ours, by) => Array.isArray(ours) && [0, 1].every((i) => close(real[i], ours[i], by));
const placed = (real, ours) => !!ours && real.length === ours.length && real.every((c, i) => c.every((v, k) => Math.abs(v - ours[i][k]) <= 2));
const HOLDS = {
  tip: sameTip,
  icon: sameIcons,
  fade: (real, ours) => sameFades(real, ours ?? []),
  hover: sameChange, focus: sameChange,
  ink: (real, ours) => !!ours && real.colour === ours.colour && real.appears === ours.appears && JSON.stringify(real.parts) === JSON.stringify(ours.parts),
  composer: (real, ours) => !!ours && real.away !== null && real.focused !== null && ours.away === real.away && ours.focused === real.focused,
  ground: (real, ours) => pair([real.rest, real.hover], [ours?.rest, ours?.hover], real.within),
  // Every recorded part of the look, not that something changed.
  lights: (real, ours) => !!ours && ['word', 'ground', 'line'].every((k) => !real[k] || pair(real[k], ours[k], real.within))
    && (!real.width || Math.abs(ours.width - real.width) <= 0.5) && (!real.buttons || (ours.away === 0 && placed(real.buttons, ours.buttons))),
  // No sooner than recorded; later only by the few frames a slow runner adds.
  'tip after': (real, ours) => timely(ours, HINT(real)) === 'in time',
  // Solid (a see-through ring is none), drawn all the way round, and the keyboard's own: none before it came.
  ring: (real, ours) => !!ours && !ours.before && close(real.colour, ours.colour, real.within) && (ours.colour[3] ?? 1) === 1 && Math.abs(ours.width - real.width) <= 0.5 && ours.drawn === 1,
  'message ring': (real, ours) => HOLDS.ring(real, ours),
  actions: (real, ours) => !!ours && ours.away === 0 && ours.centres.length === real.centres.length && ours.below.every((v) => Math.abs(v) <= 2) && real.centres.every((c, i) => Math.abs(c - ours.centres[i]) <= 2) && ours.sizes.every((v) => Math.abs(v - real.size) <= 1)
    && ours.lit.length === real.centres.length && ours.lit.every((l) => pair([real.lit.rest, real.lit.hover], l, real.within)),
  glyph: (real, ours) => pair(real.ink, ours, real.within),
  jump: (real, ours) => !!ours && timely(ours.came, JUMP) === 'in time' && pair(real.ground, ours.ground, real.within) && Math.abs(ours.size - real.size) <= 1,
  menu: (real, ours) => !!ours && JSON.stringify(ours.items) === JSON.stringify(real.items) && Math.abs(ours.width - real.width) <= 1 && ours.under === true,
};
/** Whether a row holds, given what ours showed. The rest (press, opens, upright, widens) say one word each. */
export const holds = (row, ours) => (row.kind === 'seen' ? sameSeen(row.real, ours, row.within) : HOLDS[row.kind] ? HOLDS[row.kind](row.real, ours) : ours !== undefined && ours !== null && ours === row.real);

/** Between two readings, number by number, each as much as `within` outside. NaN is between nothing. */
const between = (a, b, v, within) => (Array.isArray(a)
  ? Array.isArray(v) && v.length === a.length && a.every((x, i) => between(x, b[i], v[i], within))
  : typeof v === 'number' && v >= Math.min(a, b) - within && v <= Math.max(a, b) + within);

/** The verdict on the whole table: what is red, and why. `known` names the gaps that are allowed today: by why, or, for one
 *  that comes and goes, by { why, upTo }, held to what lies between the oracle's value and `upTo` and to nothing beyond. */
export function judge(rows, ours, known = GAPS) {
  if (!rows.length) return ['the table is empty: nothing recorded was compared'];
  const out = [];
  for (const r of rows) {
    // Never read is no gap, listed or not: a reader that finds nothing would keep its gap on the list for good.
    if (ours.get(r.id) === undefined) { out.push(`${r.id}: ours was not read (${r.control} not found, or its reader is broken)`); continue; }
    const same = holds(r, ours.get(r.id)), upTo = Object.hasOwn(known, r.id) ? known[r.id]?.upTo : undefined;
    if (upTo !== undefined) {
      if (!same && !between(r.real, upTo, ours.get(r.id), r.within)) out.push(`${r.id}: ours is not between ${r.file}'s and the gap that comes and goes (${JSON.stringify(upTo)})`);
      continue;
    }
    if (!same && !Object.hasOwn(known, r.id)) out.push(`${r.id}: ours differs from ${r.file}`);
    if (same && Object.hasOwn(known, r.id)) out.push(`${r.id}: matches now, take it off the list (KNOWN)`);
  }
  for (const id of Object.keys(known)) if (!rows.some((r) => r.id === id)) out.push(`${id}: listed as a gap, but nothing by that name is recorded`);
  return out;
}

/** The open scene's Shell again, with a live conversation in it, the test conversation's: a message's actions are drawn
 *  on the live page only, never in a gate scene. (The dev server's own React, by the address the app's module has.) */
export async function liveMessages({ ev, wait }, lines = 16) {
  await ev(async (lines) => {
    const [src, { Shell }, { Transcript }, { oracle }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import('/src/components/Shell.tsx'), await import('/src/components/Transcript.tsx'), await import('/src/gate/scenes/oracle.ts')];
    const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
    const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client');
    const at = '2026-12-22T04:00:00.000Z';
    // The test conversation in the oracle's pictures, word for word, under `lines` more to scroll through.
    const b = (key, role, text, more) => ({ key, role, text, at, ...more });
    const bubbles = [...Array.from({ length: lines }, (_, i) => b(`b${i}`, i % 2 ? 'assistant' : 'user', `Line ${i + 1}`)),
      b('m1', 'user', 'What does this file say?', { files: [{ name: 'oracle-note.txt', size: '25B' }] }), b('m2', 'assistant', 'Opening it now.'), b('m3', 'assistant', 'It says "hi from the oracle check".'),
      b('m4', 'user', 'Name the colour of each square in one line.', { images: ['a', 'b', 'c', 'd', 'e'] }), b('m5', 'assistant', 'Red, green, blue, yellow, purple.'),
      b('m6', 'user', 'Before you answer, ask me one multiple-choice question: which tree do I prefer, maple, cedar or birch? Wait for my choice.'),
      b('m7', 'assistant', '', { answered: { question: 'Which tree do you prefer?', letter: 'B', label: 'Cedar' } }), b('m8', 'assistant', 'Cedar it is, a classic for good reason!')];
    // A picture in the red of the recording's first tile.
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d');
    g.fillStyle = 'rgb(220 30 30)'; g.fillRect(0, 0, 64, 64);
    const red = c.toDataURL('image/png');
    document.body.innerHTML = '<div id="live"></div>';
    createRoot(document.getElementById('live')).render(jsxDEV(Shell, { scene: { ...oracle, previews: { Oracle: 'Cedar it is, a classic for good reason!' } }, transcript: jsxDEV(Transcript, { bot: 'Oracle', startedAt: null, bubbles, picture: () => red, working: null, error: null, of: { botId: 'Oracle', hostId: 'host' }, place: 'live' }) }));
  }, lines);
  // Both bubbles and the pictures on screen, not a fixed time.
  const there = () => ev(() => document.querySelectorAll('.bubble[data-role]').length >= 2 && [...document.querySelectorAll('.transcript img')].length > 0 && [...document.querySelectorAll('.transcript img')].every((x) => x.complete && x.naturalWidth > 0));
  for (let n = 0; !(await there()); n++) { if (n === 150) throw new Error('the live messages did not come up in 15 s'); await wait(100); }
}

/** In the page: the ring an element wears, { colour: [r, g, b, a], width } or null: its outline, or the outermost of
 *  the spread shadows around it (less the ones it lies behind). */
export function ringOf(el) {
  const cs = getComputedStyle(el), of = (c) => { const [r, g, b, a = 1] = (c.match(/[\d.]+/g) ?? []).map(Number); return [r, g, b, a]; };
  if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) return of(cs.outlineColor)[3] > 0 ? { colour: of(cs.outlineColor), width: parseFloat(cs.outlineWidth) } : null;
  const rings = [...cs.boxShadow.matchAll(/(rgba?\([^)]*\)) 0px 0px 0px ([\d.]+)px(?! inset)/g)].map((m) => ({ colour: of(m[1]), width: Number(m[2]) })).filter((r) => r.colour[3] > 0 && r.width > 0).sort((a, b) => b.width - a.width);
  return rings.length ? { colour: rings[0].colour, width: rings[0].width - (rings[1]?.width ?? 0) } : null;
}

/** How much of the way round a box a ring of this colour is drawn, 0 to 1: of the twelve directions from its middle,
 *  those with about the ring's colour in them, in a picture 5 pt larger than the box. (Not its pixels counted: on a small
 *  circle most of a 2 pt ring is smoothed edge. The oracle's own pictures at 1x read 1 on every control in the table.) */
export function drawnRing(img, colour, scale) {
  const seen = new Set(), { width: w, height: h } = img, band = 10 * scale;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.min(x, y, w - 1 - x, h - 1 - y) >= band || !img.at(x, y).every((v, i) => Math.abs(v - colour[i]) <= 40)) continue; // the ring, its smoothed edge too; what colour it is, the style says
    seen.add(Math.floor((Math.atan2((y + 0.5) / h - 0.5, (x + 0.5) / w - 0.5) / Math.PI + 1) * 6) % 12);
  }
  return Math.round((seen.size / 12) * 100) / 100;
}

/** Whether what `watch` saw came between `min` and `max`. `seen`: when it was first there; `not`: when it was last looked
 *  for in vain; `exact`: seen in the very change that brought it. When a slow frame hides which side of a limit it
 *  came on, that is 'too slow to judge': never a pass. */
export function timely(w, [min, max]) {
  if (typeof w?.seen !== 'number') return 'never';
  if (w.seen < min || w.not > max) return 'off';
  return w.seen <= max && (w.exact ? w.seen : w.not) >= min ? 'in time' : TOO_SLOW;
}

/** What a watched opening says: 'no motion' only when it came in time after the press, looked the same from its first
 *  moment on, started no motion and stood still. */
export function opening(w) {
  if (!w || w.early || w.seen === null) return 'not seen';
  if (w.moves.length || w.looks.length > 1) return { looks: w.looks.length, moves: [...new Set(w.moves)] };
  const time = timely(w, OPENS);
  return time === 'off' ? `opened ${Math.round(w.seen)} ms after the press` : time !== 'in time' ? time : w.still ? 'no motion' : 'not seen';
}

/** In the page: watches for `query` to come after one of `events`, by the page's own clock from that event, so a slow
 *  call to the browser costs nothing and a slow app is still caught. It looks at every change to the page and at every
 *  frame. With `rest` it goes on until what came has stood still for 300 ms and 3 frames, noting every look and motion
 *  on the way (gone again is a look, too). window.__watch.over says it is done; window.__unwatch() stops it. */
export function watch([query, events, rest]) {
  window.__unwatch?.();
  const w = window.__watch = { at: null, not: 0, seen: null, exact: false, early: false, looks: [], moves: [], still: false, over: false };
  const t0 = performance.now(), stop = new AbortController(), on = { capture: true, signal: stop.signal }, animate = Element.prototype.animate;
  const endless = (a) => a.effect?.getTiming().iterations === Infinity;
  let since = 0, frames = 0;
  const note = (look, now) => { if (w.looks.at(-1) !== look) { w.looks.push(look); since = now; frames = 0; } };
  const look = (exact) => {
    const now = performance.now(), el = [...document.querySelectorAll(query)].find((e) => rest || e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    if (w.at === null) { w.early ||= rest && !!el; return; }
    if (!el) { if (w.seen === null) w.not = now - w.at; else if (rest) note('gone', now); return; }
    if (w.seen === null) { w.seen = now - w.at; w.exact = exact; }
    if (!rest) return;
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el);
    note([b.x, b.y, b.width, b.height, cs.opacity, cs.transform, cs.filter].join(' '), now);
    for (const a of el.closest('.overlay').getAnimations({ subtree: true })) if (!endless(a)) { w.moves.push(a.transitionProperty ?? a.animationName ?? 'animate'); since = now; frames = 0; }
  };
  const changes = new MutationObserver(() => look(true));
  window.__unwatch = () => { w.over = true; stop.abort(); changes.disconnect(); if (rest) Element.prototype.animate = animate; window.__unwatch = null; };
  for (const e of events) document.addEventListener(e, () => { if (w.seen === null) { w.at = performance.now(); w.not = 0; } }, { ...on, once: true });
  if (rest) {
    // Motion that is over before the first frame of a slow Mac: a style's own is heard, a script's is caught as it starts.
    const heard = (e) => { if (e.target.closest?.('.overlay') && !(e.animationName && e.target.getAnimations().some((a) => a.animationName === e.animationName && endless(a)))) w.moves.push(e.propertyName || e.animationName); };
    for (const e of ['transitionrun', 'animationstart']) document.addEventListener(e, heard, on);
    Element.prototype.animate = function (...args) { const a = animate.apply(this, args); if (this.closest('.overlay') && !endless(a)) w.moves.push('animate'); return a; };
  }
  look(false);
  changes.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  const step = () => {
    if (w.over) return;
    look(false); frames++;
    const now = performance.now();
    w.still = rest && w.seen !== null && w.looks.at(-1) !== 'gone' && frames >= 3 && now - since >= 300;
    // 10 s for the event to reach the page, then 3 for what it brings.
    if (w.still || (!rest && w.seen !== null) || (w.at === null ? now - t0 >= 10000 : now - w.at >= 3000)) window.__unwatch();
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Drives every recorded interaction on the open oracle scene and reads ours: id -> what holds() takes. */
export async function drive(rows, { page, ev, wait }) {
  const ours = new Map();
  const mouse = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, x, y, { button: 'left', clickCount: 1 }); };
  // Past the change: two frames, then no transition still running (a loop is no transition).
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const end = performance.now() + 2000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
  });
  // Until `f` gives something, at most `ms`; what it gave last.
  const until = async (f, ms) => { for (const end = performance.now() + ms; ;) { const v = await f(); if (v || performance.now() >= end) return v; await wait(50); } };
  // What `act` brings to the page (watch), measured again when the page was too slow to tell, three times at most.
  const timed = async (what, act, limits, undo) => {
    for (let n = 1; ; n++) {
      let w;
      try { await ev(watch, what); await act(); w = await until(() => ev(() => (window.__watch.over ? window.__watch : null)), 15000); } finally { await ev(() => window.__unwatch?.()); }
      if (n === 3 || timely(w, limits) !== TOO_SLOW) return w;
      await undo();
    }
  };
  const read = () => ev(collect);
  // A hint fades in by an animation, which settled() does not wait for: a picture with its shade half there differs from the next.
  const hintDrawn = () => ev(async () => { for (const end = performance.now() + 2000; performance.now() < end && [...document.querySelectorAll('.tip-wrap')].some((e) => e.getAnimations().some((a) => a.playState === 'running'));) await new Promise((ok) => requestAnimationFrame(ok)); });
  // Where the captures parked the pointer, 8 from the corner. Inside the page: headless Chrome's page is lower than its
  // window, and with the pointer outside it Suggested's Hide is not shown at all.
  const AWAY = (await ev(() => [innerWidth - 8, innerHeight - 8])) ?? [1032, 752];
  // The pointer off everything, and the last control's hint gone: it must not be read as the next one's.
  const away = async () => {
    await mouse('mouseMoved', ...AWAY); await settled();
    for (let n = 0; n < 20 && (await ev((q) => [...document.querySelectorAll(q)].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })), SHOWN)); n++) await wait(50);
  };
  // A picture of a place on the page, `by` pt around a box.
  const scale = (await ev(() => devicePixelRatio)) || 1;
  const shot = async ([x, y, w, h], by = 0) => {
    const [l, t] = [Math.max(0, Math.floor(x - by)), Math.max(0, Math.floor(y - by))];
    return decode((await page.send('Page.captureScreenshot', { format: 'png', clip: { x: l, y: t, width: Math.ceil(x + w + by) - l, height: Math.ceil(y + h + by) - t, scale: 1 } })).data);
  };
  const middle = (e) => [e.box[0] + e.box[2] / 2, e.box[1] + e.box[3] / 2];

  await ev(() => document.activeElement?.blur());
  await away();
  const rest = await read();
  for (const r of rows) if (r.kind === 'icon') ours.set(r.id, icons(rest, r.control, r.nth));
  for (const r of rows) if (r.kind === 'gone') ours.set(r.id, find(rest, r.control) ? 'in the panel' : 'not in the panel');
  // One rest under the pointer for each control: all its rows are read in it, the press last.
  const POINTER = ['hover', 'ink', 'tip', 'ground', 'glyph', 'tip after', 'upright', 'press'];
  const pointed = new Map();
  for (const r of rows) if (POINTER.includes(r.kind)) { const k = `${r.control} ${r.nth}`; pointed.set(k, { control: r.control, nth: r.nth, rows: [...(pointed.get(k)?.rows ?? []), r] }); }
  // The tilted parts of what is under the point, kept; and whether every one of them now stands upright, still shown.
  const tilted = (at) => ev(([x, y]) => {
    window.__tilt = (e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.abs(Math.atan2(m.b, m.a)); };
    window.__turned = [...(document.elementFromPoint(x, y)?.closest('button, input')?.querySelectorAll('*') ?? [])].filter((e) => window.__tilt(e) > 0.02);
    return window.__turned.length;
  }, at);
  const upright = () => ev(() => window.__turned.every((e) => e.isConnected && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && window.__tilt(e) <= 0.02));
  // Until the hint is seen, or, where the oracle shows none, long enough that one coming as late as its others would be.
  const hintBy = async (ms) => {
    for (let n = 0; ; n++) {
      const t = (await ev(() => ({ seen: window.__watch.seen, since: window.__watch.at === null ? 0 : performance.now() - window.__watch.at }))) ?? { seen: null, since: 0 };
      if (t.seen !== null || t.since >= ms || n >= 60) return t.seen;
      await wait(50);
    }
  };
  for (const { control, nth, rows: mine } of pointed.values()) {
    const e = find(rest, control, nth);
    if (!e) continue; // not on the page: no reading, so its rows differ
    const of = (kind) => mine.find((r) => r.kind === kind);
    const at = middle(e), before = of('upright') ? await tilted(at) : 0;
    const under = of('ground') && ground(await shot(e.box));
    if (of('tip after')) {
      ours.set(of('tip after').id, await timed([SHOWN, ['mouseover'], false], () => mouse('mouseMoved', ...at), HINT(of('tip after').real), away));
      await away();
    }
    await ev(watch, [SHOWN, ['mouseover'], false]);
    await mouse('mouseMoved', ...at);
    await settled();
    const seen = await hintBy(of('tip')?.real ? 1500 : 700);
    await settled();
    const now = await read(), c = change(rest, now, control, nth);
    if (of('hover')) ours.set(of('hover').id, c);
    if (of('ink')) ours.set(of('ink').id, inkOnly(c));
    // A hint that came and went again is no "none".
    if (of('tip')) ours.set(of('tip').id, tip(now, control, nth) ?? (seen === null ? null : { words: null, box: [0, 0, 0, 0] }));
    const lit = of('ground') && ground(await shot(find(now, control, nth)?.box ?? e.box));
    if (of('ground')) ours.set(of('ground').id, { rest: under, hover: lit });
    if (of('glyph')) ours.set(of('glyph').id, [[rest, under], [now, lit]].map(([state, on]) => over(iconInk(state, control, nth), on)));
    if (of('upright')) ours.set(of('upright').id, before > 0 && (await upright()));
    if (of('press')) {
      // By style and box, and by the picture: a scale, a filter, a shift or a shadow is drawn, whatever moves it.
      await hintDrawn();
      const around = find(now, control, nth)?.box ?? e.box, was = await shot(around, 4);
      await mouse('mousePressed', ...at, { button: 'left', clickCount: 1 });
      await wait(200); await settled();
      const down = await read(), held = change(now, down, control, nth), box = find(down, control, nth)?.box, after = await shot(around, 4), pixels = differ(was, after);
      // By name too: 8 above its button, a hint that goes takes only the last of its shade out of the picture.
      const hint = [tip(now, control, nth), tip(down, control, nth)], stays = !HINT_STAYS.has(control) || sameTip(...hint);
      // BARKBOT_SHOTS=<folder> also saves the bot list's foot with New Bot held down (for a person, no check reads it).
      if (control === 'New Bot' && process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'new-bot-held.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: Math.max(0, around[1] - 60), width: 120, height: 120, scale: 2 } })).data, 'base64'));
      const still = !!held && !Object.keys(held.own).length && !held.parts.length && !held.appears && around.every((v, k) => v === box[k]) && pixels === 0 && stays;
      ours.set(of('press').id, still ? 'nothing changes' : { own: held?.own, parts: held?.parts, box: [around, box], pixels, ...(!stays && { hint: hint.map((h) => h?.words ?? null) }), ...(pixels && { where: changed(was, after), hints: await ev((q) => [...document.querySelectorAll(q)].map((e) => { const b = e.getBoundingClientRect(); return [e.className, b.x, b.y, b.width, b.height, getComputedStyle(e).opacity]; }), SHOWN) }) });
      // Off and up, so nothing is pressed.
      await mouse('mouseMoved', ...AWAY, { button: 'left', buttons: 1 });
      await mouse('mouseReleased', ...AWAY, { button: 'left', clickCount: 1 });
      await ev(() => document.activeElement?.blur());
    }
    await away();
  }
  // What lights up with no name to read a ground by: a word, the panel's edge (a picture tile: with the live messages).
  const lights = async (r) => {
    const look = () => ev((q) => {
      const e = document.querySelector(q);
      if (!e) return null;
      const b = e.getBoundingClientRect(), alpha = (x) => (x ? Number(getComputedStyle(x).opacity) * alpha(x.parentElement) : 1);
      // Its own buttons: drawn inside it, whoever holds them.
      const own = [...document.querySelectorAll('button')].filter((x) => x !== e && !x.contains(e) && x.checkVisibility({ visibilityProperty: true })).map((x) => [x.getBoundingClientRect(), alpha(x)]).filter(([x, a]) => a > 0.02 && x.x >= b.x && x.y >= b.y && x.right <= b.right && x.bottom <= b.bottom);
      return { at: [b.x + b.width / 2, b.y + b.height / 2], box: [b.x, b.y, b.width, b.height], buttons: own.map(([x, a]) => [x.x + x.width / 2 - b.x, x.y + x.height / 2 - b.y, a].map((v) => Math.round(v * 10) / 10)) };
    }, LIGHTS[r.control]);
    const parts = async ({ box, buttons = [] }) => {
      // The edge is a line in a strip: 10 pt across it and 20 along, halfway down, where nothing else is drawn.
      const img = await shot(r.real.line ? [box[0] - 1, box[1] + box[3] / 2 - 10, 10, 20] : box), l = line(img);
      return { word: brightest(img), ground: ground(img), line: l.colour, width: l.columns / scale, buttons };
    };
    const was = await look();
    if (!was) return;
    const a = await parts(was);
    await mouse('mouseMoved', was.at[0] - 1, was.at[1]); await settled(); // what a hover brings up is met by the next move
    await mouse('mouseMoved', ...was.at); await settled(); await wait(200); await settled();
    const b = await parts(await look());
    const said = Object.fromEntries(['word', 'ground', 'line'].filter((k) => r.real[k]).map((k) => [k, [a[k], b[k]]]));
    ours.set(r.id, { ...said, ...(r.real.width && { width: b.width }), ...(r.real.buttons && { away: a.buttons.length, buttons: b.buttons.filter((x) => x[2] >= 0.9).map((x) => x.slice(0, 2)).sort((x, y) => x[0] - y[0]) }) });
    await away();
  };
  for (const r of rows) if (r.kind === 'lights' && !r.real.buttons) await lights(r);
  const key = async (k, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk }); };
  // The keyboard's ring: Tab from the first tile until every control in the table has had it. From where the last
  // press was, Tab would walk off the page's end and leave the window's own focus changed for the rules after this one.
  const rings = rows.filter((r) => r.kind === 'ring').map((r) => [r, find(rest, r.control, r.nth)]).filter(([, e]) => e);
  // Rings worn with no keyboard near are not the keyboard's.
  const worn = (await ev(`() => { const of = ${ringOf}; return [...document.querySelectorAll('button')].filter((e) => of(e)).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); }`)) ?? [];
  await ev(() => { const first = document.querySelector('button'); first?.focus(); first?.blur(); });
  for (let n = 0; n < 25 && rings.some(([r]) => !ours.has(r.id)); n++) {
    await key('Tab', 9); await settled();
    const on = await ev(`() => { const of = ${ringOf}; const a = document.activeElement; if (!a || a === document.body) return null; const r = a.getBoundingClientRect(); return { box: [r.x, r.y, r.width, r.height], ring: of(a) }; }`);
    const hit = on && rings.find(([, e]) => near(e.box, on.box));
    if (hit) ours.set(hit[0].id, on.ring && { ...on.ring, before: worn.some((b) => near(b, on.box)), drawn: drawnRing(await shot(on.box, 5), hit[0].real.colour, scale) });
  }
  await ev(() => document.activeElement?.blur());
  // What opens, watched from the page's own press until it has stood still.
  const shut = async () => { await key('Escape', 27); await until(() => ev(() => !document.querySelector('.overlay')), 5000); await settled(); await ev(() => document.activeElement?.blur()); await away(); };
  for (const r of rows.filter((x) => x.kind === 'opens')) {
    const e = find(rest, r.control, r.nth);
    if (!e) continue;
    ours.set(r.id, opening(await timed(['.overlay [role=dialog], .overlay [role=menu], .overlay [role=listbox]', ['pointerdown', 'click'], true], () => click(...middle(e)), OPENS, shut)));
    await shut();
  }
  for (const r of rows.filter((x) => x.kind === 'focus')) {
    const e = find(rest, r.control, r.nth);
    if (e) { await click(...middle(e)); await settled(); ours.set(r.id, change(rest, await read(), r.control, r.nth)); }
    await ev(() => document.activeElement?.blur());
    await away();
  }
  const prompt = find(rest, 'Prompt');
  const unfocused = composerBorder(await read());
  if (prompt) await click(...middle(prompt));
  await away();
  ours.set('focus Prompt', { away: unfocused, focused: composerBorder(await read()) });

  const own = (sel, word = null) => ev(`([s, w]) => { const of = ${transitionsOf}; const e = [...document.querySelectorAll(s)].find((x) => w === null || x.textContent.trim() === w); return e ? of(e) : null; }`, [sel, word]);
  ours.set('fade Composer border', fades(await own('.composer') ?? []));
  ours.set('fade Bot name', fades(await own('aside.details input[aria-label="Bot name"]') ?? []));
  // The composer's icon as the first letter is typed: every transition that starts in the composer.
  if (prompt) {
    await ev(() => { window.__fades = []; document.addEventListener('transitionrun', (e) => { if (e.target.closest?.('.composer')) window.__fades.push([e.propertyName, e.target.getAnimations().find((a) => a.transitionProperty === e.propertyName)?.effect.getTiming()]); }, true); });
    await page.send('Input.insertText', { text: 'a' });
    await settled();
    ours.set('fade Composer icon', fades((await ev(() => window.__fades.map(([property, t]) => ({ property, ms: t?.duration, easing: t?.easing })))) ?? []));
  }
  const newBot = find(await read(), 'New Bot');
  if (newBot && rows.some((r) => r.dialog)) {
    await click(...middle(newBot));
    await settled();
    for (const r of rows.filter((x) => x.dialog)) ours.set(r.id, fades(await own('.overlay [role=dialog] button', r.control) ?? []));
    await key('Escape', 27); await settled();
  }
  // The name pill with the panel closed.
  const close = find(await read(), 'Close');
  for (const r of rows.filter((x) => x.kind === 'widens')) {
    if (!close) break;
    await click(...middle(close)); await away(); await wait(100);
    const pill = find(await read(), r.control, r.nth);
    if (!pill) break;
    await mouse('mouseMoved', ...middle(pill)); await settled();
    ours.set(r.id, (find(await read(), r.control, r.nth)?.box[2] ?? 0) > pill.box[2] + 4);
  }
  // A message's actions and a picture tile, the last things read (the page is another one after them). An action's
  // middle is from the bubble's edge; none may show before the pointer comes.
  const live = rows.filter((x) => ['message ring', 'stop', 'jump'].includes(x.kind));
  const acts = rows.filter((x) => x.kind === 'actions'), tiles = rows.filter((x) => x.kind === 'lights' && x.real.buttons);
  if (acts.length || tiles.length || live.length) {
    await liveMessages({ ev, wait });
    await away();
    for (const r of tiles) await lights(r);
    for (const r of acts) {
      const shown = () => ev(([role, side]) => {
        const b = [...document.querySelectorAll(`.bubble[data-role=${role}]`)].at(-1);
        if (!b) return null;
        const box = b.getBoundingClientRect(), alpha = (x) => (x ? Number(getComputedStyle(x).opacity) * alpha(x.parentElement) : 1);
        const on = [...(b.closest('.turn') ?? b.parentElement).querySelectorAll('button')].filter((x) => !b.contains(x) && x.checkVisibility({ visibilityProperty: true })).map((x) => [x.getBoundingClientRect(), alpha(x)]).filter(([, a]) => a > 0.02);
        const full = on.filter(([, a]) => a >= 0.9).map(([x]) => x).sort((p, q) => p.x - q.x); // from the left, as recorded
        return { at: [box.x + box.width / 2, box.y + box.height / 2], any: on.length, places: full.map((x) => [x.x + x.width / 2, x.y + x.height / 2]), centres: full.map((x) => Math.round(x.x + x.width / 2 - box[side])), below: full.map((x) => Math.round(x.y + x.height / 2 - box.y - box.height / 2)), sizes: full.flatMap((x) => [Math.round(x.width), Math.round(x.height)]) };
      }, [r.real.message, r.real.side]);
      const before = await shown();
      if (!before) continue;
      await mouse('mouseMoved', ...before.at); await wait(200); await settled();
      const { centres, below, sizes, places } = await shown();
      // Each action as the pointer comes from the bubble onto it: its ground just before, and lit.
      const lit = [];
      for (const [x, y] of places) {
        await mouse('mouseMoved', ...before.at); await settled();
        const was = ground(await shot([x - 11, y - 11, 22, 22]));
        await mouse('mouseMoved', x, y); await wait(200); await settled();
        lit.push([was, ground(await shot([x - 11, y - 11, 22, 22]))]);
      }
      ours.set(r.id, { away: before.any, centres, below, sizes, lit });
      if (r.real.message === 'assistant') for (const x of rows.filter((q) => q.kind === 'react')) ours.set(x.id, centres.length === r.real.centres.length + 1);
      for (const m of rows.filter((q) => q.kind === 'menu' && !ours.has(q.id))) {
        const last = places[r.real.side === 'right' ? places.length - 1 : 0];
        if (!last) break;
        await click(...last); await settled();
        ours.set(m.id, await ev(([x, y]) => {
          const menu = document.querySelector('[role=menu]');
          if (!menu) return null;
          const b = menu.getBoundingClientRect();
          return { items: [...menu.querySelectorAll('[role=menuitem]')].map((e) => e.textContent.trim()), width: Math.round(b.width), under: b.top > y && b.left <= x && b.right >= x };
        }, last));
        await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await settled(); await ev(() => document.activeElement?.blur());
      }
      await away();
    }
  }
  if (live.length) {
    // The keyboard on a message: Tab from the conversation itself, then Alt+Up, which is how ours gets to one.
    const seat = () => ev(`() => { const of = ${ringOf}; const a = document.activeElement, row = a?.closest('.turn, .bubble'), b = row && (row.matches('.bubble') ? row : row.querySelector('.bubble')); if (!b) return { is: a?.getAttribute('aria-label') ?? a?.tagName ?? null }; const r = b.getBoundingClientRect(); return { is: a === row ? 'a message' : a.getAttribute('aria-label'), role: b.dataset.role, box: [r.x, r.y, r.width, r.height], ring: of(b) }; }`);
    await ev(() => document.querySelector('.transcript')?.focus());
    await key('Tab', 9); await settled();
    for (const r of live) if (r.kind === 'stop') ours.set(r.id, (await seat())?.is ?? null);
    await ev(() => document.querySelector('.transcript')?.focus());
    for (let n = 0; n < 6; n++) {
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, modifiers: 1 });
      await settled();
      const at = await seat();
      for (const r of live) if (r.kind === 'message ring' && at?.role && (r.control === 'own message') === (at.role === 'user') && !ours.has(r.id)) {
        const drawn = at.ring && over(at.ring.colour, ground(await shot(at.box)));
        ours.set(r.id, drawn && { colour: drawn, width: at.ring.width, before: false, drawn: drawnRing(await shot(at.box, 5), drawn, scale) });
      }
    }
    await ev(() => document.activeElement?.blur());
    // Scrolled up, the button that goes back down.
    for (const r of live.filter((x) => x.kind === 'jump')) {
      const wheel = async (deltaY) => { await mouse('mouseMoved', 400, 300); await mouse('mouseWheel', 400, 300, { deltaX: 0, deltaY }); };
      const place = () => ev(() => { const b = document.querySelector('.jump-latest')?.getBoundingClientRect(); return b ? [b.x, b.y, b.width, b.height] : null; });
      const came = await timed(['.jump-latest', ['wheel'], false], () => wheel(-600), JUMP, async () => { await wheel(5000); await until(async () => !(await place()), 5000); });
      // The wheel scrolls in its own time: until nothing has moved for three frames.
      await ev(async () => {
        const top = () => [...document.querySelectorAll('*')].reduce((n, e) => n + e.scrollTop, 0), end = performance.now() + 3000;
        for (let was = top(), n = 0; n < 3 && performance.now() < end;) { await new Promise((ok) => requestAnimationFrame(ok)); const now = top(); n = now === was ? n + 1 : 0; was = now; }
      });
      await away();
      const box = await place();
      if (!box) continue;
      const was = ground(await shot(box));
      await mouse('mouseMoved', box[0] + box[2] / 2, box[1] + box[3] / 2); await wait(200); await settled();
      ours.set(r.id, { came, ground: [was, ground(await shot(box))], size: Math.round(box[2]) });
    }
  }
  await ev(() => window.__unwatch?.());
  await away(); // and nothing under the pointer for the rule after this one
  return ours;
}

// Two readings of the live messages are of the letters themselves: where a line breaks (one more line moves all above it up by 22), and how light thin
// grey words get. Another system than macOS has another face, so there they stop the rule after the check, as a red that says it is the machine.
const LETTERS = ['seen where the messages and the message box stand', 'seen grey words in the message box'];

export async function interactions({ check, precondition, ev, open, base, wait, until, windowFocus, page, leave }) {
  const rows = recorded();
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  await motion('no-preference'); // the recordings are the motion with none asked for (panel-curve.mjs)
  try {
    await open(`${base}/gate/${SCENE}`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('.rail button[aria-label="New Bot"]')), 15000, 'the oracle scene').catch(() => {});
    const up = await ev(() => ({ size: [innerWidth, innerHeight], newBot: !!document.querySelector('.rail button[aria-label="New Bot"]'), panel: document.querySelector('.app')?.dataset.panel }));
    precondition('the oracle scene is up at 1040x760 with the panel open', up.size[0] === 1040 && up.newBot && up.panel === 'open', up);
    const ours = await drive(rows, { page, ev, wait });
    // Not open(): it waits for the app's own page, and this one has none.
    await leave(() => page.send('Page.navigate', { url: `${base}/gate/${EMPTY}` }));
    await until(() => ev((at) => location.pathname === at && document.readyState === 'complete' && document.fonts.status === 'loaded', `/gate/${EMPTY}`), 30000, 'a page with no Shell');
    for (const [id, v] of await readSeen({ page, ev, wait }, liveMessages)) ours.set(id, v);
    const every = judge(rows, ours), letters = process.platform === 'darwin' ? [] : every.filter((x) => LETTERS.some((id) => x.startsWith(`${id}:`))), red = every.filter((x) => !letters.includes(x));
    const mouse = await ev(() => matchMedia('(hover: hover)').matches);
    const gaps = Object.keys(GAPS).length;
    // The list, with both sides, in every log: a gap is read, not taken on trust.
    for (const r of rows) if (Object.hasOwn(GAPS, r.id)) console.log(`  · gap ${r.id}: ${GAPS[r.id].why ?? GAPS[r.id]}; oracle ${JSON.stringify(r.real)}, ours ${JSON.stringify(ours.get(r.id) ?? null)}`);
    // Each red line carries both sides, so the log says what to change.
    const sides = Object.fromEntries(rows.filter((r) => red.some((x) => x.startsWith(`${r.id}:`))).map((r) => [r.id, { oracle: r.real, ours: ours.get(r.id) ?? null }]));
    check(`Under the pointer, held down, by keyboard and as it opens, every control with a recording is as the oracle's (${rows.length} recorded, ${gaps} listed as gaps); a listed gap that matches again is taken off the list`, red.length === 0, { red, sides, mouse });
    precondition("what is read from the letters themselves is judged by macOS's, which this machine does not have: that is the machine, not the app; every other row is held above", letters.length === 0, { platform: process.platform, letters, ours: Object.fromEntries(LETTERS.map((id) => [id, ours.get(id) ?? null])) });
  } finally {
    await motion('').catch(() => {});
  }
}
