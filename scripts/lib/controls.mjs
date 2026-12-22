// Named things in a captured state, for Gate A and the inventory. Works on any output of
// scripts/oracle/collect.mjs, the oracle's or ours, so both sides are named the same way.

const CONTROL_TAGS = new Set(['button', 'input', 'textarea', 'select']);
const CONTROL_ROLES = new Set(['button', 'tab', 'combobox', 'textbox', 'switch', 'menuitem', 'checkbox']);

const ancestors = (els, e) => { const out = []; let p = e.parent; while (p !== undefined) { out.push(els[p]); p = els[p].parent; } return out; };
const inArticle = (els, e) => e.role === 'article' || ancestors(els, e).some((a) => a.role === 'article');
// An element's own text as a name. Placeholder words of ours (collect.mjs `placeholder`: a scene's
// stand-in for text the oracle's capture keeps only as a length, O2) are no name: on the oracle's
// side that text is redacted to a textLength, so ours is judged as the same kind, a box of its
// length, and pairs with it by place (box-cases.mjs), never by its words (task-f19cd92181342b3b).
const textOf = (e) => (e.placeholder ? undefined : e.text);
// The first text inside an element, for controls whose name is their content.
export const innerText = (els, e) => els.find((x) => x.i > e.i && textOf(x) && ancestors(els, x).includes(e))?.text;
const isControl = (e) => (CONTROL_TAGS.has(e.tag) || CONTROL_ROLES.has(e.role)) && e.box[2] >= 2 && e.box[3] >= 2;

// A control's name: its label, or its text, with two rules that make a name mean the same
// thing on both sides: a bot's tile in the rail is a "Bot tile" (bot names are data), and a
// picker is named by the label on its row ("Voice", not "Helix"). A picker is a combobox, or an unlabelled
// button that opens a list, menu or dialog (1.2.3's Voice row: a button reading "Helix 1.0x" that opens a dialog).
export function controlName(els, e) {
  const popupButton = e.tag === 'button' && e.popup && e.popup !== 'false' && !e.label;
  if (e.role === 'combobox' || popupButton) {
    // The row's own label: plain text left of the picker, never text inside a control or an
    // open list, menu or dialog lying over the row.
    // On 1.11.1 Language is a row of the Voice dialog: a picker in there is named by text in that dialog, not under it.
    // (Pickers in the other dialogs, Settings' Theme and Accent, stay unnamed: a name would be a new case.)
    const over = (a) => ['listbox', 'option', 'menu', 'menuitem', 'dialog'].includes(a.role);
    const own = ancestors(els, e).filter((a) => a.role === 'dialog' && a.label === 'Voice');
    const overlay = (x) => { const up = [x, ...ancestors(els, x)]; return own.some((o) => !up.includes(o)) || up.some((a) => isControl(a) || (over(a) && !own.includes(a))); };
    const row = els.filter((x) => textOf(x) && !overlay(x) && x.box[0] < e.box[0] && Math.abs((x.box[1] + x.box[3] / 2) - (e.box[1] + e.box[3] / 2)) < 6);
    const rowLabel = row.sort((a, b) => b.box[0] - a.box[0])[0]?.text ?? null;
    if (e.role === 'combobox' || rowLabel) return rowLabel;
  }
  // A label's tail after a comma is a status, not the name: "Open account menu, new update available".
  const label = e.label?.split(', ')[0];
  const inRail = ancestors(els, e).some((a) => a.label === 'Bots');
  if (inRail && e.tag === 'button' && e.box[2] === 54 && label !== 'Open account menu') return 'Bot tile';
  return label || textOf(e) || innerText(els, e) || null;
}

export function controls(state) {
  const els = state.elements;
  const out = [];
  for (const e of els) {
    if (!isControl(e) || inArticle(els, e)) continue;
    const name = controlName(els, e);
    if (name) out.push({ name, e });
  }
  return out;
}

