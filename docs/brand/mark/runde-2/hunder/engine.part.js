'use strict'
// ---------------------------------------------------------------------------------------------
// Ren piksel: animal heads on BarkUI's 2 px stitch grid (glyphs.mjs mark(): crispEdges, 2 px a
// stitch, flat fills). Shapes move only in whole stitches (stepped); only opacity moves smoothly.
// ---------------------------------------------------------------------------------------------
const CELL = 2
const G = () => new Map()
const put = (g, x, y, k) => g.set(x + ',' + y, [x, y, k])
const has = (g, x, y) => g.has(x + ',' + y)
const rect = (g, x, y, w, h, k) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, k) }
// A bitmap of kind letters ('.' or ' ' is empty). With W, it is mirrored across the box too.
function bmp(g, rows, W = 0, dx = 0, dy = 0) {
  rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c === '.' || c === ' ') return
    put(g, x + dx, y + dy, c)
    if (W) put(g, W - 1 - x + dx, y + dy, c)
  }))
  return g
}
const shift = (g, dx, dy) => { const m = G(); for (const [, [x, y, k]] of g) put(m, x + dx, y + dy, k); return m }
const merge = (...gs) => { const m = G(); for (const g of gs) for (const [key, v] of g) m.set(key, v); return m }

function paths(g, ox, oy, pad) {
  const by = {}
  for (const [, [x, y, k]] of g) (by[k] ||= []).push(`M${(x + ox) * CELL + pad} ${(y + oy) * CELL + pad}h${CELL}v${CELL}h-${CELL}z`)
  return Object.entries(by).map(([k, d]) => `<path class="c-${k}" d="${d.join('')}"/>`).join('')
}

// Keyframes, deduplicated.
const KF = new Map()
const kf = body => { if (!KF.has(body)) KF.set(body, 'k' + KF.size); return KF.get(body) }
const pc = x => +(x * 100).toFixed(3) + '%'

// A track: frames (a flipbook, swapped by opacity), slots on a timeline (which frame, how long, and a
// whole-stitch offset), an optional smooth light (fx, opacity only), and what the still frame shows.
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
  const still = tr.still ?? stillSlot.f
  tr.frames.forEach((g, i) => {
    let st = ''
    if (tr.frames.length > 1) {
      let acc = 0, b = ''
      for (const s of slots) { b += `${pc(acc / T)}{opacity:${s.f === i ? 1 : 0}}`; acc += s.d }
      b += `100%{opacity:${slots[0].f === i ? 1 : 0}}`
      st = ` style="animation:${kf(b)} ${T}s step-end ${delay} infinite"`
    }
    inner += `<g class="fr"${i === still ? ' data-still' : ''}${st}>${paths(g, ox, oy, pad)}</g>`
  })
  const fx = tr.fx ? `animation:${kf(tr.fx[0])} ${tr.fx[1]}s ${tr.fx[2] || 'ease-in-out'} ${tr.fxDelay != null ? `-${tr.fxDelay}s` : delay} infinite;` : ''
  return `<g class="fx" style="--so:${tr.so ?? 1};${fx}"><g class="mv" style="${mv}">${inner}</g></g>`
}

