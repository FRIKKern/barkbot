// The transcript's look, without its words (O2). Reads any collect.mjs output, the oracle's or
// ours, the same way: a bubble is an article with a corner radius; its paragraphs, bold runs and
// code spans are kept as boxes, looks and lengths. Gate A compares what does not depend on the
// words; scripts/transcript-scenes.mjs turns the lengths into our gate scenes' placeholder text.

const BUBBLE_KEYS = ['background-color', 'background-image', 'color', 'border-radius', 'font-size', 'font-weight', 'line-height', 'letter-spacing'];
const TEXT_KEYS = ['color', 'font-size', 'font-weight', 'line-height', 'letter-spacing'];
const CODE_KEYS = ['background-color', 'color', 'border-radius', 'font-size', 'font-weight', 'line-height'];
const DEFAULTS = { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'border-radius': '0px', 'letter-spacing': 'normal' };
const TOL = 1; // pt

export function bubbles(state) {
  const els = state.elements;
  const ancestors = [];
  for (const [i, { parent }] of els.entries()) {
    if (parent === undefined) ancestors.push([]);
    else {
      if (!Number.isInteger(parent) || parent < 0 || parent >= i) throw new Error(`${state.id ?? 'transcript'}: element ${i} has invalid parent ${parent}`);
      ancestors.push([els[parent], ...ancestors[parent]]);
    }
  }
  return els.flatMap((b, i) => {
    if (b.role !== 'article' || !b.style['border-radius']) return [];
    const inside = els.filter((_, j) => ancestors[j].includes(b));
    // The row: the outermost article around the bubble, as wide as the column.
    const row = ancestors[i].filter((a) => a.role === 'article').at(-1) ?? b;
    const [x, y, w, h] = b.box;
    const own = Math.abs(x + w - (row.box[0] + row.box[2])) <= TOL && x - row.box[0] > TOL;
    const paras = inside.filter((e) => e.tag === 'p');
    const marks = inside.filter((e) => e.tag === 'strong' || e.tag === 'code');
    return [{ b, role: own ? 'user' : 'assistant', box: b.box, paras, marks: marks.sort((m, n) => m.box[1] - n.box[1] || m.box[0] - n.box[0]), y, bottom: y + h }];
  });
}

// A mark's length is its own text plus what it holds (1.0.3 wraps a path's code in a press:
// oracle-ask-choice, the code holds a span with the text). A paragraph's length is its own text
// plus its bold runs and code spans.
const markLength = (els, m) => (m.textLength ?? 0) + els.filter((e) => e.parent === m.i).reduce((n, e) => n + (e.textLength ?? 0), 0);
const paraLength = (els, p) => (p.textLength ?? 0) + els.filter((e) => e.parent === p.i && (e.tag === 'strong' || e.tag === 'code')).reduce((n, e) => n + markLength(els, e), 0);

// Our reply's paragraphs sit 10 apart (Transcript.tsx), as the oracle's do.
const PARA_GAP = 10;

/**
 * What a bubble scrolled partly above the window holds out of sight: collect.mjs keeps no box that
 * ends above the window, so its first paragraphs are not in the capture. Their height is the
 * distance from the top of the paragraphs' block to the first one captured, less the gap before it
 * (oracle-pictures-waiting: the bot's long answer, 538 tall at -245.5, its block at -238.5 and its
 * first captured paragraph at -64.5: 174, so one of 164 and its gap of 10). Zero when nothing is
 * missing.
 */
export function hiddenAbove(state, { paras }) {
  if (!paras.length) return 0;
  const block = state.elements[paras[0].parent];
  if (!block) return 0;
  const missing = paras[0].box[1] - block.box[1];
  if (missing <= TOL) return 0;
  const gap = paras.length > 1 ? paras[1].box[1] - (paras[0].box[1] + paras[0].box[3]) : PARA_GAP;
  return Math.max(0, missing - gap);
}

