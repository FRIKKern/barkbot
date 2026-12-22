// What a person feels on a control, held to what is recorded of the oracle: the hover look, the tooltip, the
// fade. Gate A scores a hover state by the named controls it lists, and only their box, ground, ink and type, so
// a hover that paints a background-image (Share, Close) passed 1/1 on ours with no hover look at all. Here the
// hovered control is read twice on each side, at rest and under the pointer, by one instrument
// (oracle/collect.mjs), and its own style under the pointer must be the oracle's.
//
// The table is built from the recordings, never written by hand. 1.11.1 where it has a value, 1.3.0 for the rest:
//   fixtures/oracle-1.11.1/interactions.json   read from pictures: the ground at rest and under the pointer, how long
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
import { readdirSync } from 'node:fs';
import { path, readJSON, readState } from './data.mjs';
import { controls } from './controls.mjs';
import { collect } from '../oracle/collect.mjs';
import { hints } from './hints.mjs';

export const REST = 'oracle-turn-1040';
// Ours: the same scene, with the line the second tile's chat preview reads in its capture (gate/scenes.ts).
export const SCENE = 'oracle-hover-bot-tile-2';
export const KNOWN = {
  'icon Start voice chat': 'both the wave and the send arrow are drawn, one over the other: .swap has no style',
  'ground Share': 'no hover look',
  'lights Hide': 'no hover look',
  'lights Picture tile': 'no hover look',
  'lights Panel edge': 'a line brighter than the one there',
  'ground Close': 'no hover look',
  'ground View conversation details': 'no hover look',
  'ground Start voice chat': '219 under the pointer, 213 there',
  'tip Share': 'a tooltip there is not on the oracle',
  'ink Create a routine': 'the clock does not light up',
  'upright Bot tile': 'the face stays tilted',
  'upright Edit Bot avatar': 'the face stays tilted',
  'actions bot message': 'Copy and Quote as words under the bubble',
  'actions own message': 'Copy as a word under the bubble',
  'ring Bot tile': 'a pale browser ring, not the blue one',
  'ring New Bot': 'a pale browser ring, not the blue one',
  'ring Connect apps': 'a pale browser ring, not the blue one',
  'ring Open account menu': 'a pale browser ring, not the blue one',
  'ring View conversation details': 'a pale browser ring, not the blue one',
  'ring Share': 'a pale browser ring, not the blue one',
  'fade Cancel': 'changes at once',
  'fade Create': 'changes at once',
  'fade Composer icon': 'changes at once',
};
const LIGHTS = { Hide: 'aside.details .section-hide', 'Picture tile': '.transcript button[aria-label^="Open image"]', 'Panel edge': 'aside.details .details-edge' };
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

// A colour laid over what is under it, down to the first solid ground: what is drawn, as a picture reads it.
const rgba = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c ?? ''); return m ? [m[1], m[2], m[3], m[4] ?? 1].map(Number) : null; };
export function ground(state, name, nth = 0) {
  const layers = [];
  for (let e = find(state, name, nth); e; e = state.elements[e.parent]) {
    const flat = /^linear-gradient\((rgba?\([^)]*\)), \1\)$/.exec(e.style['background-image'] ?? '')?.[1]; // one colour as a gradient
    for (const c of [flat, e.style['background-color']]) if (rgba(c)?.[3]) layers.push(rgba(c));
    if (layers.at(-1)?.[3] === 1) break;
  }
  if (!layers.length) return null;
  return layers.reduceRight((under, [r, g, b, a]) => [r, g, b].map((v, i) => v * a + (under?.[i] ?? rgba(state.page)?.[i] ?? 0) * (1 - a)), null).map(Math.round);
}

/** The tooltip or chat preview on screen: its words (a preview's are the bot's, so none), its box from its control's
 *  corner, and its paint. */
