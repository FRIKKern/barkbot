// Which oracle version the gated states come from, and the named exceptions to that rule.
// Every captured state in fixtures/states comes from ONE oracle version (npm run check, rule 6b),
// except the states listed here, each with its own version and the reason it may differ.
// A state that is not on this list and has another version still fails. Decisions: 0008, 0010, 0011.
//
// Since 0014 BarkBot follows 1.11.1, which has no captures: what it draws otherwise than the 1.3.0 states is
// the named list in grok-1.11.1.mjs, laid over them here (onto) for what is built. Everything else is 1.3.0's.
import { DIFFERENCES, DROPPED } from './grok-1.11.1.mjs';
import { controls, innerText, namedCases, namedElements } from './controls.mjs';
import { boxCases, boxElements } from './box-cases.mjs';
import { transcriptCases } from './transcript.mjs';
import { cardCases } from './cards.mjs';

// The six send-made card states stay on 1.2.3 until they are recaptured on 1.3.0 (decision 0011): the
// 1.3.0 sweep reached every state by looking, and these need sends in the Oracle bot. An entry is
// { id, version: 'GrokBot x.y.z', reason }.
const SENDS = 'made by sends in the Oracle bot; the 1.3.0 sweep only looks, so they stay 1.2.3 until recaptured (decision 0011)';
export const EXCEPTIONS = ['oracle-ask-choice', 'oracle-choice-answered', 'oracle-file-sent', 'oracle-file-waiting', 'oracle-pictures-sent', 'oracle-pictures-waiting'].map((id) => ({ id, version: 'GrokBot 1.2.3', reason: SENDS }));

export const exception = (id) => EXCEPTIONS.find((x) => x.id === id) ?? null;

// In an excepted state, the details panel is not judged: the baseline's own states judge it.
// (0008 left it out because 1.0.3 rebuilt it; under 0011 the 1.3.0 states judge it, not the 1.2.3 exceptions.)
const NOT_JUDGED = ['Conversation details'];

/** The state as Gate A, the inventory and the check judge it: an excepted state without its not-judged parts. */
export function judged(state) {
  if (!exception(state.id)) return state;
  // Boxes of size 0 are never named or counted (lib/controls.mjs); indices and parents stay as captured.
  const masked = [];
  const elements = state.elements.map((e, i) => {
    const { parent } = e;
    if (parent !== undefined && (!Number.isInteger(parent) || parent < 0 || parent >= i)) {
      throw new Error(`${state.id}: element ${i} has invalid parent ${parent}`);
    }
    masked[i] = masked[parent] || (e.tag === 'aside' && NOT_JUDGED.includes(e.label));
    return masked[i] ? { ...e, box: [e.box[0], e.box[1], 0, 0], notJudged: true } : e;
  });
  return { ...state, elements };
}

const short = (state) => state.id.replace(/^oracle-/, '');
const inDiff = (d, part) => (d[part] || []).map((x) => (part === 'edits' ? { key: x[0], was: x[1], now: x[2], ...x[3] } : part === 'gone' ? { key: x[0], was: x[1], states: x[2], why: x[3] } : part === 'whole' ? { ...x, states: Object.keys(x.seen) } : x));
const ancestors = (els, e) => { const out = []; let p = e.parent; while (p !== undefined) { out.push(els[p]); p = els[p].parent; } return out; };
const near = (a, b, tol = 1) => a.every((v, i) => Math.abs(v - b[i]) <= tol + 1e-6);
/** The conversation's column in a state: the [x, width] of its first row, which is as wide as the column. */
const columnOf = (state) => state.elements.find((e) => e.role === 'article' && e.box[2] >= 2 && !ancestors(state.elements, e).some((a) => a.role === 'article'))?.box.filter((_, i) => i % 2 === 0);
/** The state with its conversation's column at `now`: a box as wide as the column stays so, one at its right edge goes with
 *  that edge, any other with the left one, and what stands in a moved box goes along with it. */