/** A transcript as lengths, for a gate scene: [{role, paras: [{len, height, marks: [{tag, len}]}]}]. */
export function transcriptOf(state) {
  const els = state.elements;
  return bubbles(state).map((b) => {
    const paras = b.paras.map((p) => {
      const marks = els.filter((e) => e.parent === p.i && (e.tag === 'strong' || e.tag === 'code')).sort((m, n) => m.box[1] - n.box[1] || m.box[0] - n.box[0]);
      // Its height too: placeholder words wrap differently from the real ones, and a bubble's
      // height decides where every bubble above it sits (the transcript is pinned at its end).
      return { len: paraLength(els, p), height: p.box[3], ...(marks.length ? { marks: marks.map((m) => ({ tag: m.tag, len: markLength(els, m) })) } : {}) };
    });
    // A paragraph out of sight above the window (hiddenAbove) stands in for what the capture left
    // out, at that height and with as many letters per point as the paragraphs captured, so the
    // bubble is as tall as the oracle's and its top sits where the oracle's does. Ours is collected
    // the same way, so this paragraph is out of our capture too and the captured ones still pair.
    const hidden = hiddenAbove(state, b);
    if (!hidden) return { role: b.role, paras };
    const shown = paras.reduce((n, p) => n + p.height, 0);
    const len = shown ? Math.max(1, Math.round((hidden * paras.reduce((n, p) => n + p.len, 0)) / shown)) : 1;
    return { role: b.role, paras: [{ len, height: hidden }, ...paras] };
  });
}

const styleDiff = (keys, a, b, what) => keys.flatMap((k) => {
  const x = a.style[k] ?? DEFAULTS[k], y = b.style[k] ?? DEFAULTS[k];
  return x === y ? [] : [`${what}${k} ${y ?? '—'} ≠ ${x ?? '—'}`];
});
const off = (what, ours, theirs) => {
  if (!Number.isFinite(ours) || !Number.isFinite(theirs)) return [`${what} has an invalid measurement`];
  return Math.abs(ours - theirs) > TOL ? [`${what} off by ${Math.round((ours - theirs) * 10) / 10}`] : [];
};
const lineHeight = (p) => parseFloat(p.style['line-height']) || 22;

/**
 * Gate A's transcript cases for one state. Bubbles pair from the bottom (both sides are pinned
 * there); a transcript that starts at the top (its time row is on screen) also pairs the first
 * bubble's top. With ours = null every case is open (no scene yet).
 */
