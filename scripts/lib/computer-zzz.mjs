// The Computer card asleep (F4, J04): its face breathes and three z's rise from the face's top right.
// The oracle's motion is in the turn traces (sand-12vywve-B on the face, sand-6fenen-B on each z: their
// keyframes, 2400 ms, infinite, the z's at delays 0, -800 and -1600 ms, left to right), and every 1.3.0
// capture of the card shows the three z's mid-flight (11 pt, weight 600, no text of their own).
//
// Two halves:
// - zzzReds (npm run check): details.css's keyframes and times are the traces', and the z's places
//   (left 20, 24, 28 and top -7 in the face's 24 box) put each captured z where the keyframes say:
//   from its height (11 x scale) its eased progress, from that its rise, centre and opacity, and the
//   three phases a third of the run apart. Held in every 1.3.0 capture that shows them.
// - computerZzz (npm run behaviour): on /gate/oracle-turn-1040 the card runs those animations; with
//   reduced motion asked for, the same frame holds still.
import { readFileSync, readdirSync } from 'node:fs';
import { path } from './data.mjs';

export const FACE = 'sand-12vywve-B', Z = 'sand-6fenen-B';
const ZS = ['z1', 'z2', 'z3'];

/** The face's and the z's animations as the traces recorded them: {keyframes, duration, iterations},
 *  and the z's delays as seen (a set). Every trace that read the keyframes must agree. */
export function traced() {
  const out = { [FACE]: null, [Z]: null, delays: new Set(), disagree: [] };
  for (const f of readdirSync(path('traces')).filter((x) => x.endsWith('.json')).sort()) {
    for (const a of JSON.parse(readFileSync(path('traces', f), 'utf8')).animations ?? []) {
      if (a.name !== FACE && a.name !== Z) continue;
      // The older recorder (2026-11-08-create-oracle) wrote durationMs and delayMs and kept no keyframe
      // values: its z's delays count, its keyframes do not.
      const delay = a.timing?.delay ?? a.delayMs;
      if (a.name === Z && (a.timing?.duration ?? a.durationMs) === 2400 && typeof delay === 'number') out.delays.add(delay);
      if (!a.timing || !Array.isArray(a.keyframes) || Array.isArray(a.keyframes[0])) continue;
      const one = { keyframes: a.keyframes.map(norm), duration: a.timing.duration, iterations: a.timing.iterations };
      if (!out[a.name]) out[a.name] = one;
      else if (JSON.stringify(out[a.name]) !== JSON.stringify(one)) out.disagree.push(`${f} ${a.name}`);
    }
  }
  return out;
}

// One keyframe as {offset, easing, opacity?, transform?}, spaces out of the values, so the trace's
// getKeyframes() and ours read the same however each serialises.
export const norm = (k) => {
  const o = { offset: +(+k.offset).toFixed(4), easing: String(k.easing).replace(/\s+/g, '') };
  if (k.opacity !== undefined && k.opacity !== null && k.opacity !== '') o.opacity = +k.opacity;
  if (k.transform) o.transform = String(k.transform).replace(/\s+/g, '');
  return o;
};

// What details.css says: each @keyframes block as keyframes, and each rule's declarations by selector.
const blocks = (css, name) => {
  const at = css.indexOf(`@keyframes ${name} {`);
  if (at < 0) return null;
  let depth = 0, end = at;
  for (let i = css.indexOf('{', at); i < css.length; i++) { if (css[i] === '{') depth++; else if (css[i] === '}' && --depth === 0) { end = i; break; } }
  return [...css.slice(css.indexOf('{', at) + 1, end).matchAll(/([\d.]+)%\s*\{([^}]*)\}/g)].map(([, pct, body]) => ({ offset: +pct / 100, ...decls(body) }));
};
const decls = (body) => Object.fromEntries(body.split(';').map((d) => d.split(/:(.*)/s).map((x) => x?.trim())).filter(([k, v]) => k && v));
const ruleOf = (css, sel) => { const m = new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css); return m ? decls(m[1]) : null; };
const ms = (t) => (t === undefined ? null : /ms$/.test(t) ? parseFloat(t) : parseFloat(t) * 1000);
const px = (v) => (v === undefined ? null : parseFloat(v));

/** details.css read as the rule needs it. */
export function fromCss(css) {
  const anim = (sel) => {
    const a = ruleOf(css, sel)?.animation?.split(/\s+/) ?? [];
    return { name: a[0] ?? null, duration: ms(a[1]), easing: a[2] ?? null, iterations: a[3] === 'infinite' ? 'infinite' : a[3] ?? null };
  };
  const z = ruleOf(css, '.sleeper-z') ?? {};
  return {
    face: anim('.sleeper-face'), z: anim('.sleeper-z'),
    keyframes: { 'computer-breathe': blocks(css, 'computer-breathe'), 'computer-z': blocks(css, 'computer-z') },
    box: ruleOf(css, '.sleeper') ?? {},
    zLook: { top: px(z.top), size: z['font-size'], weight: z['font-weight'], lineHeight: z['line-height'], color: z.color, glyph: ruleOf(css, '.sleeper-z::before')?.content ?? null },
    places: ZS.map((k) => { const r = ruleOf(css, `.sleeper-z.${k}`) ?? {}; return { left: px(r.left), delay: ms(r['animation-delay']) }; }),
  };
}