// ---------------------------------------------------------------------------------------------
// The animals. Two drawings each: S is 10 x 10 stitches (the 20 and 24 px marks), L is 16 x 16
// (the 34 px rail avatar and the 64 x 40 Computer tile). Kinds: a fill (the bot colour), d its
// darker shade, l its light shade, e ink (eyes, nose), r the rose tongue (one stitch, Barkpark's).
// Heads are symmetric; ears are drawn on the left and mirrored, so one ear can move on its own.
// ---------------------------------------------------------------------------------------------
const WS = {S: 10, L: 16}
const ANIMALS = [
  {key: 'spiss', name: 'Spiss', kind: 'dog', latin: 'spisshund',
    line: 'Barkparks egen hund: spisse ører, lys snute og kinn, svart nese.',
    S: {
      head: ['..........', '..........', '..........', '..aaaaaa..', '.aaaaaaaa.', 'aaaaaaaaaa', 'aallllllaa', '.alleella.', '..llllll..', '...llll...'],
      ears: {
        rest: ['', '.a', '.aa', '.a'],
        perk: ['.a', '.aa', '.aaa', '.a'],
        flick: ['', 'a', '.aa', '.a'],
        flat: ['', '', 'a', '.a'],
      },
      eye: {x: 3, y: 5, w: 1, h: 1}, tongue: [[5, 8]],
    },
    L: {
      head: ['', '', '', '', '....aaaaaaaa....', '..aaaaaaaaaaaa..', '.aaaaaaaaaaaaaa.', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa',
        'aallllaaaallllaa', '.alllllllllllla.', '..alllleelllla..', '...alllllllla...', '....alllllla....', '......llll......'],
      ears: {
        rest: ['', '..a', '..aa', '.adaa', '.adda', '.a'],
        perk: ['...a', '..aaa', '..ada', '.adda', '.adda', '.a'],
        flick: ['', '', 'aa', '.ada', '.adda', '.a'],
        flat: ['', '', '', 'aa', '.aaa'],
      },
      eye: {x: 4, y: 7, w: 2, h: 2}, tongue: [[8, 12], [8, 13]],
    }},
  {key: 'beagle', name: 'Beagle', kind: 'dog', latin: 'støver',
    line: 'Lange, mørke hengeører og en lys bless ned mot snuten.',
    S: {
      head: ['..........', '...aaaa...', '..aaaaaa..', '..aallaa..', '..aallaa..', '..aallaa..', '..alllla..', '..lleell..', '...llll...'],
      ears: {
        rest: ['', '', '.d', 'dd', 'dd', 'dd', 'dd', 'dd', '.d'],
        perk: ['', 'dd', 'dd', 'dd', 'dd', 'dd', '.d'],
        flat: ['', '', '', '.d', 'dd', 'dd', 'dd', 'dd', 'dd', '.d'],
      },
      eye: {x: 3, y: 4, w: 1, h: 1}, tongue: [[5, 8]],
    },
    L: {
      head: ['', '', '.....aaaaaa.....', '....aaaaaaaa....', '...aaaallaaaa...', '...aaaallaaaa...', '...aaaallaaaa...', '...aaaallaaaa...', '...aaaallaaaa...',
        '...aaallllaaa...', '...aallllllaa...', '....llleelll....', '....llllllll....', '.....llllll.....'],
      ears: {
        rest: ['', '', '', '...d', '.ddd', 'dddd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', '.dd'],
        perk: ['', '', '..dd', 'dddd', 'dddd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', 'ddd', '.dd'],
        flat: ['', '', '', '', '...d', '..dd', '.ddd', '.dd', '.dd', '.dd', '.dd', '.dd', '.dd', '.dd', '..d'],
      },
      eye: {x: 4, y: 7, w: 2, h: 2}, tongue: [[8, 13]],
    }},
  {key: 'puddel', name: 'Puddel', kind: 'dog', latin: 'puddel',
    line: 'Pompong på toppen, runde ørepuffer, smalt lyst ansikt og lang snute.',
    S: {
      head: ['...aaaa...', '..aaaaaa..', '...aaaa...', '..llllll..', '..llllll..', '..llllll..', '...llll...', '....ll....', '....ee....'],
      ears: {
        rest: ['', '', '', '', 'aa', 'aa', 'aa', '.a'],
        perk: ['', '', '', 'aa', 'aa', 'aa', '.a'],
        flat: ['', '', '', '', '', 'aa', 'aa', 'aa', '.a'],
      },
      eye: {x: 3, y: 4, w: 1, h: 1}, tongue: [[5, 9]],
    },
    L: {
      head: ['......aaaa......', '.....aaaaaa.....', '....aaaaaaaa....', '....aaaaaaaa....', '.....aaaaaa.....', '....llllllll....', '....llllllll....', '....llllllll....', '....llllllll....',
        '....llllllll....', '.....llllll.....', '......llll......', '......llll......', '......llll......', '......leel......'],
      ears: {
        rest: ['', '', '', '', '', '', '.aa', 'aaaa', 'aaaa', 'aaaa', 'aaaa', 'aaaa', '.aa'],
        perk: ['', '', '', '', '', '.aa', 'aaaa', 'aaaa', 'aaaa', 'aaaa', 'aaaa', '.aa'],
        flat: ['', '', '', '', '', '', '', '.aa', 'aaaa', 'aaaa', 'aaaa', 'aaaa', 'aaaa', '.aa'],
      },
      eye: {x: 5, y: 7, w: 2, h: 2}, tongue: [[8, 15]],
    }},
  {key: 'mops', name: 'Mops', kind: 'dog', latin: 'mops',
    line: 'Rundt, flatt fjes, små brettede ører, mørk maske og rynke i panna.',
    S: {
      head: ['..........', '..aaaaaa..', '.aaaaaaaa.', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaddddaaa', 'aaddeeddaa', 'aaddddddaa', '.aaddddaa.', '..aaaaaa..'],
      ears: {
        rest: ['', 'dd', 'd'],
        perk: ['dd', 'dd'],
        flat: ['', '', 'd', 'd'],
      },
      eye: {x: 2, y: 4, w: 1, h: 1}, tongue: [[5, 8]],
    },
    L: {
      head: ['', '', '.....aaaaaa.....', '...aaaaaaaaaa...', '..aaaaaaaaaaaa..', '.aaaaaaddaaaaaa.', '.aaaaaaaaaaaaaa.', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa',
        'aaaaaddddddaaaaa', 'aaaadddeedddaaaa', '.aaaddddddddaaa.', '.aaaaddddddaaaa.', '..aaaaaaaaaaaa..', '....aaaaaaaa....'],
      ears: {
        rest: ['', '', '..dd', '.ddd', '.dd', '.d'],
        perk: ['', '..dd', '.ddd', '.ddd', '.d'],
        flat: ['', '', '', '..d', '.dd', '.dd', '.d'],
      },
      eye: {x: 3, y: 7, w: 2, h: 2}, tongue: [[8, 12]],
    }},
  {key: 'katt', name: 'Katt', kind: 'cat', latin: 'katt',
    line: 'Ører helt ute i hjørnene, høye øyne, rosa nese og værhår som stikker ut.',
    S: {
      head: ['..........', '..........', '..........', '.aaaaaaaa.', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaarraaaa', '.aaaaaaaa.', '..aaaaaa..'],
      ears: {
        rest: ['', 'a', 'aa', 'aaa'],
        perk: ['a', 'aa', 'aa', 'aaa'],
        flick: ['', '', 'aa', 'aaa'],
        flat: ['', '', 'aa', 'a'],
      },
      eye: {x: 2, y: 5, w: 1, h: 2},
      whiskers: [[-1, 6], [-1, 8]],
    },
    L: {
      head: ['', '', '', '....aaaaaaaa....', 'aaaaaadaadaaaaaa', 'aaaaaadaadaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaa',
        'aaaaaaaaaaaaaaaa', 'aaaaaaarraaaaaaa', '.aaaaaaaaaaaaaa.', '..aaaaaaaaaaaa..', '....aaaaaaaa....'],
      ears: {
        rest: ['', 'a', 'ad', 'adda'],
        perk: ['a', 'aa', 'ada', 'adda'],
        flick: ['', '', 'aa', 'adda'],
        flat: ['', '', 'aa', 'aaa'],
      },
      eye: {x: 3, y: 7, w: 2, h: 3},
      whiskers: [[-1, 9], [-2, 9], [-1, 11], [-2, 12]],
    }},
  {key: 'ugle', name: 'Ugle', kind: 'owl', latin: 'ugle',
    line: 'Fjørtuster, store lyse øyeskiver og et lite nebb. Snur hodet.',
    S: {
      head: ['..........', '..........', '.aaaaaaaa.', 'alllaallla', 'alllaallla', 'allleellla', '.aaaaaaaa.', '.aadaadaa.', '..aaaaaa..'],
      ears: {
        rest: ['', 'aa'],
        perk: ['a', 'aa'],
        flick: ['', 'a'],
        flat: ['', '', 'a'],
      },
      eye: {x: 2, y: 4, w: 1, h: 1, closed: 'line'},
    },
    L: {
      head: ['', '', '', '.aaaaaaaaaaaaaa.', 'aallllaaaallllaa', 'allllllaalllllla', 'allllllaalllllla', 'alllllleelllllla', 'alllllleelllllla',
        'aallllaaaallllaa', 'aaaaaaaaaaaaaaaa', '.aaadaaaaaadaaa.', '.aaaaaaddaaaaaa.', '..aadaaaaaadaa..', '...aaaaaaaaaa...', '....dd....dd....'],
      ears: {
        rest: ['', '.a', '.aa'],
        perk: ['.a', '.aa', '.aaa'],
        flick: ['', 'a', '.aa'],
        flat: ['', '', 'a'],
      },
      eye: {x: 3, y: 6, w: 2, h: 2, closed: 'line'},
    }},
]

// One pose of a head. o: ears (rest|perk|flick|flat, or earL/earR), eyes (open|wide|closed|blink|none),
// look (whole-stitch glance), turn (owl: the face slides inside the head), tongue, tilt (+1 right side down,
// -1 left side down), ghost (the unreachable outline).
function pose(an, R, o = {}) {
  const s = an[R], W = WS[R]
  let g = bmp(G(), s.head)
  const ear = n => s.ears[n] || s.ears.perk || s.ears.rest
  bmp(g, ear(o.earL || o.ears || 'rest'))
  { const r = G(); bmp(r, ear(o.earR || o.ears || 'rest')); for (const [, [x, y, k]] of r) put(g, W - 1 - x, y, k) }
  if (o.back) { const m = G(); for (const [, [x, y]] of g) put(m, x, y, 'a'); g = m; for (const [x, y] of (an.backMarks?.[R] || [])) put(g, x, y, 'd') }
  if (o.turn) {
    const m = G()
    for (const [, [x, y, k]] of g) put(m, x, y, 'le'.includes(k) ? 'a' : k)
    for (const [, [x, y, k]] of g) if ('le'.includes(k) && has(g, x + o.turn, y)) put(m, x + o.turn, y, k)
    g = m
  }
  if (o.ghost) {
    const edge = c => !has(g, c[0] - 1, c[1]) || !has(g, c[0] + 1, c[1]) || !has(g, c[0], c[1] - 1) || !has(g, c[0], c[1] + 1)
    // Keep what tells the animal apart: the outline, the dark ears and masks solid, the light muzzles
    // and eye discs hollow, the fur a loose dither.
    const m = G()
    for (const [, c] of g) {
      const k = c[2]
      if (edge(c) || k === 'd') put(m, c[0], c[1], 'o')
      else if (k === 'e') put(m, c[0], c[1], 'm')
      else if (k === 'a' && (c[0] + c[1]) % 2 === 0) put(m, c[0], c[1], 'o')
    }
    g = m
  }
  const e = s.eye, lo = (o.look || 0) + (o.turn || 0), ek = o.ghost ? 'm' : 'e', eyes = o.back ? 'none' : (o.eyes || 'open')
  for (const side of [0, 1]) {
    const X = (side ? W - e.x - e.w : e.x) + lo, Y = e.y, cx = side ? X : X - 1, r = Y + e.h - 1
    if (eyes === 'open') rect(g, X, Y, e.w, e.h, ek)
    if (eyes === 'wide') { rect(g, X, Y - 1, e.w, e.h + 1, ek); if (e.w >= 2) put(g, X + (side ? 0 : e.w - 1), Y - 1, 'h') }
    if (eyes === 'blink') rect(g, cx, Y + Math.floor(e.h / 2), e.w + 1, 1, ek)
    if (eyes === 'closed') {
      if (e.closed === 'line') rect(g, X - 1, r, e.w + 2, 1, ek)
      else if (e.w >= 2) { put(g, cx, r - 1, ek); put(g, cx + e.w, r - 1, ek); for (let i = 1; i < e.w; i++) put(g, cx + i, r, ek); for (let i = 1; i < e.w; i++) put(g, cx + i, r - 1, has(g, cx + i, r - 2) ? g.get((cx + i) + ',' + (r - 2))[2] : 'a') }
      else rect(g, cx, r, e.w + 1, 1, ek)
    }
  }
  if (o.tongue && s.tongue && !o.ghost) for (const [x, y] of s.tongue) put(g, x + (o.turn || 0), y, 'r')
  if (s.whiskers && !o.back) for (const [x, y] of s.whiskers) { put(g, x, y, o.ghost ? 'o' : 'n'); put(g, W - 1 - x, y, o.ghost ? 'o' : 'n') }
  if (o.tilt) {
    const m = G(), half = W / 2
    for (const [, [x, y, k]] of g) put(m, x, y + ((o.tilt > 0 ? x >= half : x < half) ? 1 : 0), k)
    g = m
  }
  return g
}

// Asleep: the head rests low on a curled body (the darker band) with the tail tip tucked in front.
function curled(an, R, breath) {
  const W = WS[R], sink = R === 'S' ? 1 : 2, bh = (R === 'S' ? 2 : 3) + breath, top = W - bh
  const head = shift(pose(an, R, {eyes: 'closed', ears: an.kind === 'dog' && an.key === 'spiss' ? 'rest' : 'rest'}), 0, sink - breath)
  const g = G()
  for (const [, [x, y, k]] of head) if (y < top) put(g, x, y, k)
  for (let y = top; y < W; y++) for (let x = 0; x < W; x++) {
    const corner = (y === top && (x === 0 || x === W - 1)) || (R === 'L' && y === top && (x === 1 || x === W - 2)) || (R === 'L' && y === top + 1 && (x === 0 || x === W - 1))
    if (!corner) put(g, x, y, 'd')
  }
  // The tail: a lighter tip curled over the front of the body.
  const tip = R === 'S' ? [] : [[2, top + 2], [3, top + 2], [4, top + 1], [5, top + 1], [6, top]]
  for (const [x, y] of tip) put(g, x, y, an.kind === 'dog' && an.key === 'beagle' ? 'l' : 'a')
  return g
}

// z's that rise one stitch at a time (stepped) and fade in and out (smooth).
const Z = {4: ['####', '..#.', '.#..', '####'], 5: ['#####', '...#.', '..#..', '.#...', '#####']}
function zTrack(x, y, size, {T = 4.4, rise = 3, delay = 0, stillSlot = 1, so = 1} = {}) {
  const g = G(); Z[size].forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') put(g, x + i, y + j, 'm') }))
  const slots = []
  for (let i = 0; i <= rise; i++) slots.push({f: 0, d: +(T / (rise + 1)).toFixed(3), dx: Math.floor(i / 2), dy: -i})
  return {frames: [g], slots, stillSlot, so, delay, fx: ['0%{opacity:0}14%{opacity:1}62%{opacity:1}100%{opacity:0}', T, 'ease-in-out']}
}

// The amber rule: «venter på deg» is a ball brought to you. Amber core, an ink ring around it (so it
// stands clear of a yellow or orange bot), and it bounces. Shape and motion carry it, colour only helps.
function ball(R) {
  const g = G()
  if (R === 'S') {
    rect(g, 9, -1, 2, 2, 'w')
    for (const [x, y] of [[8, -1], [8, 0], [11, -1], [11, 0], [9, -2], [10, -2], [9, 1], [10, 1]]) put(g, x, y, 'n')
  } else {
    rect(g, 14, -1, 3, 3, 'w'); put(g, 14, -1, 'h')
    for (let i = 0; i < 3; i++) { put(g, 13, -1 + i, 'n'); put(g, 17, -1 + i, 'n'); put(g, 14 + i, -2, 'n'); put(g, 14 + i, 2, 'n') }
  }
  return g
}

function draw(an, state, R) {
  const W = WS[R], P = o => pose(an, R, o), dog = an.kind === 'dog', cat = an.kind === 'cat', owl = an.kind === 'owl'
  if (state === 'asleep') {
    const T = 4.6
    const body = owl
      ? {frames: [P({eyes: 'closed', ears: 'flat'}), shift(P({eyes: 'closed', ears: 'rest'}), 0, -1)], slots: [{f: 0, d: 2.4}, {f: 1, d: 2.2}]}
      : {frames: [curled(an, R, 0), curled(an, R, 1)], slots: [{f: 0, d: 2.4}, {f: 1, d: 2.2}]}
    const zx = W - (R === 'S' ? 3 : 4), zy = R === 'S' ? -2 : -1
    return [body,
      zTrack(zx, zy, R === 'S' ? 4 : 5, {T, rise: 2, stillSlot: 0}),
      zTrack(zx + (R === 'S' ? 2 : 3), zy - (R === 'S' ? 2 : 3), 4, {T, rise: 2, delay: T / 2, stillSlot: 1, so: .55})]
  }
  if (state === 'working') {
    if (dog) {
      // Panting with the tongue out, a little bob, and an ear that twitches now and then.
      const F = [P({tongue: 1}), P({tongue: 1, earL: 'flick'}), P({tongue: 1, eyes: 'blink'}), P({tongue: 1, look: 1}), P({tongue: 1, earR: 'flick', look: 1})]
      return [{frames: F, still: 4, slots: [
        {f: 0, d: .24}, {f: 0, d: .24, dy: 1}, {f: 0, d: .24}, {f: 0, d: .24, dy: 1}, {f: 1, d: .13}, {f: 0, d: .1}, {f: 1, d: .13}, {f: 0, d: .3},
        {f: 3, d: .24, dy: 1}, {f: 3, d: .24}, {f: 3, d: .24, dy: 1}, {f: 4, d: .13}, {f: 3, d: .1}, {f: 4, d: .13}, {f: 2, d: .1}, {f: 0, d: .3},
      ]}]
    }
    if (cat) {
      // Eyes follow something on the screen; an ear swivels after it.
      const F = [P({}), P({look: -1}), P({look: 1}), P({look: 1, earR: 'flick'}), P({eyes: 'blink'}), P({look: -1, earL: 'flick'})]
      return [{frames: F, still: 3, slots: [
        {f: 0, d: .5}, {f: 1, d: .55}, {f: 5, d: .14}, {f: 1, d: .3}, {f: 0, d: .18}, {f: 2, d: .55}, {f: 3, d: .14}, {f: 2, d: .3}, {f: 4, d: .12}, {f: 2, d: .2}, {f: 0, d: .3},
      ]}]
    }
    // Owl: the head turns, right round to the back once, and blinks.
    const F = [P({}), P({turn: -1}), P({turn: 1}), P({back: 1}), P({eyes: 'blink'})]
    return [{frames: F, still: 2, slots: [
      {f: 0, d: .45}, {f: 1, d: .55}, {f: 0, d: .14}, {f: 2, d: .55}, {f: 3, d: .32}, {f: 1, d: .4}, {f: 0, d: .2}, {f: 4, d: .12}, {f: 0, d: .4},
    ]}]
  }
  if (state === 'waiting') {
    // Ears up, eyes wide on you, the head tilts one way and then the other. «Hm?»
    const t = dog ? 1 : 0
    const F = [P({ears: 'perk', eyes: 'wide', tongue: t}), P({ears: 'perk', eyes: 'wide', tilt: 1, tongue: t}), P({ears: 'perk', eyes: 'wide', tilt: -1, tongue: t}), P({ears: 'perk', eyes: 'blink', tilt: 1, tongue: t})]
    const slots = cat
      ? [{f: 0, d: .7}, {f: 1, d: 1.0}, {f: 3, d: .34}, {f: 1, d: .5}, {f: 0, d: .3}, {f: 2, d: .9}, {f: 0, d: .3}]
      : [{f: 0, d: .55}, {f: 1, d: .9}, {f: 3, d: .12}, {f: 1, d: .45}, {f: 0, d: .25}, {f: 2, d: .8}, {f: 0, d: .3}]
    return [
      {frames: F, still: 1, slots},
      {frames: [ball(R)], stillSlot: 0, slots: [{f: 0, d: .8}, {f: 0, d: .12, dy: -1}, {f: 0, d: .16, dy: -2}, {f: 0, d: .12, dy: -1}, {f: 0, d: .5}, {f: 0, d: .1, dy: -1}, {f: 0, d: 1.37}]},
    ]
  }
  // Unreachable: a faded outline with the ears laid flat; it fades slowly in and out.
  return [{frames: [P({ghost: 1, ears: 'flat'})], fx: ['0%{opacity:.55}50%{opacity:.95}100%{opacity:.55}', 7], so: .8}]
}

// Sizes: the rail avatar, the header avatar, the transcript «Jobber» mark and the Details Computer tile.
const SIZES = [
  {key: 'rail', label: 'Sidelinja', note: '34 px', R: 'L', pw: 34, ph: 34, ox: 0, oy: 0, pad: 1},
  {key: 'head', label: 'Topplinja', note: '24 px', R: 'S', pw: 24, ph: 24, ox: 0, oy: 0, pad: 2},
  {key: 'work', label: '«Jobber»-linja', note: '20 px', R: 'S', pw: 20, ph: 20, ox: 0, oy: 0, pad: 0},
  {key: 'tile', label: 'Datamaskin-flisen', note: '64 × 40', R: 'L', pw: 64, ph: 40, ox: 8, oy: 2, pad: 0},
]
const SZ = Object.fromEntries(SIZES.map(s => [s.key, s]))
function mark(an, state, sizeKey, extra = '') {
  const sz = SZ[sizeKey]
  const tracks = draw(an, state, sz.R)
  return `<svg class="mk${extra}" width="${sz.pw}" height="${sz.ph}" viewBox="0 0 ${sz.pw} ${sz.ph}" shape-rendering="crispEdges" aria-hidden="true">${tracks.map(t => trackHTML(t, sz.ox, sz.oy, sz.pad)).join('')}</svg>`
}

// ASCII view, for checking the drawings outside a browser.
function ascii(g, W) {
  let x0 = -3, x1 = W + 3, y0 = -4, y1 = W + 2, out = ''
  for (let y = y0; y < y1; y++) { let row = ''; for (let x = x0; x < x1; x++) { const c = g.get(x + ',' + y); row += c ? c[2] : ((x >= 0 && x < W && y >= 0 && y < W) ? '·' : ' ') } out += row + '\n' }
  return out
}
if (typeof module !== 'undefined') module.exports = {ANIMALS, pose, draw, curled, ascii, WS, G, merge}
