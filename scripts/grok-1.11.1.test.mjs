// Decision 0014's list (lib/grok-1.11.1.mjs): it is true of the captures, it changes nothing while nothing is built,
// and once something is built only 1.11.1's look passes. The app is stood in for by the captures themselves.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { path, readState } from './lib/data.mjs';
import { controls } from './lib/controls.mjs';
import { inZone } from './lib/box-cases.mjs';
import { DIFFERENCES, SEEN } from './lib/grok-1.11.1.mjs';
import { builtCases, builtControls, casesOf, fitProblems, judged, listProblems, onto, scorer } from './lib/versions.mjs';

const states = readdirSync(path('fixtures', 'states')).filter((f) => f.endsWith('.json')).map((f) => judged(readState(f)));
const get = (id) => states.find((s) => s.id === `oracle-${id}`);
const as = (built) => DIFFERENCES.map((d) => ({ ...d, built: built === true || built.includes(d.id) }));
const none = as([]), all = as(true);
const done = (list) => list.filter((d) => d.built);
// Ours draws its icons as pictures: an empty <i> paints on the oracle's side only (lib/box-cases.mjs).
const copy = (s) => ({ ...s, elements: s.elements.map((e) => ({ ...e, ...(e.tag === 'i' && !e.text && e.box[2] >= 20 && { tag: 'img' }) })) });
const score = (state, ours, list) => scorer(state, ours, 1, list); // the gate's own
const run = (state, ours, list) => score(state, ours, list)(onto(state, done(list)));
const reds = (cases) => cases.filter((c) => !c.pass).map((c) => c.key);

// In a page a box comes before what it holds; the list lays a row into a dialog that comes after it.
function inPageOrder(state) {
  const order = [], seen = new Set();
  const put = (e) => { if (seen.has(e)) return; seen.add(e); if (e.parent !== undefined) put(state.elements[e.parent]); order.push(e); };
  state.elements.forEach(put);
  const at = new Map(order.map((e, i) => [e.i, i]));
  return { ...state, elements: order.map((e) => ({ ...e, i: at.get(e.i), ...(e.parent !== undefined && { parent: at.get(e.parent) }) })) };
}

// An app that shows 1.11.1: the capture with the whole list laid over it, and what the probes look for drawn in.
function app1111(state, list = all) {
  const ours = inPageOrder(copy(onto(state, done(list))));
  const aside = ours.elements.find((e) => e.tag === 'aside' && e.label === 'Conversation details');
  for (const p of state.changed ? [] : done(list).flatMap((d) => d.probes || []).filter((x) => x.states.includes(state.id.slice(7)))) {
    const dx = p.side === 'left' ? 0 : p.side === 'panel' ? aside.box[0] - 720 : aside.box[0] + aside.box[2] - 1040;
    if (p.was) for (const e of ours.elements) { const c = [e.box[0] + e.box[2] / 2 - dx, e.box[1] + e.box[3] / 2]; if (e.box[2] <= 20 && Math.hypot(c[0] - p.was.box[0] - p.was.box[2] / 2, c[1] - p.was.box[1] - p.was.box[3] / 2) < 1) e.box = [e.box[0], e.box[1], 0, 0]; }
    if (p.now) ours.elements.push({ i: ours.elements.length, parent: p.side === 'left' ? 0 : aside.i, tag: p.kind === 'control' ? 'button' : 'span', label: p.kind === 'control' ? 'Bot settings' : undefined, box: [p.now.box[0] + dx, ...p.now.box.slice(1)], style: { 'background-color': `rgb(${p.now.fill.join(', ')})` } });
  }
  return ours;
}

test('every entry is named, dated, true of its capture, complete over the states, and needed', () => {
  assert.deepEqual(listProblems(states), []);
  assert.ok(DIFFERENCES.length && SEEN.length);
  for (const x of SEEN) assert.ok(x.length === 3 && x.every(Boolean), `${x[0]}: say what, where and why it is not judged`);
});

