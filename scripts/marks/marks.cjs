// The Barkbot mark source: the «Linjetegning» engine, copied from the Barkbot mark study (round 2).
// Only change from the study: it loads ./art.cjs, since this repo's .js files are ES modules.
// Linjetegning engine: composes the line art in art.js into the four states, as stitch-grid SVG.
// Shape moves only in whole 2 px stitches (frames swapped by opacity, step-end; offsets by translate);
// only light (opacity) moves smoothly. Works in the browser (globals) and in node (module.exports).
'use strict'
;(function () {
const ART = typeof module !== 'undefined' ? require('./art.cjs').ART : window.ART
const CELL = 2
const G = () => new Map()
const put = (g, x, y, k) => g.set(x + ',' + y, [x, y, k])
const get = (g, x, y) => g.get(x + ',' + y)
const del = (g, x, y) => g.delete(x + ',' + y)
const rect = (g, x, y, w, h, k) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, k) }
const merge = (...gs) => { const m = G(); for (const g of gs) for (const [key, v] of g) m.set(key, v); return m }
const shift = (g, dx, dy) => { const m = G(); for (const [, [x, y, k]] of g) put(m, x + dx, y + dy, k); return m }
// char -> class: line, eye slot, nose, rose, forced fill, shine
const CH = {'#': 'a', E: 'E', n: 'n', r: 'r', ':': 'F', h: 'h', i: 'i', e: 'e'}
function draw(g, rows, ox = 0, oy = 0) {
  rows.forEach((r, j) => [...r].forEach((c, i) => {
    if (c === 'x') del(g, ox + i, oy + j)
    else if (CH[c]) put(g, ox + i, oy + j, CH[c])
  }))
}

// Fill: every empty cell the outside can't reach (4-connected) gets the light fill.
function fill(g) {
  if (!g.size) return g
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [, [x, y]] of g) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  x0--; y0--; x1++; y1++
  const out = new Set(), st = [[x0, y0]]
  while (st.length) {
    const [x, y] = st.pop(), key = x + ',' + y
    if (x < x0 || y < y0 || x > x1 || y > y1 || out.has(key) || g.has(key)) continue
    out.add(key); st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const key = x + ',' + y; if (!out.has(key) && !g.has(key)) put(g, x, y, 'f') }
  return g
}

// Eyes: the 'E' cells form two boxes (left and right). Modes redraw them.
function eyes(g, N, mode = 'open', look = [0, 0]) {
  const cells = [...g.values()].filter(([, , k]) => k === 'E')
  for (const [x, y] of cells) del(g, x, y)
  if (mode === 'none') return g
  // Split into two eyes at the widest gap between occupied columns.
  const cols = [...new Set(cells.map(c => c[0]))].sort((p, q) => p - q)
  let cut = N / 2, gap = -1
  for (let i = 1; i < cols.length; i++) if (cols[i] - cols[i - 1] > gap) { gap = cols[i] - cols[i - 1]; cut = cols[i] }
  const sides = [cells.filter(([x]) => x < cut), cells.filter(([x]) => x >= cut)]
  sides.forEach((cs, side) => {
    if (!cs.length) return
    const xs = cs.map(c => c[0]), ys = cs.map(c => c[1])
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x + 1, h = Math.max(...ys) - y + 1
    const free = (X, Y) => { const c = get(g, X, Y); return !c || c[2] === 'f' }
    const P = (X, Y, k) => { if (free(X, Y)) put(g, X, Y, k) }
    const [lx, ly] = look
    if (mode === 'open') rect(g, x, y, w, h, 'e')
    if (mode === 'focus') { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i + lx, y + j + ly, 'e') }
    if (mode === 'wide') {
      rect(g, x, y, w, h, 'e')
      for (let i = 0; i < w; i++) P(x + i, y - 1, 'e')
      if (w >= 2) put(g, x, y - 1, 'h')
    }
    if (mode === 'closed') {
      const b = y + h - 1
      if (w >= 2) { for (let i = 0; i < w; i++) put(g, x + i, b, 'e'); P(side ? x + w : x - 1, b - 1, 'e') }
      else { put(g, x, b, 'e'); P(side ? x + 1 : x - 1, b, 'e') }
    }
    if (mode === 'blink') { const m = y + Math.floor(h / 2); for (let i = 0; i < w; i++) put(g, x + i, m, 'e'); if (w === 1) P(side ? x - 1 : x + 1, m, 'e') }
  })
  return g
}