// CSS keyframes as getKeyframes() gives them: the animation's timing function on every keyframe.
const asTraced = (kfs, easing) => (kfs ?? []).map((k) => norm({ offset: k.offset, easing, opacity: k.opacity, transform: k.transform }));

// cubic-bezier(x1, y1, x2, y2) at x, and its inverse on y (both monotone here).
const bezier = (x1, y1, x2, y2) => (x) => {
  const bx = (t) => 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3, by = (t) => 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
  let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (bx(m) < x) lo = m; else hi = m; }
  return by((lo + hi) / 2);
};
const EASE_OUT = bezier(0, 0, 0.58, 1);
const invert = (f, y) => { let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
const circ = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

/** The 1.3.0 captures' z's against the places and the z keyframes: [{state, reds}] for each capture that
 *  shows the card's three z's. A z is an absolutely placed 11 pt, 600 span in the face's 24 box. */
export function capturedReds(states, { places, top }, kf) {
  // The z keyframes as numbers: scale and rise at 0 and 1, the opacity peak's offset.
  const at = (o) => kf.find((k) => k.offset === o) ?? {};
  const tf = (t) => { const m = /translateY\((-?[\d.]+)px\)scale\(([\d.]+)\)/.exec(t ?? ''); return m ? [+m[1], +m[2]] : [NaN, NaN]; };
  const [y0, s0] = tf(at(0).transform), [y1, s1] = tf(at(1).transform);
  const peak = kf.find((k) => k.offset > 0 && k.offset < 1 && k.opacity === 1)?.offset ?? NaN;
  const opacity = (p) => (p < peak ? EASE_OUT(p / peak) : 1 - EASE_OUT((p - peak) / (1 - peak)));
  const out = [];
  for (const s of states) {
    if (s.version !== 'GrokBot 1.3.0') continue;
    const zs = s.elements.filter((e) => e.style?.['font-size'] === '11px' && e.style['font-weight'] === '600' && e.position === 'absolute');
    if (!zs.length) continue;
    const reds = [];
    const box = s.elements[zs[0].parent];
    if (zs.length !== 3 || zs.some((z) => z.parent !== box.i) || box.box[2] !== 24 || box.box[3] !== 24) { out.push({ state: s.id, reds: ['not three z spans in one 24 box'] }); continue; }
    const rows = zs.map((z) => {
      const [x, y, w, h] = z.box, scale = h / 11, u = (scale - s0) / (s1 - s0), p = invert(EASE_OUT, u);
      return { cx: x + w / 2, cy: y + h / 2, w0: w / scale, u, p, op: +(z.style.opacity ?? 1) };
    }).sort((a, b) => a.cx - b.cx);
    rows.forEach((r, i) => {
      const want = { cx: box.box[0] + places[i].left + r.w0 / 2, cy: box.box[1] + top + 5.5 + y0 + (y1 - y0) * r.u };
      if (Math.abs(r.cx - want.cx) > 0.3) reds.push(`z${i + 1} centre x ${r.cx.toFixed(2)}, the places say ${want.cx.toFixed(2)}`);
      if (Math.abs(r.cy - want.cy) > 0.3) reds.push(`z${i + 1} centre y ${r.cy.toFixed(2)}, the keyframes say ${want.cy.toFixed(2)}`);
      if (Math.abs(r.op - opacity(r.p)) > 0.06) reds.push(`z${i + 1} opacity ${r.op.toFixed(3)}, the keyframes say ${opacity(r.p).toFixed(3)}`);
    });
    // A delay of -d puts that z d/2400 of a run ahead of the first.
    for (const i of [1, 2]) {
      const want = (places[0].delay - places[i].delay) / 2400;
      if (circ(rows[i].p - rows[0].p, want) > 0.1) reds.push(`z${i + 1} is ${((rows[i].p - rows[0].p + 1) % 1).toFixed(3)} of a run ahead of z1, its delay says ${want.toFixed(3)}`);
    }
    out.push({ state: s.id, reds });
  }
  return out;
}

/** Everything wrong with details.css's Asleep motion, as named reasons ([] when it holds), and how many
 *  captures it was held to. `css` is details.css's text; `states` the fixtures' captures. */
export function zzzReds(css, states) {
  const t = traced(), c = fromCss(css), reds = [];
  if (!t[FACE] || !t[Z]) return { reds: ['no trace holds the face or z keyframes'], held: 0 };
  for (const d of t.disagree) reds.push(`traces disagree: ${d}`);
  for (const [what, ours, kf, theirs] of [['face', c.face, 'computer-breathe', t[FACE]], ['z', c.z, 'computer-z', t[Z]]]) {
    if (ours.name !== kf) reds.push(`${what}: animation ${ours.name}, want ${kf}`);
    if (ours.duration !== theirs.duration) reds.push(`${what}: ${ours.duration} ms, the traces ${theirs.duration}`);
    if (ours.iterations !== 'infinite' || theirs.iterations !== 'infinite') reds.push(`${what}: not infinite`);
    const got = asTraced(c.keyframes[kf], ours.easing);
    if (JSON.stringify(got) !== JSON.stringify(theirs.keyframes)) reds.push(`${what}: keyframes ${JSON.stringify(got)}, the traces ${JSON.stringify(theirs.keyframes)}`);
  }
  const delays = c.places.map((p) => p.delay);
  if (JSON.stringify([...t.delays].sort((a, b) => b - a)) !== JSON.stringify(delays)) reds.push(`z delays ${JSON.stringify(delays)}, the traces ${JSON.stringify([...t.delays])} (left to right: 0, -800, -1600)`);
  if (c.box.width !== '24px' || c.box.height !== '24px' || c.box.position !== 'relative') reds.push('.sleeper is not the 24 box the z\'s are placed in');
  const L = c.zLook;
  if (L.top === null || L.size !== '11px' || L.weight !== '600' || L.lineHeight !== '11px' || L.color !== 'var(--ink-54)' || L.glyph !== "'z'") reds.push(`z look ${JSON.stringify(L)}: want 11px, 600, line 11px, ink 54%, a 'z' by ::before`);
  if (c.places.some((p) => p.left === null) || reds.length) return { reds, held: 0 };
  const caps = capturedReds(states, { places: c.places, top: L.top }, t[Z].keyframes);
  for (const { state, reds: r } of caps) for (const x of r) reds.push(`${state}: ${x}`);
  if (!caps.length) reds.push('no 1.3.0 capture shows the z\'s');
  return { reds, held: caps.length };
}

// ── Behaviour: the card on the oracle scene runs the traced motion; under reduce it holds still. ──
export async function computerZzz({ check, precondition, ev, open, base, until, wait, page }) {
  const t = traced();
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const read = () => ev(() => {
    const card = document.querySelector('button.computer');
    if (!card) return null;
    const anims = card.getAnimations({ subtree: true }).map((a) => {
      const el = a.effect.target, tm = a.effect.getTiming();
      return { name: a.animationName, on: el.classList.contains('sleeper-face') ? 'face' : [...el.classList].find((c) => /^z\d$/.test(c)) ?? el.className,
        duration: tm.duration, delay: tm.delay, iterations: tm.iterations === Infinity ? 'infinite' : tm.iterations, state: a.playState, time: a.currentTime,
        keyframes: a.effect.getKeyframes().map((k) => ({ offset: k.offset, easing: k.easing, opacity: k.opacity, transform: k.transform })) };
    });
    return { word: card.querySelector('.computer-state')?.textContent ?? null, name: card.innerText.replace(/\s+/g, ' ').trim(), anims };
  });
  try {
    await motion('no-preference');
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await read())?.anims?.length > 0, 15000, 'the Computer card with its motion').catch(() => {});
    const on = await read();
    precondition('the oracle scene shows the Computer card Asleep', on?.word === 'Asleep', on);
    const face = on.anims.filter((a) => a.on === 'face'), zs = ['z1', 'z2', 'z3'].map((k) => on.anims.find((a) => a.on === k));
    const sameKf = (a, want) => JSON.stringify(a.keyframes.map(norm)) === JSON.stringify(want.keyframes);
    check(`asleep, the face breathes as the traces' ${FACE}: ${t[FACE].duration} ms, infinite, opacity 0.85 -> 1 -> 0.85 and scale 1 -> 1.04 -> 1, running`,
      face.length === 1 && face[0].duration === t[FACE].duration && face[0].iterations === 'infinite' && face[0].state === 'running' && sameKf(face[0], t[FACE]), { face });
    check(`asleep, three z's rise as the traces' ${Z}: ${t[Z].duration} ms, infinite, at delays 0, -800 and -1600 left to right, running`,
      zs.every((z, i) => z && z.duration === t[Z].duration && z.iterations === 'infinite' && z.delay === [0, -800, -1600][i] && z.state === 'running' && sameKf(z, t[Z])), { zs });
    check("the z's are drawn, not said: the card still reads Bot's computer, Asleep (control: no z in its text)", on.name === "Bot's computer Asleep", { name: on.name });
    // Reduced motion: every one of those animations is paused, and its frame does not move.
    await motion('reduce');
    await wait(100);
    const a = await read();
    await wait(400);
    const b = await read();
    const still = a?.anims?.length === 4 && a.anims.every((x, i) => x.state === 'paused' && b.anims[i]?.time === x.time);
    check('with reduced motion asked for, the face and the z\'s hold one still frame (control: the same four animations, paused, their time unchanged over 400 ms)', still, { before: a?.anims?.map((x) => [x.on, x.state, x.time]), after: b?.anims?.map((x) => [x.on, x.state, x.time]) });
  } finally {
    await motion('').catch(() => {});
  }
}