function inColumn(state, { was: [x, w], now: [nx, nw] }) {
  const log = state.elements.find((e) => e.role === 'log'), wide = new Set(), by = new Map(), left = nx - x, right = left + nw - w;
  const elements = state.elements.map((e) => {
    const { box: [ex, y, ew, h], parent } = e;
    if (!ancestors(state.elements, e).includes(log)) return e;
    if (Math.abs(ex - x) <= 0.5 && Math.abs(ew - w) <= 0.5) { wide.add(e.i); return { ...e, box: [nx, y, nw, h] }; }
    if (!by.has(parent) && !wide.has(parent)) return e; // beside the column: its scroll bar
    by.set(e.i, by.get(parent) ?? (Math.abs(ex + ew - x - w) <= 1 ? right : left));
    return { ...e, box: [ex + by.get(e.i), y, ew, h] };
  });
  return { ...state, elements };
}
// Everything Gate A names in a state, whether or not it scores it there: case key -> element.
const maps = new WeakMap(); // a captured state or a view of one is not changed once made
const caseMap = (state) => { if (!maps.has(state)) maps.set(state, new Map([...namedElements(state), ...boxElements(state, { oracle: true }).filter((b) => !b.unknown)].map(({ key, e }) => [key, e]))); return maps.get(state); };
/** What Gate A checks by name or box in a state, or in a view of one: element -> its case's key. */
const scored = (state) => new Map([...namedElements(state).filter(({ key }) => !state.changed || state.changed.includes(key)), ...(state.changed ? [] : boxElements(state, { oracle: true }).filter((b) => !b.unknown))].map(({ key, e }) => [e.i, key]));
const popup = (els, of) => { const tops = new Set(els.filter((e) => near(e.box, of)).map((e) => e.i)); return els.filter((e) => tops.has(e.i) || ancestors(els, e).some((a) => tops.has(a.i))); };

/** The cases a difference changes in one state, by the capture's own case keys. */
export function casesOf(d, state) {
  const id = short(state), at = (x) => x.states.includes(id), keys = new Set(), map = caseMap(state);
  for (const part of ['edits', 'gone']) for (const x of inDiff(d, part).filter(at)) keys.add(x.key);
  for (const x of [...inDiff(d, 'inside'), ...inDiff(d, 'unplaced')].filter(at)) { const els = new Set(popup(state.elements, x.of)); for (const [key, e] of map) if (els.has(e)) keys.add(key); }
  return [...keys].filter((k) => !state.changed || state.changed.includes(k));
}