export function tip(state, name, nth = 0) {
  const els = state.elements;
  const e = els.find((x) => x.role === 'tooltip' || / chat preview$/.test(x.label ?? ''));
  if (!e) return null;
  const words = e.role === 'tooltip' ? [e, ...inside(els, e)].map((x) => x.text ?? '').join(' ').replace(/\s+/g, ' ').trim() : 'chat preview';
  const { 'background-color': ground, color, 'border-radius': radius } = paint(e);
  const c = name ? find(state, name, nth)?.box : null;
  return { words, box: c ? [e.box[0] - c[0], e.box[1] - c[1], e.box[2], e.box[3]].map((v) => Math.round(v * 10) / 10) : e.box, ground, color, radius, type: [e.style['font-size'], e.style['line-height']].join('/') };
}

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
  const rest = readState(`${REST}.json`);
  const rows = [];
  const files = readdirSync(path('fixtures', 'states')).filter((f) => /^oracle-(hover|focus)-.*\.json$/.test(f)).sort();
  let away = null;
  for (const f of files) {
    const s = readState(f);
    const { over: control, nth = 0 } = s.pointer;
    const file = `fixtures/states/${f}`, at = { control, nth, file };
    const real = change(rest, s, control, nth);
    if (!real) throw new Error(`${f}: no control "${control}" #${nth} in it and in ${REST}`);
    if (s.focus) { rows.push({ id: `focus ${control}`, kind: 'focus', ...at, real }); continue; }
    away ??= { file, colour: composerBorder(s) };
    // 1.11.1 has the ground; the ink over it is 1.3.0's.
    if (now.ground.some((g) => g.control === control)) rows.push({ id: `ink ${control}`, kind: 'ink', ...at, real: inkOnly(real) });
    else rows.push({ id: `hover ${control}`, kind: 'hover', ...at, real });
    rows.push({ id: `tip ${control}`, kind: 'tip', ...at, real: tip(s, control, nth) });
    // The buttons that are an icon and nothing else (a tile and the computer card hold art, a row has words).
    const drawn = icons(rest, control, nth), only = find(rest, control, nth);
    if (drawn.length && only.box[2] <= 36 && only.tag === 'button') rows.push({ id: `icon ${control}`, kind: 'icon', ...at, file: `fixtures/states/${REST}.json`, real: drawn });
  }
  rows.push({ id: 'focus Prompt', kind: 'composer', control: 'Prompt', nth: 0, file: `fixtures/states/${REST}.json`, real: { away: away?.colour ?? null, focused: composerBorder(rest) } });

  const more = (kind, list, real) => list.forEach(({ control, nth = 0, ...x }) => rows.push({ id: `${kind} ${control}`, kind, control, nth, file: newest, real: real(x) }));
  more('ground', now.ground, ({ rest: a, hover: b }) => ({ rest: a, hover: b, within: now.tolerance.colour }));
  more('lights', now.lights, ({ line }) => (line === undefined ? { lights: true } : { lights: true, line, within: now.tolerance.colour }));
  more('tip after', now.tipAfterMs, ({ ms }) => ({ ms, within: now.tolerance.ms }));
  more('upright', now.faceTurnsUpright, () => true);
  more('ring', now.ring.controls, () => ({ colour: now.ring.colour, width: now.ring.width, within: now.tolerance.colour }));
  more('press', now.pressChangesNothing, () => 'nothing changes');
  more('opens', now.opensWithNoMotion, () => 'no motion');
  if (now.pillWidensWhenPanelClosed) more('widens', [{ control: 'View conversation details' }], () => true);
  more('actions', now.messageActions.map((m) => ({ control: m.message === 'user' ? 'own message' : 'bot message', ...m })), ({ message, side, centres, size }) => ({ message, side, centres, size }));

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
  return rows;
}

/** In the page: an element's own transitions, as fades() takes them (none: []). */
export function transitionsOf(el) {
  const cs = getComputedStyle(el);
  const list = (v) => v.split(/, (?![^(]*\))/); // commas inside cubic-bezier(...) stay
  const d = list(cs.transitionDuration), e = list(cs.transitionTimingFunction);
  return list(cs.transitionProperty).map((property, i) => ({ property, ms: Math.round(parseFloat(d[i % d.length]) * 1000), easing: e[i % e.length] })).filter((t) => t.ms > 0);
}