export function transcriptCases(state, ours) {
  const theirs = bubbles(state);
  const mine = ours ? bubbles(ours) : [];
  const atTop = state.elements.some((e) => e.tag === 'time');
  const cases = [];
  const n = { user: 0, assistant: 0, strong: 0, code: 0 };
  theirs.forEach((t, i) => {
    const k = ++n[t.role];
    const key = `bubble:${t.role}#${k}`;
    const m = mine[mine.length - (theirs.length - i)];
    if (!m) {
      cases.push({ key: `${key} look`, pass: false, why: 'missing' }, { key: `${key} place`, pass: false, why: 'missing' });
      for (const tm of t.marks) cases.push({ key: `${tm.tag}#${++n[tm.tag]}`, pass: false, why: 'missing' });
      return;
    }
    // Look: the bubble's own style, its paragraphs' type, and how far in the text sits.
    const look = [];
    if (m.role !== t.role) look.push(`ours is ${m.role === 'user' ? 'own' : "the bot's"}`);
    look.push(...styleDiff(BUBBLE_KEYS, t.b, m.b, ''));
    if (t.paras[0] && m.paras[0]) {
      look.push(...styleDiff(TEXT_KEYS, t.paras[0], m.paras[0], 'text '));
      look.push(...off('inset left', m.paras[0].box[0] - m.box[0], t.paras[0].box[0] - t.box[0]));
      if (t.y >= 0) look.push(...off('inset top', m.paras[0].box[1] - m.box[1], t.paras[0].box[1] - t.box[1]));
    } else if (t.paras.length !== m.paras.length) look.push(`${m.paras.length} paragraphs, oracle ${t.paras.length}`);
    for (let j = 1; j < Math.min(t.paras.length, m.paras.length); j++) {
      const gap = (s, p) => s.paras[p].box[1] - (s.paras[p - 1].box[1] + s.paras[p - 1].box[3]);
      look.push(...off(`paragraph ${j + 1} gap`, gap(m, j), gap(t, j)));
    }
    cases.push({ key: `${key} look`, pass: !look.length, why: look.join('; ') || undefined });
    // Place: the anchored edge (own: right, bot: left), the gap above, the width when the text
    // fills it (more than one line), and the last bubble's bottom (or the first's top).
    const place = [];
    const [tx, , tw] = t.box, [mx, , mw] = m.box;
    if (t.role === 'user') place.push(...off('right edge', mx + mw, tx + tw)); else place.push(...off('left edge', mx, tx));
    const tp = theirs[i - 1], mp = mine[mine.length - (theirs.length - i) - 1];
    if (tp && mp) place.push(...off('gap above', m.y - mp.bottom, t.y - tp.bottom));
    const wraps = t.paras.length > 1 || t.paras.some((p) => p.box[3] > lineHeight(p) + TOL);
    if (wraps) place.push(...off('width (filled)', mw, tw));
    if (i === theirs.length - 1) place.push(...off('bottom', m.bottom, t.bottom));
    if (i === 0 && atTop) place.push(...off('top', m.y, t.y));
    cases.push({ key: `${key} place`, pass: !place.length, why: place.join('; ') || undefined });
    // Marks: a bold run's weight; a code span's look and height (and width: it is monospace).
    t.marks.forEach((tm) => {
      const mk = `${tm.tag}#${++n[tm.tag]}`;
      const mm = m.marks.filter((x) => x.tag === tm.tag)[t.marks.filter((x) => x.tag === tm.tag).indexOf(tm)];
      if (!mm) { cases.push({ key: mk, pass: false, why: 'missing' }); return; }
      const why = tm.tag === 'strong' ? styleDiff(['font-weight'], tm, mm, '') : [...styleDiff(CODE_KEYS, tm, mm, ''), ...off('height', mm.box[3], tm.box[3]), ...off('width', mm.box[2], tm.box[2])];
      cases.push({ key: mk, pass: !why.length, why: why.join('; ') || undefined });
    });
  });
  // The day and time line ("Today 10:01 AM" over the first bubble): its type, its words, its x,
  // width and height, and how far it ends above the conversation's first row. Only a 1.0.3 card
  // state captures one (oracle-ask-choice, -choice-answered: 10 above the first row in both); the
  // transcript is pinned at its end, so its y moves with what is below it and is not judged on its
  // own. Its words are a date, not the conversation's, so they are judged as they are.
  const tt = state.elements.find((e) => e.tag === 'time');
  if (tt) {
    const mt = ours?.elements.find((e) => e.tag === 'time');
    // The first row under the line: the first article that starts below it.
    const below = (s, t) => s.elements.filter((e) => e.role === 'article' && e.box[1] >= t.box[1] + t.box[3] - TOL).sort((a, b) => a.box[1] - b.box[1])[0];
    const tr = below(state, tt), mr = mt && below(ours, mt);
    if (!mt) cases.push({ key: 'time', pass: false, why: 'missing' });
    else {
      const why = [...styleDiff(TEXT_KEYS, tt, mt, ''), ...['x', , 'width', 'height'].flatMap((k, i) => (k ? off(k, mt.box[i], tt.box[i]) : []))];
      if (tr && !mr) why.push('no row under it');
      if (tr && mr) why.push(...off('gap to the first row', mr.box[1] - (mt.box[1] + mt.box[3]), tr.box[1] - (tt.box[1] + tt.box[3])));
      if (mt.text !== tt.text) why.push(`text "${mt.text}" ≠ "${tt.text}"`);
      cases.push({ key: 'time', pass: !why.length, why: why.join('; ') || undefined });
    }
  }
  return cases;
}

/** The case keys alone, for a state the app has no scene for. */
export const transcriptKeys = (state) => transcriptCases(state, null).map((c) => c.key);