test('an entry that is wrong, incomplete or not needed is refused', () => {
  const [d] = DIFFERENCES.filter((x) => x.id === 'rail-buttons');
  const edit = (f) => { const e = structuredClone(d); f(e); return listProblems(states, [e]).join('\n'); };
  assert.match(edit((e) => { e.edits[0][1] = [29.8, 620, 28, 28]; }), /1\.3\.0 says/);
  assert.match(edit((e) => { e.edits[0][2] = [29.8, 630.5, 28, 28]; }), /no difference, remove it/);
  assert.match(edit((e) => { e.edits[0][3].states.pop(); }), /scores it too and is not listed/);
  assert.match(edit((e) => { e.edits[0][3].states.push('gone-state'); }), /no captured state/);
  assert.match(edit((e) => { e.edits[0][0] = 'control:No such'; }), /not a case/);
  assert.match(edit((e) => { delete e.date; }), /picture and date/);
  const later = states.map((s) => (s.id === 'oracle-turn-1040' ? { ...s, version: 'GrokBot 1.11.1' } : s));
  assert.match(listProblems(later, [d]).join('\n'), /captured on GrokBot 1\.11\.1 itself/);
});

test('with nothing built, every state is judged exactly as before', () => {
  for (const s of states) {
    assert.equal(onto(s, done(none)), s);
    assert.deepEqual(fitProblems(s, s, score(s, s, none), none), []);
  }
});

test('with everything built, 1.11.1 passes and 1.3.0 fails, and no case is lost', () => {
  for (const s of states) {
    const ours = app1111(s), before = run(s, s, none), after = run(s, ours, all);
    assert.deepEqual(reds(after), [], s.id);
    assert.ok(after.length >= before.length, `${s.id}: ${before.length} cases, then ${after.length}`);
    // The language list's end holds nothing but its rows, whose place on 1.11.1 is not recorded: either place passes.
    if (all.some((d) => casesOf(d, s).length) && s.id !== 'oracle-language-picker-end') assert.ok(reds(run(s, s, all)).length, `${s.id}: 1.3.0's look still passes`);
  }
});

test('each difference can be built on its own', () => {
  for (const d of DIFFERENCES) {
    const list = as([d.id]);
    for (const s of states) {
      const ours = app1111(s, list);
      assert.deepEqual(reds(run(s, ours, list)), [], `${d.id} in ${s.id}`);
      assert.deepEqual(fitProblems(s, ours, score(s, ours, list), list), [], `${d.id} in ${s.id}`);
    }
    // Built in the app and still listed as not built: some state says so.
    assert.ok(states.some((s) => { const ours = app1111(s, list); return fitProblems(s, ours, score(s, ours, none), none).some((x) => x.startsWith(`${d.id}: `) && x.includes('set built: true')); }), `${d.id}: a built one is not noticed`);
  }
});

test('the gear: its own place passes, another is refused, built or not', () => {
  const s = get('turn-1040'), at = (x, y) => { const o = app1111(s, as(['panel-gear'])); o.elements.at(-1).box = [x, y, 36, 36]; return o; };
  const list = as(['panel-gear']);
  assert.deepEqual(reds(run(s, at(732, 12), list)), []);
  assert.deepEqual(reds(run(s, at(740, 12), list)), ['1.11.1:Gear']);
  assert.deepEqual(reds(run(s, at(940, 12), list)), ['1.11.1:Gear']);
  assert.match(fitProblems(s, at(740, 12), score(s, at(740, 12), none), none).join(), /neither 1\.3\.0's nor 1\.11\.1's/);
  // Marked built and wrong: refused outright, though no recorded pass count went down.
  assert.deepEqual(fitProblems(s, at(732, 12), score(s, at(732, 12), list), list), []);
  assert.match(fitProblems(s, at(740, 12), score(s, at(740, 12), list), list).join(), /marked built and is not as in 1\.11\.1: 1\.11\.1:Gear/);
  // Drawn as a disc with a clear button over it, as our Search is: the disc is no extra box, in the right place only.
  const disc = (x) => { const o = at(x, 12), b = o.elements.at(-1); o.elements.push({ ...b, i: b.i + 1, tag: 'div', label: undefined }); b.style = {}; return o; };
  assert.deepEqual(reds(run(s, disc(732), list)), []);
  assert.deepEqual(reds(run(s, disc(740), list)).length, 2);
  // The inventory has it too, by place, and says when ours lacks it.
  assert.deepEqual(builtControls(s, at(732, 12), list), [{ name: 'Gear', item: 'F3', ours: true }]);
  assert.deepEqual(builtControls(s, s, list).map((c) => c.ours), [false]);
});