/** The captured state with these differences laid over it: what 1.11.1 shows there. */
export function onto(state, diffs) {
  const id = short(state), map = caseMap(state);
  const mine = diffs.filter((d) => d.column?.at[id] || ['edits', 'gone', 'inside', 'unplaced', 'whole'].some((p) => inDiff(d, p).some((x) => x.states.includes(id))));
  // What a probe looks for is 1.11.1's too, so ours at that very place is no extra box (box-cases.mjs `known`).
  const aside = state.elements.find((e) => e.tag === 'aside' && e.label === 'Conversation details' && !e.notJudged);
  const known = diffs.flatMap((d) => probesIn(d, state)).filter((p) => p.now).map((p) => p.now.box.map((v, i) => (i ? v : v + shift(p, aside)))).concat(diffs.flatMap((d) => addedIn(d, state)).map((x) => x.box));
  if (!mine.length) return known.length ? { ...state, known } : state;
  const els = state.elements.map((e) => ({ ...e }));
  const gone = [];
  let zone, list, talk;
  for (const d of mine) {
    if (d.column?.at[id]) { talk = inColumn(state, d.column.at[id]); for (const { i, box } of talk.elements) if (box !== state.elements[i].box) els[i].box = box; }
    const parts = (p) => inDiff(d, p).filter((x) => x.states.includes(id));
    for (const { key, was, now, text, look, into } of parts('edits')) {
      const e = map.has(key) && els[map.get(key).i];
      if (!e) throw new Error(`${d.id}: ${state.id} has no case ${key}`);
      // What fills it goes with it (a picked shape's ring over its button): no case of its own there, and none left behind.
      const at = state.elements[e.i].box;
      for (const x of state.elements) if (x.parent === e.i && near(x.box, at, 0.5)) els[x.i].box = x.box.map((v, i) => v + now[i] - was[i]);
      e.box = e.box.map((v, i) => v + now[i] - was[i]);
      if (text) e.text = text;
      if (look) e.style = { ...e.style, ...look };
      if (into) {
        let box = els.find((x) => x.role === 'dialog' && x.label === into.label);
        if (!box) els.push(box = { i: els.length, tag: 'div', role: 'dialog', ...into, style: {} });
        e.parent = box.i;
      }
    }
    for (const { of, by, grow = 0 } of parts('inside')) for (const { i } of popup(state.elements, of)) {
      const [x, y, w, h] = els[i].box;
      els[i].box = [x + by[0], y + by[1], w, near(state.elements[i].box, of) ? h + grow : h];
    }
    for (const u of parts('unplaced')) { zone = u.zone; for (const { i } of popup(state.elements, u.of)) els[i].unplaced = true; }
    for (const w of parts('whole')) list = { ...w, names: withOwn(w), seen: w.seen[id] };
    // A name the list changes counts in every state it stands in, also one that does not score it: the Voice row's
    // new «Helix» is the first of that name, so the voice's own card is the second.
    if (state.changed) for (const x of inDiff(d, 'edits')) if (x.text && !x.states.includes(id) && map.has(x.key)) els[map.get(x.key).i].text = x.text;
    for (const { key } of parts('gone')) {
      const e = map.get(key);
      if (!e) throw new Error(`${d.id}: ${state.id} has no case ${key}`);
      gone.push(goneCase(key, state));
      // One line takes one case. What it holds and has a case of its own stays checked, corrected or not, unless it has a
      // line too (a foot is gone, its buttons are not); only what no case ever looked at goes with it.
      const cases = new Set([...map.values(), ...boxElements(state, { oracle: true }).map((b) => b.e)]);
      for (const x of state.elements) if (x === e || (!cases.has(x) && ancestors(state.elements, x).includes(e))) els[x.i].box = [x.box[0], x.box[1], 0, 0];
    }
  }
  const out = { ...state, elements: els, ...(zone && { zone }), ...(list && { list }), ...(talk && { talk }), ...(known.length && { known }) };
  // What a hover state scores, by its new name where the name changed. A gone case is scored as gone, below.
  if (state.changed) {
    const keyOf = new Map([...caseMap(out)].map(([key, e]) => [e.i, key]));
    out.changed = state.changed.filter((k) => !gone.some((g) => g.key === k)).map((k) => keyOf.get(map.get(k)?.i) ?? k);
  }
  out.gone = gone.filter((g) => !state.changed || state.changed.includes(g.key));
  return out;
}

export const built = (list = DIFFERENCES) => list.filter((d) => d.built);
export const waiting = (list = DIFFERENCES) => list.filter((d) => !d.built);

const rgba = (c) => (/^rgba?\(([^)]*)\)$/.exec(c || '')?.[1].split(',').map(Number)) ?? [0, 0, 0, 0];
/** A colour read from a picture against one of ours: as drawn, over the 18 grey both sides sit on, within 4 of 255. */
const looksLike = (css, seen, ground = 18) => { const [r, g, b, a = 1] = rgba(css); return [r, g, b].every((v, i) => Math.abs(v * a + ground * (1 - a) - seen[i]) <= 4); };