// One composed frame: base, then parts (by frame index), then eyes, then fill.
function frame(S, N, o = {}) {
  const g = G(); draw(g, S.base)
  for (const [name, i] of Object.entries(o.parts || {})) { const p = S.parts[name]; if (p && p.f[i]) draw(g, p.f[i], p.x, p.y) }
  eyes(g, N, o.eyes || 'open', o.look)
  return fill(g)
}
// Away: the outline as a dashed line (every other stitch), no fill; eyes stay as faint dots.
function ghost(g) {
  const m = G()
  for (const [, [x, y, k]] of g) {
    if (k === 'a' && (x + y) % 2 === 0) put(m, x, y, 'o')
    if (k === 'e' || k === 'n') put(m, x, y, 'o')
  }
  return m
}

function paths(g, ox, oy, pad) {
  const by = {}
  for (const [, [x, y, k]] of g) (by[k] ||= []).push(`M${(x + ox) * CELL + pad} ${(y + oy) * CELL + pad}h${CELL}v${CELL}h-${CELL}z`)
  const order = ['f', 'F', 'a', 'i', 'r', 'e', 'n', 'h', 'o', 'm', 'k', 'w']
  return Object.entries(by).sort((p, q) => order.indexOf(p[0]) - order.indexOf(q[0])).map(([k, d]) => `<path class="c-${k}" d="${d.join('')}"/>`).join('')
}

const KF = new Map()
const kf = body => { if (!KF.has(body)) KF.set(body, 'k' + KF.size); return KF.get(body) }
const pc = x => +(x * 100).toFixed(3) + '%'

// A track: frames (a flipbook swapped by opacity), slots (which frame, how long, whole-stitch offset),
// an optional smooth light (fx: opacity only), and what the still frame shows.
function trackHTML(tr, ox, oy, pad) {
  const slots = tr.slots || [{f: 0, d: 1}]
  const T = +slots.reduce((s, x) => s + x.d, 0).toFixed(3)
  const delay = tr.delay ? `-${tr.delay}s` : '0s'
  const tf = s => `translate(${(s.dx || 0) * CELL}px,${(s.dy || 0) * CELL}px)`
  const stillSlot = slots[tr.stillSlot ?? 0]
  let mv = `--st:${tf(tr.stillOffset || stillSlot)};`
  if (slots.length > 1 && slots.some(s => s.dx || s.dy)) {
    let acc = 0, b = ''
    for (const s of slots) { b += `${pc(acc / T)}{transform:${tf(s)}}`; acc += s.d }
    b += `100%{transform:${tf(slots[0])}}`
    mv += `animation:${kf(b)} ${T}s step-end ${delay} infinite;`
  }
  let inner = ''
  const stillF = tr.still ?? stillSlot.f
  tr.frames.forEach((g, i) => {
    let st = ''
    if (tr.frames.length > 1) {
      let acc = 0, b = ''
      for (const s of slots) { b += `${pc(acc / T)}{opacity:${s.f === i ? 1 : 0}}`; acc += s.d }
      b += `100%{opacity:${slots[0].f === i ? 1 : 0}}`
      st = ` style="animation:${kf(b)} ${T}s step-end ${delay} infinite"`
    }
    inner += `<g class="fr"${i === stillF ? ' data-still' : ''}${st}>${paths(g, ox, oy, pad)}</g>`
  })
  const fx = tr.fx ? `animation:${kf(tr.fx[0])} ${tr.fx[1]}s ${tr.fx[2] || 'ease-in-out'} ${tr.fxDelay != null ? `-${tr.fxDelay}s` : delay} infinite;` : ''
  return `<g class="fx" style="--so:${tr.so ?? 1};${fx}"><g class="mv" style="${mv}">${inner}</g></g>`
}

// ------------------------------------------------------------------ shared tracks
// The small z (only the 10 and 12 stitch marks use it) is 3 wide and 4 tall: a 3 x 3 one has no room for its
// diagonal and reads as an I. At 16 stitches both z's are 4 x 4, the second fainter, so each reads as a z.
const ZB = {4: ['####', '..#.', '.#..', '####'], 3: ['###', '.#.', '#..', '###']}
function zTrack(x, y, size, {T = 4.6, rise = 3, delay = 0, stillSlot = 1, so = 1} = {}) {
  const g = G(); ZB[size].forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') put(g, x + i, y + j, 'm') }))
  const slots = []
  for (let i = 0; i <= rise; i++) slots.push({f: 0, d: +(T / (rise + 1)).toFixed(3), dx: Math.floor(i / 2), dy: -i})
  return {frames: [g], slots, stillSlot, so, delay, fx: ['0%{opacity:0}14%{opacity:1}62%{opacity:1}100%{opacity:0}', T, 'ease-in-out']}
}
// Two z's that rise beside the head, top right. The second starts one stitch clear of the first, which drifts a
// stitch right as it rises, so the two never overlap. It is the same size at 16 stitches, and fainter.
const zs = (N, x, y, T = 4.6) => [
  zTrack(x, y, N >= 16 ? 4 : 3, {T, rise: N >= 16 ? 3 : 2, stillSlot: 0, so: 1}),
  zTrack(x + (N >= 16 ? 5 : 4), y - (N >= 16 ? 3 : 2), N >= 16 ? 4 : 3, {T, rise: N >= 16 ? 3 : 2, delay: T / 2, stillSlot: 1, so: .55}),
]
// The «venter på deg» badge: an amber core inside an ink ring (a shape, not only a colour), top right,
// partly outside the box. It pulses in light only.
function badge(N, x, y) {
  const g = G(), s = N >= 16 ? 6 : 4
  rect(g, x, y, s, s, 'k')
  for (const [cx, cy] of [[x, y], [x + s - 1, y], [x, y + s - 1], [x + s - 1, y + s - 1]]) del(g, cx, cy)
  rect(g, x + 1, y + 1, s - 2, s - 2, 'w')
  if (s === 6) for (const [cx, cy] of [[x + 1, y + 1], [x + 4, y + 1], [x + 1, y + 4], [x + 4, y + 4]]) put(g, cx, cy, 'k')
  return {frames: [g], fx: ['0%{opacity:1}55%{opacity:1}75%{opacity:.35}100%{opacity:1}', 1.6]}
}