const HOLDS = {
  tip: sameTip,
  icon: sameIcons,
  fade: (real, ours) => sameFades(real, ours ?? []),
  hover: sameChange, focus: sameChange,
  ink: (real, ours) => !!ours && real.colour === ours.colour && real.appears === ours.appears && JSON.stringify(real.parts) === JSON.stringify(ours.parts),
  composer: (real, ours) => !!ours && real.away !== null && real.focused !== null && ours.away === real.away && ours.focused === real.focused,
  ground: (real, ours) => !!ours && ['rest', 'hover'].every((k) => ours[k]?.every((v) => Math.abs(v - real[k]) <= real.within)),
  lights: (real, ours) => !!ours && ours.lights === real.lights && (real.line === undefined || (ours.line !== null && Math.abs(ours.line - real.line) <= real.within)),
  // No sooner than recorded; later only by what a slow runner adds.
  'tip after': (real, ours) => typeof ours === 'number' && ours >= real.ms - real.within && ours <= 1000,
  ring: (real, ours) => !!ours && !!ours.colour && ours.colour.every((v, i) => Math.abs(v - real.colour[i]) <= real.within) && Math.abs(ours.width - real.width) <= 0.5,
  actions: (real, ours) => !!ours && ours.centres.length === real.centres.length && ours.below.every((v) => Math.abs(v) <= 2) && real.centres.every((c, i) => Math.abs(c - ours.centres[i]) <= 2) && ours.sizes.every((v) => Math.abs(v - real.size) <= 1),
};
/** Whether a row holds, given what ours showed. The rest (press, opens, upright, widens) say one word each. */
export const holds = (row, ours) => (HOLDS[row.kind] ? HOLDS[row.kind](row.real, ours) : ours !== undefined && ours !== null && ours === row.real);

/** The verdict on the whole table: what is red, and why. `known` names the gaps that are allowed today. */
export function judge(rows, ours, known = KNOWN) {
  if (!rows.length) return ['the table is empty: nothing recorded was compared'];
  const out = [];
  for (const r of rows) {
    const same = holds(r, ours.get(r.id));
    if (!same && !Object.hasOwn(known, r.id)) out.push(`${r.id}: ours differs from ${r.file}`);
    if (same && Object.hasOwn(known, r.id)) out.push(`${r.id}: matches now, take it off the list (KNOWN)`);
  }
  for (const id of Object.keys(known)) if (!rows.some((r) => r.id === id)) out.push(`${id}: listed as a gap, but nothing by that name is recorded`);
  return out;
}

/** The open scene's Shell again, with a live conversation of two made-up messages in it: a message's actions are drawn
 *  on the live page only, never in a gate scene. (The dev server's own React, by the address the app's module has.) */