// A probe looks at one place, by what is drawn there and never by a name: a control, an icon, or a small fill.
const KIND = {
  control: (s) => controls(s).map((c) => c.e),
  icon: (s) => s.elements.filter((e) => e.tag === 'svg' || (e.tag === 'i' && !e.text)),
  fill: (s) => s.elements.filter((e) => e.box[2] <= 20 && e.style?.['background-color'] && (rgba(e.style['background-color'])[3] ?? 1) > 0),
};
// How far a probe's place is from the 1040 window's, by the edge it hangs on; null with no panel to hang on.
const shift = (p, aside) => (p.side === 'left' ? 0 : !aside ? null : p.side === 'panel' ? aside.box[0] - 720 : aside.box[0] + aside.box[2] - 1040);
/** null when `want` is what the state draws at the probe's place, else why not. */
export function probe(p, want, state, tol = 1) {
  const aside = state.elements.find((e) => e.tag === 'aside' && e.label === 'Conversation details' && !e.notJudged);
  const dx = shift(p, aside);
  if (dx === null) return 'no panel';
  const [ax, ay, aw, ah] = p.area;
  const there = KIND[p.kind](state).filter(({ box: [x, y, w, h] }) => w > 0 && h > 0 && x + w / 2 >= ax + dx && x + w / 2 <= ax + dx + aw && y + h / 2 >= ay && y + h / 2 <= ay + ah);
  const say = (e) => `${e.box.map((v) => Math.round(v * 10) / 10).join(',')} ${e.style?.['background-color'] ?? ''}`.trim();
  if (!want) return there.length ? `drawn at ${say(there[0])}, and there should be none` : null;
  if (!there.length) return 'missing';
  if (want.any) return null;
  const box = want.box.map((v, i) => (i ? v : v + dx));
  // Its fill may be drawn by the element itself or by one in the very same place (1.3.0's Search disc is a div).
  const fits = (e) => {
    const d = e.box.map((v, i) => v - box[i]);
    // An icon by its centre, as box-cases.mjs has it: its box is its glyph box, padding and all.
    const off = p.kind === 'icon' ? [d[0] + d[2] / 2, d[1] + d[3] / 2] : [d[0], d[1], d[0] + d[2], d[1] + d[3]];
    return off.every((v) => Math.abs(v) <= tol + 1e-6) && (!want.fill || state.elements.some((x) => near(x.box, e.box, 0.5) && looksLike(x.style?.['background-color'], want.fill)));
  };
  return there.length === 1 && fits(there[0]) ? null : `${there.map(say).join(' and ')}, not ${box.join(',')}${want.fill ? ` rgb(${want.fill.join(', ')})` : ''}`;
}
// What 1.11.1 draws and 1.3.0 has nothing of (`added`): ours must have it at that very place, a word by its case, else a painted box.
const addedIn = (d, state) => (state.changed ? [] : (d.added || []).filter((x) => x[2].includes(short(state))).map(([what, box, , key]) => ({ what, box, key })));
const painted = ({ box, key }, state) => (key ? namedElements(state).filter((c) => c.key === key) : boxElements(state)).some(({ e }) => near([e.box[0], e.box[1], e.box[0] + e.box[2], e.box[1] + e.box[3]], [box[0], box[1], box[0] + box[2], box[1] + box[3]]));
const probesIn = (d, state) => (state.changed ? [] : inDiff(d, 'probes').filter((p) => p.states.includes(short(state))));

/** The names our list must hold: the captures', with each row of our `own` right after the one it names. */
export const withOwn = ({ names, own = [] }) => own.reduce((all, { name, after }) => all.toSpliced(all.indexOf(after) + 1, 0, name), names);
// The rows of a list in a state, in page order, each with its name.
const rowsOf = (state, row) => state.elements.filter((e) => e.role === row).map((e) => ({ e, name: innerText(state.elements, e) ?? '' }));
/** A list read whole: ours holds the same names, in the same order, and no others, and the row the capture shows is in sight, in every box that scrolls it and in the window. Ours is read whole (collect.mjs `whole`). */
function listCases({ row: role, names, seen }, ours) {
  const rows = rowsOf(ours, role), at = names.findIndex((n, i) => rows[i]?.name !== n), row = rows.find((r) => r.name === seen)?.e;
  const same = at < 0 && rows.length === names.length;
  const views = row ? [[0, 0, ...ours.viewport.slice(0, 2)], ...ancestors(ours.elements, row).filter((a) => a.scroll).map((a) => a.box)] : [];
  const inSight = row && views.every((v) => row.box[1] >= v[1] - 1 && row.box[1] + row.box[3] <= v[1] + v[3] + 1);
  return [
    { key: 'list:names', pass: same, why: same ? undefined : `${rows.length} rows, not ${names.length}${at < 0 ? '' : `; row ${at + 1} is ${rows[at]?.name || 'missing'}, not ${names[at]}`}` },
    { key: `list:${seen} in sight`, pass: !!inSight, why: inSight ? undefined : row ? `scrolled away, at y ${row.box[1]}` : 'missing' },
  ];
}
/** A gone case as it is looked for: a named one by its name, a box (which has none) by its place and size. */
const goneCase = (key, state) => { const { box } = caseMap(state).get(key); return { key, box, name: namedElements(state).find((c) => c.key === key)?.name ?? null }; };
/** Whether a page still draws it. By name and place: Settings has a Language row of its own, over the panel's. */
const still = (g, state) => (g.name === null ? boxElements(state) : namedElements(state)).some(({ name, e }) => [0, 1].every((i) => Math.abs(e.box[i] + e.box[i + 2] / 2 - g.box[i] - g.box[i + 2] / 2) <= 12) && (g.name === null ? near(e.box, g.box, 12) : name === g.name));
/** The checks of a captured state that its view no longer makes and no `gone` line names: none may be. */
export function lostCases(state, view) {
  const now = scored(view), gone = new Set((view.gone || []).map((g) => g.key));
  return [...scored(state)].filter(([i, key]) => !now.has(i) && !gone.has(key)).map(([, key]) => key);
}
/** The recorded checks of a state that a new run no longer makes, by name: a count alone lets three new ones hide one that
 *  is lost. One may go only by a line in the list: gone there, renamed there, or dropped there with its reason. An extra box
 *  of ours is no check but a red. A `gone` the record had already explains nothing new: the check was made beside it. */