test('the Language row: gone from the panel once built, and found again inside the Voice picker', () => {
  const list = as(['voice-row', 'panel-cards']), s = get('turn-1040'), view = onto(s, done(list));
  assert.ok(!controls(view).some((c) => c.name === 'Language') && controls(view).some((c) => c.name === 'Voice'));
  assert.ok(reds(run(s, s, list)).includes('gone:control:Language'));
  assert.ok(controls(onto(get('voice-picker'), done(list))).some((c) => c.name === 'Language'));
});

test('the open language list: judged by name, size and look; its unrecorded place is counted, not failed', () => {
  const list = as(['voice-row']), s = get('language-picker'), ours = app1111(s, list);
  for (const e of ours.elements) if (e.unplaced) e.box = [e.box[0] - 40, e.box[1] - 30, e.box[2], e.box[3]];
  assert.deepEqual(reds(run(s, ours, list)), []);
  assert.ok(inZone(onto(s, done(list)), ours).length);
  ours.elements.find((e) => e.text === 'Danish').text = 'Dansk';
  assert.deepEqual(reds(run(s, ours, list)), ['span:Danish']);
});

test('the open language list, scrolled: a row out of our window passes only while no row is missing', () => {
  const list = as(['voice-row']), s = get('language-picker-end');
  // Ours hangs `by` lower or higher; what is then wholly outside the window is not in the measurement, as in the page.
  const hung = (by, more = () => {}) => {
    const o = app1111(s, list);
    for (const e of o.elements) if (e.unplaced) { delete e.unplaced; e.box = [e.box[0], e.box[1] + by, e.box[2], e.box[3]]; }
    more(o);
    for (const e of o.elements) if (e.box[1] + e.box[3] < 0 || e.box[1] > 760) e.box = [0, 0, 0, 0];
    return o;
  };
  const named = (o, word) => o.elements.find((e) => e.text === word);
  const reds1 = (o) => reds(run(s, o, list));
  assert.ok(!named(hung(-36), 'Hungarian').box[2] && named(hung(-36), 'Indonesian').box[2]);
  assert.deepEqual(reds1(hung(-36)), []);
  assert.equal(run(s, hung(-36), list).length, run(s, hung(0), list).length); // still a case each, so no count drops
  // Hungarian is missing: the list is a row shorter, wherever it hangs.
  const without = (o) => { named(o, 'Hungarian').box = [0, 0, 0, 0]; o.elements.find((e) => e.role === 'listbox').box[3] -= 34; };
  assert.deepEqual(reds1(hung(-36, without)), ['span:Hungarian']);
  assert.deepEqual(reds1(hung(0, without)), ['span:Hungarian']);
  // The list is as long, but a row in sight is gone or has another name.
  assert.deepEqual(reds1(hung(-36, (o) => { named(o, 'Swedish').text = 'Svenska'; })), ['span:Swedish']);
  assert.deepEqual(reds1(hung(0, (o) => { named(o, 'Hungarian').box = [0, 0, 0, 0]; })), ['span:Hungarian']);
  // No list at all.
  assert.ok(reds1(hung(-36, (o) => { o.elements.find((e) => e.role === 'listbox').role = undefined; })).includes('span:Hungarian'));
});

test('the Voice row reads «Helix» wherever it stands, so the voice\'s own card is the second of that name', () => {
  const s = get('voice-picker-start'), view = onto(s, done(as(['voice-row'])));
  assert.ok(s.changed.includes('span:Helix') && view.changed.includes('span:Helix#2') && !view.changed.includes('span:Helix'));
});