// Gate A's cases: every named element outside the conversation itself. Bubbles, their
// contents and the time line are the conversation's (lengths only, O2) and are left out.
export function namedElements(state) {
  const els = state.elements;
  const counts = new Map();
  const out = [];
  for (const e of els) {
    if (inArticle(els, e) || e.tag === 'time' || e.box[2] < 2 || e.box[3] < 2) continue;
    const name = isControl(e) ? controlName(els, e) : textOf(e) || (e.label && ['aside', 'main', 'header', 'section', 'nav'].includes(e.tag) ? e.label : null);
    if (!name) continue;
    const key = `${isControl(e) ? 'control' : e.tag}:${name}`;
    const n = (counts.get(key) || 0) + 1;
    counts.set(key, n);
    out.push({ key: n > 1 ? `${key}#${n}` : key, name, e });
  }
  return out;
}

const STYLE_KEYS = ['background-color', 'color', 'border-radius', 'font-size', 'font-weight', 'line-height'];
const DEFAULTS = { 'background-color': 'rgba(0, 0, 0, 0)', 'border-radius': '0px' };
const outOfSight = ({ unplaced: { list, down }, box }, ours, tol) => ours.elements.some((l) => {
  if (l.role !== 'listbox' || Math.abs(l.box[3] - list) > tol) return false;
  const y = l.box[1] + down; // where the row is in our list; the instrument leaves out what is wholly outside the window
  return y + box[3] <= tol || y >= ours.viewport[1] - tol;
});
/** Gate A's named cases: the same name on ours, its box within `tol` on every edge, the same look.
 *  An `unplaced` one (decision 0014's list: its place on 1.11.1 is not recorded) is judged by its size and look.
 *  With its list in another place such a row can be scrolled out of the window, where neither side is measured. It
 *  passes then, on what is measured: our list is as long as theirs, so no row is missing, and the row's place in it is
 *  outside our window. A row that is missing, or has another name in sight, fails. */
export function namedCases(theirs, ours, tol) {
  const mine = new Map(namedElements(ours).map((c) => [c.key, c]));
  return namedElements(theirs).filter(({ key }) => !theirs.changed || theirs.changed.includes(key)).map(({ key, e }) => {
    const m = mine.get(key);
    if (!m) return e.unplaced && outOfSight(e, ours, tol) ? { key, pass: true, why: 'out of sight in ours, in a list as long' } : { key, pass: false, why: 'missing' };
    const d = e.box.map((v, i) => Math.round((m.e.box[i] - v) * 10) / 10);
    const edges = e.unplaced ? [d[2], d[3]] : [d[0], d[1], d[0] + d[2], d[1] + d[3]];
    const why = [];
    if (edges.some((x) => Math.abs(x) > tol)) why.push(`box off by ${d.join(',')}`);
    for (const k of STYLE_KEYS) {
      const a = e.style[k] ?? DEFAULTS[k], b = m.e.style[k] ?? DEFAULTS[k];
      if (a !== b) why.push(`${k} ${b ?? '—'} ≠ ${a ?? '—'}`);
    }
    return { key, pass: !why.length, why: why.join('; ') || undefined };
  });
}

// Does an item claim this control? An entry is a name, or a /pattern/ for a family of controls
// whose names are data (a voice's preview button, a colour swatch).
export function claims(item, name) {
  return (item.controls || []).some((c) => (c.startsWith('/') && c.endsWith('/') ? new RegExp(c.slice(1, -1)).test(name) : c === name));
}

// Boxes Gate A does not score yet (task-9350f7d5eee2c573; report only, no case, no record): every
// element of 20x20 or more outside the conversation that namedElements does not name and that holds
// no named element (a wrapper is measured through what it holds). An unlabelled picture, a stage, a
// role=group div. In oracle-picture-viewer the viewer's picture (img 436,213 256x256) is one.
export function unscoredBoxes(state) {
  const els = state.elements;
  const named = new Set(namedElements(state).map(({ e }) => e.i));
  const holder = new Set();
  for (const e of els) if (named.has(e.i)) for (const a of ancestors(els, e)) holder.add(a.i);
  return els.filter((e) => e.box[2] >= 20 && e.box[3] >= 20 && !named.has(e.i) && !holder.has(e.i) && !inArticle(els, e));
}