export function missingChecks(recorded, now, captured, list = DIFFERENCES, dropped = DROPPED) {
  const have = new Set(now), view = scored(onto(captured, built(list)));
  const moved = new Set([...scored(captured)].filter(([i, key]) => (view.has(i) ? view.get(i) !== key && have.has(view.get(i)) : have.has(`gone:${key}`) && !recorded.includes(`gone:${key}`))).map(([, key]) => key));
  return recorded.filter((k) => !have.has(k) && !k.startsWith('box:extra ') && !moved.has(k) && !dropped.some(([key, ids, why]) => key === k && why && ids.includes(short(captured))));
}
/** Gate A's extra cases for what is built: each probe, and each thing 1.11.1 no longer draws. */
export function builtCases(view, ours, list = DIFFERENCES) {
  const one = (key, why) => ({ key, pass: !why, why: why || undefined });
  return [
    ...(view.list ? listCases(view.list, ours) : []),
    ...(view.gone || []).map((g) => one(`gone:${g.key}`, still(g, ours) ? 'still drawn: 1.11.1 has none here' : null)),
    ...built(list).flatMap((d) => probesIn(d, view).map((p) => one(`1.11.1:${p.name}`, probe(p, p.now, ours)))),
    ...built(list).flatMap((d) => addedIn(d, view).map((x) => one(`1.11.1:${x.what}`, painted(x, ours) ? null : `nothing drawn at ${x.box}`))),
  ];
}
/** Gate A's cases for one measured state, by a view of its capture: names, conversation, cards, boxes, and what is built.
 *  The conversation and its cards are read from the capture itself, with its column where the list has it (`talk`): nothing
 *  else in decision 0014's list touches them, and a row it moves into a dialog has a parent after it, which their reader refuses. */
export const scorer = (captured, ours, tol = 1, list = DIFFERENCES) => (view) => [
  ...namedCases(view, ours, tol),
  ...(captured.changed ? [] : [...transcriptCases(view.talk ?? captured, ours), ...cardCases(view.talk ?? captured, ours), ...boxCases(view, ours, tol)]),
  ...builtCases(view, ours, list),
];
/** The inventory's extra controls: a built probe that is a control, owned by the difference's item. */
export const builtControls = (state, ours, list = DIFFERENCES) => built(list).flatMap((d) => probesIn(d, state).filter((p) => p.kind === 'control' && p.now).map((p) => ({ name: p.name, item: d.item, ours: !!ours && !probe(p, p.now, ours) })));

/** What does not fit between the list and one measured state of ours. `score(view)` gives Gate A's cases for a view.
 *  1. The app already shows 1.11.1's look: the entry is not needed as «not built» any more.
 *  2. A probed place shows neither look: a gear in the wrong place.
 *  And for what is built: every case it changes must pass. The gate's pass count alone would let a wrong one
 *  through, since a new case that fails lowers nothing. */