export async function liveMessages({ ev, wait }) {
  await ev(async () => {
    const [src, { Shell }, { Transcript }, { oracle }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import('/src/components/Shell.tsx'), await import('/src/components/Transcript.tsx'), await import('/src/gate/scenes/oracle.ts')];
    const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
    const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client');
    const at = '2026-12-22T04:00:00.000Z';
    const bubbles = [{ key: 'm1', role: 'user', text: 'Name the colour of each square in one line.', at }, { key: 'm2', role: 'assistant', text: 'Red, green, blue, yellow, purple.', at }];
    document.body.innerHTML = '<div id="live"></div>';
    createRoot(document.getElementById('live')).render(jsxDEV(Shell, { scene: oracle, transcript: jsxDEV(Transcript, { bot: 'Oracle', startedAt: null, bubbles, working: null, error: null, of: { botId: 'Oracle', hostId: 'host' }, place: 'live' }) }));
  });
  await wait(600);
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
  const read = () => ev(collect);
  const AWAY = [1032, 752]; // where the captures parked the pointer
  const away = async () => { await mouse('mouseMoved', ...AWAY); await settled(); };
  const middle = (e) => [e.box[0] + e.box[2] / 2, e.box[1] + e.box[3] / 2];

  await ev(() => document.activeElement?.blur());
  await away();
  const rest = await read();
  for (const r of rows) if (r.kind === 'icon') ours.set(r.id, icons(rest, r.control, r.nth));
  // One rest under the pointer for each control: all its rows are read in it, the press last.
  const POINTER = ['hover', 'ink', 'tip', 'ground', 'tip after', 'upright', 'press'];
  const pointed = new Map();
  for (const r of rows) if (POINTER.includes(r.kind)) { const k = `${r.control} ${r.nth}`; pointed.set(k, { control: r.control, nth: r.nth, rows: [...(pointed.get(k)?.rows ?? []), r] }); }
  // The turned parts of what is under the point, and when a tooltip or preview first shows after the pointer lands.
  const turned = (at) => ev(([x, y]) => [...(document.elementFromPoint(x, y)?.closest('button, input')?.querySelectorAll('*') ?? [])].filter((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.abs(Math.atan2(m.b, m.a)) > 0.02; }).length, at);
  const timeTip = () => ev(() => {
    const t = window.__tip = { at: null, ms: null };
    document.addEventListener('mouseover', () => {
      t.at = performance.now();
      const step = () => { if (document.querySelector('[role=tooltip], .preview')) t.ms = Math.round(performance.now() - t.at); else if (performance.now() - t.at < 1500) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }, { capture: true, once: true });
  });
  for (const { control, nth, rows: mine } of pointed.values()) {
    const e = find(rest, control, nth);
    if (!e) continue; // not on the page: no reading, so its rows differ
    const of = (kind) => mine.find((r) => r.kind === kind);
    const at = middle(e), before = of('upright') ? await turned(at) : 0;
    await timeTip();
    await mouse('mouseMoved', ...at);
    await settled();
    let now = await read();
    // A recorded tooltip may come after a delay: give it a second.
    for (let n = 0; of('tip')?.real && !tip(now) && n < 10; n++) { await wait(100); now = await read(); }
    const c = change(rest, now, control, nth);
    if (of('hover')) ours.set(of('hover').id, c);
    if (of('ink')) ours.set(of('ink').id, inkOnly(c));
    if (of('tip')) ours.set(of('tip').id, tip(now, control, nth));
    if (of('ground')) ours.set(of('ground').id, { rest: ground(rest, control, nth), hover: ground(now, control, nth) });
    if (of('tip after')) ours.set(of('tip after').id, await ev(() => window.__tip.ms));
    if (of('upright')) ours.set(of('upright').id, before > 0 && (await turned(at)) === 0);
    if (of('press')) {
      await mouse('mousePressed', ...at, { button: 'left', clickCount: 1 });
      await wait(120); await settled();
      const held = change(now, await read(), control, nth);
      ours.set(of('press').id, held && !Object.keys(held.own).length && !held.parts.length && !held.appears ? 'nothing changes' : held);
      // Off and up, so nothing is pressed.
      await mouse('mouseMoved', ...AWAY, { button: 'left', buttons: 1 });
      await mouse('mouseReleased', ...AWAY, { button: 'left', clickCount: 1 });
      await ev(() => document.activeElement?.blur());
    }
    await away();
  }
  // What lights up with no ground to read by name: a word, a picture, the panel's edge (its line is a pseudo-element).
  for (const r of rows.filter((x) => x.kind === 'lights')) {
    const look = () => ev((q) => {
      const e = document.querySelector(q);
      if (!e) return null;
      const b = e.getBoundingClientRect(), of = (cs) => ['color', 'background-color', 'background-image', 'filter', 'opacity'].map((k) => cs.getPropertyValue(k)).join(' ');
      return { at: [b.x + b.width / 2, b.y + b.height / 2], look: [e, ...e.querySelectorAll('*')].map((x) => of(getComputedStyle(x))).concat(['::before', '::after'].map((p) => of(getComputedStyle(e, p)))).join('|'), line: getComputedStyle(e, '::after').backgroundColor };
    }, LIGHTS[r.control]);
    const was = await look();
    if (!was) continue;
    await mouse('mouseMoved', ...was.at); await settled();
    const is = await look(), [red, , , a] = rgba(is.line) ?? [0, 0, 0, 0];
    ours.set(r.id, { lights: is.look !== was.look, ...(r.real.line === undefined ? {} : { line: Math.round(red * a + (rgba(rest.page)?.[0] ?? 0) * (1 - a)) }) });
    await away();
  }
  const key = async (k, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: vk }); };
  // The keyboard's ring: Tab from the first tile until every control in the table has had it. From where the last
  // press was, Tab would walk off the page's end and leave the window's own focus changed for the rules after this one.
  const rings = rows.filter((r) => r.kind === 'ring').map((r) => [r, find(rest, r.control, r.nth)]).filter(([, e]) => e);
  await ev(() => { const first = document.querySelector('button'); first?.focus(); first?.blur(); });
  for (let n = 0; n < 25 && rings.some(([r]) => !ours.has(r.id)); n++) {
    await key('Tab', 9); await settled();
    const on = await ev(() => {
      const a = document.activeElement; if (!a || a === document.body) return null;
      const r = a.getBoundingClientRect(), cs = getComputedStyle(a), drawn = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const shadow = /(rgba?\([^)]*\)) 0px 0px 0px ([\d.]+)px/.exec(cs.boxShadow);
      return { box: [r.x, r.y, r.width, r.height], colour: drawn ? cs.outlineColor : shadow?.[1], width: drawn ? parseFloat(cs.outlineWidth) : Number(shadow?.[2] ?? 0) };
    });
    const hit = on && rings.find(([, e]) => near(e.box, on.box));
    if (hit) ours.set(hit[0].id, { colour: rgba(on.colour)?.slice(0, 3) ?? null, width: on.width });
  }
  await ev(() => document.activeElement?.blur());
  // What opens, frame by frame: any animation in it, or a first frame that is not the last.
  for (const r of rows.filter((x) => x.kind === 'opens')) {
    const e = find(rest, r.control, r.nth);
    if (!e) continue;
    await ev(() => {
      const w = window.__opens = { looks: [], moves: [] };
      document.addEventListener('click', () => {
        const t0 = performance.now();
        const step = () => {
          const el = document.querySelector('.overlay [role=dialog], .overlay [role=menu], .overlay [role=listbox]');
          if (el) {
            const b = el.getBoundingClientRect(), v = [b.x, b.y, b.width, b.height, getComputedStyle(el).opacity].join(' ');
            if (w.looks.at(-1) !== v) w.looks.push(v);
            for (const a of el.closest('.overlay').getAnimations({ subtree: true })) if (a.effect.getTiming().iterations !== Infinity) w.moves.push(a.transitionProperty ?? a.animationName);
          }
          if (performance.now() - t0 < 350) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }, { capture: true, once: true });
    });
    await click(...middle(e)); await wait(400);
    const w = await ev(() => window.__opens);
    ours.set(r.id, w.looks.length === 1 && !w.moves.length ? 'no motion' : { looks: w.looks.length, moves: [...new Set(w.moves)] });
    await key('Escape', 27); await settled(); await ev(() => document.activeElement?.blur()); await away();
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
  // A message's actions, the last thing read (the page is another one after it): their middles from the bubble's edge.
  const acts = rows.filter((x) => x.kind === 'actions');
  if (acts.length) {
    await liveMessages({ ev, wait });
    for (const r of acts) {
      const at = await ev((role) => { const b = [...document.querySelectorAll(`.bubble[data-role=${role}]`)].at(-1)?.getBoundingClientRect(); return b ? [b.x + b.width / 2, b.y + b.height / 2] : null; }, r.real.message);
      if (!at) continue;
      await mouse('mouseMoved', ...at); await wait(200); await settled();
      ours.set(r.id, await ev(([role, side]) => {
        const b = [...document.querySelectorAll(`.bubble[data-role=${role}]`)].at(-1), box = b.getBoundingClientRect();
        const on = [...(b.closest('.turn') ?? b.parentElement).querySelectorAll('button')].filter((x) => !b.contains(x) && x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((x) => x.getBoundingClientRect());
        return { centres: on.map((x) => Math.round(x.x + x.width / 2 - box[side])), below: on.map((x) => Math.round(x.y + x.height / 2 - box.y - box.height / 2)), sizes: on.flatMap((x) => [Math.round(x.width), Math.round(x.height)]) };
      }, [r.real.message, r.real.side]));
    }
  }
  return ours;
}

export async function interactions({ check, precondition, ev, open, base, wait, until, windowFocus, page }) {
  const rows = recorded();
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  await motion('no-preference'); // the recordings are the motion with none asked for (panel-curve.mjs)
  try {
    await open(`${base}/gate/${SCENE}`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('.rail button[aria-label="New Bot"]')), 15000, 'the oracle scene').catch(() => {});
    const up = await ev(() => ({ size: [innerWidth, innerHeight], newBot: !!document.querySelector('.rail button[aria-label="New Bot"]'), panel: document.querySelector('.app')?.dataset.panel }));
    precondition('the oracle scene is up at 1040x760 with the panel open', up.size[0] === 1040 && up.newBot && up.panel === 'open', up);
    const ours = await drive(rows, { page, ev, wait });
    const red = judge(rows, ours);
    const gaps = Object.keys(KNOWN).length;
    // Each red line carries both sides, so the log says what to change.
    const sides = Object.fromEntries(rows.filter((r) => red.some((x) => x.startsWith(`${r.id}:`))).map((r) => [r.id, { oracle: r.real, ours: ours.get(r.id) ?? null }]));
    check(`Under the pointer, held down, by keyboard and as it opens, every control with a recording is as the oracle's (${rows.length} recorded, ${gaps} listed as gaps); a listed gap that matches again is taken off the list`, red.length === 0, { red, sides });
    await hints({ check, precondition, ev, open, url: `${base}/gate/${SCENE}`, wait, until, windowFocus, page, motion });
  } finally {
    await motion('').catch(() => {});
  }
}