// ------------------------------------------------------------------ the animals
// Each: name, line, a draw(state, N) that returns tracks, the z and badge anchors.
const A = {}
const F = (key, N, o) => frame(ART[key][N], N, o)
const knock = (f0, f1, {pre = 1.0, post = .9} = {}) => [
  {f: f0, d: pre}, {f: f1, d: .14, dy: -1}, {f: f0, d: .16}, {f: f1, d: .14, dy: -1}, {f: f0, d: post}, {f: 2, d: .12}, {f: f0, d: .5},
]
const anchor = (N, {zx = 0, zy = 0, bx = 0, by = 0} = {}) => ({
  z: [N - (N >= 16 ? 5 : 3) + zx, (N >= 16 ? -1 : -1) + zy],
  b: [N - (N >= 16 ? 4 : 3) + bx, (N >= 16 ? -2 : -2) + by],
})

function dog(key, {flick, ears} = {}) {
  return (state, N) => {
    const S = ART[key][N], {z, b} = anchor(N, S.anchor)
    const has = p => S.parts[p]
    if (state === 'asleep') return [
      {frames: [F(key, N, {eyes: 'closed'})], slots: [{f: 0, d: 2.4}, {f: 0, d: 2.2, dy: 1}]},
      ...zs(N, z[0], z[1]),
    ]
    if (state === 'working') {
      // Panting while trotting: the tongue goes in and out, the head bobs a stitch, eyes on the work.
      const fr = [
        F(key, N, {eyes: 'focus', look: [1, 0], parts: {tongue: 1}}),
        F(key, N, {eyes: 'focus', look: [1, 0], parts: {tongue: 2, ...(ears && has(ears) ? {[ears]: 0} : {}), ...(flick && has(flick) ? {[flick]: 0} : {})}}),
        F(key, N, {eyes: 'focus', look: [-1, 0], parts: {tongue: 1}}),
        F(key, N, {eyes: 'blink', parts: {tongue: 1}}),
      ]
      return [{frames: fr, still: 1, slots: [
        {f: 0, d: .16}, {f: 1, d: .16, dy: -1}, {f: 0, d: .16}, {f: 1, d: .16, dy: -1}, {f: 0, d: .16}, {f: 1, d: .16, dy: -1},
        {f: 0, d: .2}, {f: 2, d: .36}, {f: 0, d: .16}, {f: 1, d: .16, dy: -1}, {f: 0, d: .16}, {f: 1, d: .16, dy: -1}, {f: 3, d: .1}, {f: 0, d: .2},
      ]}]
    }
    if (state === 'waiting') {
      const fr = [F(key, N, {eyes: 'wide', parts: {tongue: 1}}), F(key, N, {eyes: 'wide', parts: {tongue: 2}}), F(key, N, {eyes: 'blink', parts: {tongue: 1}})]
      return [{frames: fr, slots: knock(0, 1)}, badge(N, b[0], b[1])]
    }
    return [{frames: [ghost(F(key, N, {eyes: 'open'}))], fx: ['0%{opacity:.6}50%{opacity:1}100%{opacity:.6}', 7], so: .85}]
  }
}
A.lab = {name: 'Labrador', line: 'Hengeører og bred snute. Når den jobber, pesker den og traver med tunga ute; venter, så ser den opp på deg med store øyne.', draw: dog('lab', {ears: 'earsUp'})}
A.corgi = {name: 'Corgi', line: 'Store, stående ører. Når den jobber, vipper det ene øret og den hopper lett; tunga avslører at det er en hund og ikke en katt.', draw: dog('corgi', {flick: 'flick'})}
A.pug = {name: 'Mops', line: 'Rundt hode, flat snute i en egen ring og små brettede ører. Når den jobber, rister den på hodet og fniser med tunga.', draw: (state, N) => {
  const key = 'pug', S = ART[key][N], {z, b} = anchor(N, S.anchor)
  if (state === 'working') {
    const fr = [F(key, N, {eyes: 'focus', parts: {tongue: 1}}), F(key, N, {eyes: 'focus', parts: {tongue: 2}}), F(key, N, {eyes: 'blink', parts: {tongue: 0}})]
    return [{frames: fr, still: 1, slots: [
      {f: 0, d: .3}, {f: 0, d: .1, dx: -1}, {f: 0, d: .1, dx: 1}, {f: 0, d: .1, dx: -1}, {f: 0, d: .1}, {f: 1, d: .5}, {f: 0, d: .3},
      {f: 2, d: .1}, {f: 0, d: .3}, {f: 1, d: .14, dy: -1}, {f: 0, d: .2},
    ]}]
  }
  return dog(key)(state, N)
}}