export function fitProblems(state, ours, score, list = DIFFERENCES) {
  const out = [], done = built(list);
  const now = onto(state, done), reds = score(now).filter((c) => !c.pass), failing = new Set(reds.map((c) => c.key));
  // A difference's cases by the keys they have in a view (a changed text changes the key).
  const keysIn = (d, view) => { const at = casesOf(d, state).map((k) => caseMap(state).get(k)?.i); return new Set([...caseMap(view)].filter(([, e]) => at.includes(e.i)).map(([k]) => k)); };
  for (const d of done) {
    const keys = keysIn(d, now), extra = new Set([...probesIn(d, state).map((p) => `1.11.1:${p.name}`), ...addedIn(d, state).map((x) => `1.11.1:${x.what}`), ...inDiff(d, 'gone').map((x) => `gone:${x.key}`)]);
    for (const c of reds) if (keys.has(c.key) || extra.has(c.key) || (d.whole && c.key.startsWith('list:')) || (d.column?.at[short(state)] && /^(bubble:.* place$|card#)/.test(c.key))) out.push(`${d.id}: ${state.id} is marked built and is not as in 1.11.1: ${c.key}: ${c.why}`);
  }
  for (const d of waiting(list)) {
    for (const p of probesIn(d, state)) {
      const old = probe(p, p.was, ours);
      if (!old) continue;
      out.push(probe(p, p.now, ours) ? `${d.id}: ${p.name} is neither 1.3.0's nor 1.11.1's: ${old}` : `${d.id}: ${p.name} already looks as in 1.11.1: set built: true in scripts/lib/grok-1.11.1.mjs`);
    }
    // Only an entry whose cases stopped passing on the old look can be built already.
    if (!casesOf(d, state).some((k) => failing.has(k))) continue;
    const view = onto(state, [...done, d]);
    const bad = new Set(score(view).filter((c) => !c.pass).map((c) => c.key));
    if (![...keysIn(d, view)].some((k) => bad.has(k)) && !(view.gone || []).some((g) => bad.has(`gone:${g.key}`))) out.push(`${d.id}: ${state.id} already looks as in 1.11.1: set built: true in scripts/lib/grok-1.11.1.mjs`);
  }
  return out;
}

/** The list against the captures, no app needed: every entry named, dated, true of its capture, and needed. */
export function listProblems(states, list = DIFFERENCES) {
  const out = [], byId = new Map(states.map((s) => [short(s), s]));
  const ids = new Set();
  for (const d of list) {
    const say = (x) => out.push(`${d.id}: ${x}`);
    if (ids.has(d.id)) say('listed twice');
    ids.add(d.id);
    if (typeof d.built !== 'boolean' || !d.item || !d.says || !d.shows || !d.picture || !/^\d{4}-\d\d-\d\d$/.test(d.date || '')) say('needs built, item, says, shows, picture and date');
    let n = 0;
    for (const part of ['edits', 'gone', 'inside', 'unplaced', 'whole', 'probes']) for (const x of inDiff(d, part)) {
      const what = x.key ?? x.name ?? (x.of ? `the pop-up at ${x.of}` : `the ${x.role}`);
      if (!x.states?.length) say(`${what}: names no state`);
      for (const id of x.states || []) {
        const s = byId.get(id);
        if (!s) { say(`${what}: no captured state ${id}`); continue; }
        if (/GrokBot 1\.(1[1-9]|[2-9]\d)\./.test(s.version)) { say(`${what}: ${id} is captured on ${s.version} itself: remove it from the list`); continue; }
        n++;
        if (part === 'probes') {
          const old = probe(x, x.was, s);
          if (old) say(`${x.name}: 1.3.0 is not as listed in ${id}: ${old}`);
          if (!probe(x, x.now, s)) say(`${x.name}: ${id} already has 1.11.1's look: no difference, remove it`);
        } else if (part === 'edits' || part === 'gone') {
          const e = caseMap(s).get(x.key);
          if (!e || (s.changed && !s.changed.includes(x.key))) { say(`${x.key}: not a case in ${id}`); continue; }
          if (part === 'gone' && !x.why) say(`${x.key}: say why it is gone`);
          if (part === 'gone' && !still(goneCase(x.key, s), s)) say(`${x.key}: its check passes on ${id} as captured, so it can never fail: look for it by a probe`);
          // Other widths keep the height and the size of all but the panel's own width.
          const same = s.viewport[0] === 1040 || d.column ? [0, 1, 2, 3] : [1, 3];
          if (same.some((i) => Math.abs(e.box[i] - x.was[i]) > 1)) say(`${x.key}: 1.3.0 says ${e.box} in ${id}, not ${x.was}`);
          if ('ours' in x && (!(x.look || x.text) || !x.ours)) say(`${x.key}: say which look or words are ours, and why`);
          for (const [k, v] of Object.entries(x.look || {})) if (e.style[k] === v) say(`${x.key}: ${id} already has that ${k}: no difference, remove it`);
        } else if (part === 'whole') {
          // A row half out of the window can be captured without its name.
          const rows = rowsOf(s, x.row).map((r) => r.name).filter(Boolean), from = x.names.indexOf(rows[0]);
          if (!rows.length || x.names.slice(from, from + rows.length).join('|') !== rows.join('|')) say(`${what}: ${id} has other names than listed`);
          if (!rows.includes(x.seen[id])) say(`${what}: ${id} does not show ${x.seen[id]}`);
        } else if (!popup(s.elements, x.of).length) say(`${what}: not in ${id}`);
      }
      // The captures together show every name on the list, so none is made up.
      if (part === 'whole') { const got = new Set(x.states.flatMap((id) => (byId.has(id) ? rowsOf(byId.get(id), x.row).map((r) => r.name) : []))); for (const n of x.names) if (!got.has(n)) say(`${what}: no capture shows ${n}`);
        // A row of ours is named as ours, and never one the captures have.
        for (const o of x.own ?? []) { if (!o.why || !x.names.includes(o.after)) say(`${what}: say why ${o.name} is ours, and after which row`); if (got.has(o.name)) say(`${what}: ${o.name} is in the captures: it is not ours`); } }
      // No difference beyond Gate A's tolerance is no entry; and no state that scores the case may be left out.
      if (part === 'edits' && !x.text && !x.look && near([x.now[0], x.now[1], x.now[0] + x.now[2], x.now[1] + x.now[3]], [x.was[0], x.was[1], x.was[0] + x.was[2], x.was[1] + x.was[3]])) say(`${x.key}: now is within 1 of was: no difference, remove it`);
    }
    // The column: true of the captures, in the same middle, and every state it was wider in.
    if (d.column) for (const [id, s] of byId) {
      const { widest, at } = d.column, is = columnOf(s), x = at[id];
      if (!x) { if (is?.[1] > widest + 1) say(`the column: ${id} has it ${is[1]} wide and is not listed`); continue; }
      n++;
      if (!is || !near(is, x.was)) say(`the column: 1.3.0 says ${is} in ${id}, not ${x.was}`);
      if (x.was[1] <= widest + 1 || x.now[1] !== widest) say(`the column: ${id} goes from ${x.was[1]} to ${x.now[1]} wide, and the widest is ${widest}`);
      if (Math.abs(x.was[0] + x.was[1] / 2 - x.now[0] - x.now[1] / 2) > 1) say(`the column: in ${id} its middle has moved`);
    }
    for (const id of Object.keys(d.column?.at ?? {})) if (!byId.has(id)) say(`the column: no captured state ${id}`);
    // What stood at an added box's place may have moved away, by the same entry.
    for (const [what, box, at, key] of d.added || []) for (const id of at?.length ? at : [null]) {
      const s = byId.get(id);
      if (!s) say(`${what}: no captured state ${id}`);
      else if (!out.length && painted({ box, key }, onto(s, [d]))) say(`${what}: ${id} has it there already: no difference, remove it`);
    }
    if (!n) say('changes no case in any state');
    const named = new Map();
    for (const part of ['edits', 'gone']) for (const x of inDiff(d, part)) named.set(x.key, new Set([...(named.get(x.key) || []), ...x.states]));
    // A name stands for one thing in a window: every dialog has its Close, so one at another place in the same window is not this one.
    const were = (key) => ['edits', 'gone'].flatMap((part) => inDiff(d, part)).filter((x) => x.key === key);
    const another = (key, s) => were(key).every((x) => x.states.every((id) => byId.get(id)?.viewport.join() === s.viewport.join()) && !near(caseMap(s).get(key).box, x.was));
    // A column that is no wider than the widest is where it was, and the message box with it.
    const asBefore = (s) => d.column && columnOf(s)?.[1] <= d.column.widest + 1;
    for (const [key, has] of named) for (const [id, s] of byId) if (!has.has(id) && !asBefore(s) && caseMap(s).has(key) && (!s.changed || s.changed.includes(key)) && !another(key, s)) say(`${key}: ${id} scores it too and is not listed`);
  }
  // Nothing is taken out of the gate unsaid: each difference alone, and all of them together.
  if (!out.length) for (const some of [...list.map((d) => [d]), list]) for (const s of states) for (const key of lostCases(s, onto(s, some))) out.push(`${some.length === 1 ? some[0].id : 'the list'}: ${short(s)} is no longer checked for ${key}, and no line says it is gone`);
  return out;
}