A.frog = {name: 'Frosk', line: 'Øyne på toppen og et bredt glis. Strupen blåses opp når den jobber, og den tar et lite hopp. Venter, så puster strupen opp to ganger.', draw: (state, N) => {
  const key = 'frog', S = ART[key][N], {z, b} = anchor(N, S.anchor)
  if (state === 'asleep') return [
    {frames: [F(key, N, {eyes: 'closed'}), F(key, N, {eyes: 'closed', parts: {throat: 1}})], slots: [{f: 0, d: 2.4}, {f: 1, d: 2.2}]},
    ...zs(N, z[0], z[1]),
  ]
  if (state === 'working') {
    const fr = [0, 1, 2].map(t => F(key, N, {eyes: 'focus', look: [1, 0], parts: {throat: t}}))
    fr.push(F(key, N, {eyes: 'focus', look: [-1, 0]}))
    return [{frames: fr, still: 2, slots: [
      {f: 0, d: .2}, {f: 1, d: .1}, {f: 2, d: .22}, {f: 1, d: .1}, {f: 0, d: .14}, {f: 1, d: .1}, {f: 2, d: .22}, {f: 1, d: .1}, {f: 0, d: .14},
      {f: 0, d: .08, dy: -1}, {f: 0, d: .16, dy: N >= 16 ? -3 : -2}, {f: 0, d: .08, dy: -1}, {f: 0, d: .12}, {f: 3, d: .4}, {f: 0, d: .1},
    ]}]
  }
  if (state === 'waiting') {
    const fr = [F(key, N, {eyes: 'wide'}), F(key, N, {eyes: 'wide', parts: {throat: 2}}), F(key, N, {eyes: 'blink'})]
    return [{frames: fr, slots: knock(0, 1)}, badge(N, b[0], b[1])]
  }
  return [{frames: [ghost(F(key, N))], fx: ['0%{opacity:.6}50%{opacity:1}100%{opacity:.6}', 7], so: .85}]
}}

A.snail = {name: 'Snegl', line: 'Et spiralhus og øyne på stilker. Når den jobber, strekker følehornene seg på omgang; sover, så er de trukket inn. Venter, så står begge rett opp.', draw: (state, N) => {
  const key = 'snail', S = ART[key][N], {z, b} = anchor(N, S.anchor)
  const st = i => F(key, N, {parts: {stalks: i}})
  // stalks: 0 in, 1 normal, 2 tall, 3 left tall, 4 right tall
  if (state === 'asleep') return [
    {frames: [st(0)], slots: [{f: 0, d: 4.6}]},
    ...zs(N, z[0], z[1] + 2),
  ]
  if (state === 'working') return [{frames: [st(1), st(3), st(4), st(2)], still: 1, slots: [
    {f: 0, d: .3}, {f: 1, d: .34}, {f: 0, d: .2}, {f: 2, d: .34}, {f: 0, d: .2}, {f: 1, d: .3}, {f: 2, d: .3}, {f: 3, d: .5}, {f: 0, d: .3},
  ]}]
  if (state === 'waiting') {
    const fr = [st(2), F(key, N, {parts: {stalks: 2, perk: 1}}), F(key, N, {parts: {stalks: 1}})]
    // The stalks own the top right, so the snail wears its badge above the shell.
    return [{frames: fr, slots: knock(0, 1)}, badge(N, N >= 12 ? 2 : 1, N >= 16 ? -3 : -1)]
  }
  return [{frames: [ghost(st(1))], fx: ['0%{opacity:.6}50%{opacity:1}100%{opacity:.6}', 7], so: .85}]
}}

const ORDER = ['lab', 'corgi', 'pug', 'frog', 'snail']
const api = {ART, A, ORDER, KF, kf, trackHTML, frame, ghost, fill, G, CELL}
if (typeof module !== 'undefined') module.exports = api
else window.LT = api
})()
