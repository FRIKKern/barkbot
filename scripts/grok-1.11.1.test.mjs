// Decision 0014's list (lib/grok-1.11.1.mjs): it is true of the captures, it changes nothing while nothing is built,
// and once something is built only 1.11.1's look passes. The app is stood in for by the captures themselves.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { path, readState } from './lib/data.mjs';
import { controls, namedElements } from './lib/controls.mjs';
import { boxElements, inZone } from './lib/box-cases.mjs';
import { DIFFERENCES, SEEN } from './lib/grok-1.11.1.mjs';
import { builtCases, builtControls, casesOf, fitProblems, judged, listProblems, lostCases, missingChecks, onto, scorer, withOwn } from './lib/versions.mjs';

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

// Our language list as the gate reads it: every row, in a box that scrolls. `y` is where the list starts, `see` what of it shows.
const [LISTED, { names: VOICES }] = DIFFERENCES.find((d) => d.id === 'voice-row').whole;
const LANGUAGES = withOwn(LISTED); // the captures' 29 and our own Norwegian
function hang(ours, { names = LANGUAGES, y, see }) {
  const pick = (f) => ({ ...ours.elements.find(f) }), of = pick((e) => e.role === 'listbox'), text = pick((e) => e.unplaced && e.text), option = pick((e) => e.role === 'option');
  for (const e of ours.elements) if (e.unplaced) Object.assign(e, { box: [0, 0, 0, 0], role: undefined, text: undefined });
  const add = (e) => ours.elements.push({ ...e, i: ours.elements.length, unplaced: true }) - 1;
  const box = add({ ...of, parent: add({ tag: 'div', parent: 0, box: [785.5, see[0], 230.9, see[1]], style: {}, scroll: 'y' }), box: [785.5, y, 223.9, names.length * 34 + 10] });
  names.forEach((name, n) => add({ ...text, text: name, parent: add({ ...option, parent: box, box: [785.5, y + 6 + n * 34, 223.9, 32] }), box: [799.5, y + 12 + n * 34, name === 'Auto-detect' ? 163.9 : 195.9, 20] }));
  return ours;
}

// Our voice grid as the gate reads it: every card, two to a row, 92 from one row to the next. `y` is the first row's place.
const ROW = (e) => e.role === 'radio' || (e.tag === 'button' && /^Play the /.test(e.label || ''));
function grid(ours, { names = VOICES, by = 0 } = {}) {
  const els = ours.elements, under = (e, a) => { for (let p = e.parent; p !== undefined; p = els[p].parent) if (els[p] === a) return true; return false; };
  const cards = els.filter((e) => e.role === 'radio').map((e) => ({ e, words: els.filter((x) => x.text && under(x, e)) })), known = cards.find((c) => c.words.length);
  const y = known.e.box[1] - 92 * Math.floor(VOICES.indexOf(known.words[0].text) / 2) + by, group = els.find((e) => e.role === 'radiogroup');
  const old = els.map((e) => ({ ...e })), plays = old.filter((e) => e.role !== 'radio' && ROW(e));
  for (const e of els) if (e !== group && under(e, group)) Object.assign(e, { box: [0, 0, 0, 0], role: undefined, text: undefined, label: undefined });
  const add = (e, at, parent) => els.push({ ...e, box: [at[0], at[1], e.box[2], e.box[3]], i: els.length, parent }) - 1;
  names.forEach((name, n) => {
    const c = cards.findIndex((x) => x.words.length && old[x.words[0].i].text === name), from = c < 0 ? cards.indexOf(known) : c, x = 724.5 + 146 * (n % 2), top = y + 92 * Math.floor(n / 2);
    const words = cards[from].words.map((w) => old[w.i]), card = add({ ...old[cards[from].e.i], ...(c < 0 && { style: {} }) }, [x, top], group.i);
    words.forEach((w, k) => add(c < 0 ? { ...w, text: k ? `${name}'s line` : name } : w, [x + 13, top + 37 + 18 * k], card));
    add({ ...plays[0], label: `Play the ${name} preview` }, [x + 102, top + 12], group.i);
  });
  return ours;
}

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
  if (ours.list?.role === 'radiogroup') grid(ours);
  if (ours.list?.role === 'listbox') { hang(ours, state.act ? { y: -523.5, see: [146.5, 360] } : { y: 146.5, see: [146.5, 360] }); for (const e of ours.elements) delete e.scroll; }
  const aside = ours.elements.find((e) => e.tag === 'aside' && e.label === 'Conversation details');
  for (const p of state.changed ? [] : done(list).flatMap((d) => d.probes || []).filter((x) => x.states.includes(state.id.slice(7)))) {
    const dx = p.side === 'left' ? 0 : p.side === 'panel' ? aside.box[0] - 720 : aside.box[0] + aside.box[2] - 1040;
    if (p.was) for (const e of ours.elements) { const c = [e.box[0] + e.box[2] / 2 - dx, e.box[1] + e.box[3] / 2]; if (e.box[2] <= 20 && Math.hypot(c[0] - p.was.box[0] - p.was.box[2] / 2, c[1] - p.was.box[1] - p.was.box[3] / 2) < 1) e.box = [e.box[0], e.box[1], 0, 0]; }
    if (p.now) ours.elements.push({ i: ours.elements.length, parent: p.side === 'left' ? 0 : aside.i, tag: p.kind === 'control' ? 'button' : 'span', label: p.kind === 'control' ? 'Bot settings' : undefined, box: [p.now.box[0] + dx, ...p.now.box.slice(1)], style: p.now.fill ? { 'background-color': `rgb(${p.now.fill.join(', ')})` } : {} });
  }
  for (const [what, box, , key] of state.changed ? [] : done(list).flatMap((d) => d.added || []).filter((x) => x[2].includes(state.id.slice(7)))) {
    const own = ours.elements.find((e) => e.role === 'dialog') ?? ours.elements[0];
    ours.elements.push({ i: ours.elements.length, parent: own.i, tag: key ? key.split(':')[0] : 'div', box, style: { 'background-color': 'rgb(80, 80, 80)' }, ...(key ? { text: key.split(':')[1] } : { what }) });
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

test('our own name stands in three places instead of Grok Bot: each keeps its check, by the new words, and the old words fail', () => {
  const d = DIFFERENCES.find((x) => x.id === 'our-name'), list = as(['our-name']);
  for (const [id, was, now] of [['account-menu', ['control:Get Grok Bot for mobile', 'span:Get Grok Bot for mobile'], ['control:Get BarkBot for mobile', 'span:Get BarkBot for mobile']], ['get-mobile', ['h2:Grok Bot on your phone'], ['h2:BarkBot on your phone']], ['settings-updates', ['h3:Grok Bot updates'], ['h3:BarkBot updates']]]) {
    const s = get(id), before = run(s, s, none).map((c) => c.key), after = run(s, copy(onto(s, [d])), list);
    assert.deepEqual([before.filter((k) => !after.some((c) => c.key === k)), after.map((c) => c.key).filter((k) => !before.includes(k))], [was, now], `${id}: these names, and nothing else`);
    assert.deepEqual(reds(after), [], id);
    assert.deepEqual(reds(run(s, copy(s), list)), now, `${id}: with the old words exactly these fail`);
    assert.deepEqual(missingChecks(before, after.map((c) => c.key), s, list), [], `${id}: a record with the old names loses no check`);
  }
  assert.ok(d.edits.every(([, , , more]) => more.ours && /BarkBot/.test(more.text)));
  const broken = structuredClone(d); delete broken.edits[0][3].text;
  assert.match(listProblems(states, [broken]).join(), /say which look or words are ours/);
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

test('what 1.11.1 has and 1.3.0 has not: asked for at its place, a word by its name, and refused as new where 1.3.0 has it', () => {
  const list = as(['new-bot']), s = get('new-bot-dialog');
  for (const [what, , , key] of DIFFERENCES.find((d) => d.id === 'new-bot').added) {
    const ours = app1111(s, list), e = ours.elements.find((x) => (key ? x.text === key.split(':')[1] && x.tag === key.split(':')[0] : x.what === what));
    e.box = [e.box[0], e.box[1] + 9, e.box[2], e.box[3]];
    assert.ok(reds(run(s, ours, list)).includes(`1.11.1:${what}`), what);
  }
  const d = structuredClone(DIFFERENCES.find((x) => x.id === 'new-bot'));
  d.added = [['the old title', [316.5, 107, 101.3, 22], ['new-bot-dialog'], 'h2:Create new Bot']];
  assert.deepEqual(listProblems(states, [d]), []); // it has moved away, so a new one there would be new
  d.edits = d.edits.filter((x) => x[0] !== 'h2:Create new Bot');
  assert.match(listProblems(states, [d]).join(), /has it there already/);
});

test('a moved thing takes along what fills it: the list asks for no box where 1.3.0 had none', () => {
  const s = get('new-bot-dialog'), of = (x) => boxElements(x, { oracle: true }).map((b) => b.key).filter((k) => k.startsWith('box:control:'));
  assert.deepEqual(of(onto(s, done(as(['new-bot'])))).filter((k) => !of(s).includes(k)), []);
});

test('the Language row: gone from the panel once built, and found again inside the Voice picker', () => {
  const list = as(['voice-row', 'panel-cards']), s = get('turn-1040'), view = onto(s, done(list));
  assert.ok(!controls(view).some((c) => c.name === 'Language') && controls(view).some((c) => c.name === 'Voice'));
  assert.ok(reds(run(s, s, list)).includes('gone:control:Language'));
  assert.ok(controls(onto(get('voice-picker'), done(list))).some((c) => c.name === 'Language'));
});

test('the open language list: its unrecorded place is counted, not failed; a row of another size fails', () => {
  const list = as(['voice-row']), s = get('language-picker'), ours = hang(app1111(s, list), { y: 116.5, see: [116.5, 360] });
  assert.deepEqual(reds(run(s, ours, list)).filter((k) => !k.startsWith('box:')), []);
  assert.ok(inZone(onto(s, done(list)), ours).length);
  ours.elements.find((e) => e.text === 'Danish').box[2] -= 20;
  assert.ok(reds(run(s, ours, list)).includes('span:Danish'));
});

test('the Voice row reads «Helix» wherever it stands, so the voice\'s own card is the second of that name', () => {
  const s = get('voice-picker-start'), view = onto(s, done(as(['voice-row'])));
  assert.ok(s.changed.includes('span:Helix') && view.changed.includes('span:Helix#2') && !view.changed.includes('span:Helix'));
});

test('the column: 768 at most, its rows with it, and 960 is refused, row by row', () => {
  const list = as(['column']), { column } = DIFFERENCES.find((d) => d.id === 'column'), wide = Object.keys(column.at);
  const row = (e) => e.role === 'article' && e.style['border-radius'];
  for (const id of wide) {
    const s = get(id), ours = app1111(s, list), was = reds(run(s, s, list));
    assert.deepEqual(reds(run(s, ours, list)), [], id);
    // Its old look: every message, both cards, and the box with all it holds.
    for (const k of ['bubble:user#1 place', 'bubble:assistant#1 place', 'card#1 img#1', 'card#2 box#1', 'control:Prompt', 'control:Composer actions', 'control:Start voice input', 'control:Start voice chat', 'box:page › div#1']) assert.ok(was.includes(k), `${id}: ${k}`);
    assert.equal(was.filter((k) => /^bubble:.* place$/.test(k)).length, s.elements.filter(row).length, id);
    // One message left where it was, with the rest right.
    const one = app1111(s, list), e = one.elements.filter(row).at(-1);
    e.box = [e.box[0] - 9, ...e.box.slice(1)];
    assert.deepEqual(reds(run(s, one, list)).filter((k) => k.startsWith('bubble:')), ['bubble:assistant#4 look', 'bubble:assistant#4 place'], id); // the look too: its words now stand 9 further in
    assert.match(fitProblems(s, one, score(s, one, list), list).join(), /column: .* is not as in 1\.11\.1: bubble:assistant#4 place/);
    // No message is wider or narrower for it, and what is outside the column stays.
    const view = onto(s, done(list));
    assert.ok(s.elements.every((x, i) => !row(x) || x.box[2] === view.elements[i].box[2]), id);
    for (const what of ['View conversation details', 'Share']) assert.deepEqual(controls(view).find((c) => c.name === what).e.box, controls(s).find((c) => c.name === what).e.box);
  }
  for (const id of ['turn-1040', 'main-1000', 'main-790']) assert.equal(onto(get(id), done(list)), get(id), `${id}: nothing changes`);
  const edit = (f) => { const d = structuredClone(DIFFERENCES.find((x) => x.id === 'column')); f(d); return listProblems(states, [d]).join('\n'); };
  assert.match(edit((d) => { delete d.column.at['main-1600']; }), /main-1600 has it 960 wide and is not listed/);
  assert.match(edit((d) => { d.column.at['main-1600'].now = [310, 768]; }), /in main-1600 its middle has moved/);
  assert.match(edit((d) => { d.column.at['main-1600'].was = [214, 960]; }), /1\.3\.0 says 204,960 in main-1600/);
  assert.match(edit((d) => { d.column.at['main-1000'] = { was: [104, 560], now: [0, 768] }; }), /main-1000 goes from 560 to 768 wide/);
  assert.match(edit((d) => { d.edits = d.edits.filter((x) => x[3].states[0] !== 'main-2000'); }), /control:Prompt: main-2000 scores it too and is not listed/);
});

const languages = (id, at) => { const list = as(['voice-row']), s = get(id); return reds(run(s, hang(app1111(s, list), at), list)).filter((k) => /^(list|span):/.test(k)); };

test('our language list is read whole: the right one passes in both states, wherever it hangs', () => {
  const names = LANGUAGES;
  const change = (f) => { const n = [...names]; f(n); return n; };
  const top = { y: 90, see: [90, 360] }, end = { y: 90 - 670, see: [90, 360] };
  assert.deepEqual(languages('language-picker', { names, ...top }), []);
  assert.deepEqual(languages('language-picker', { names, y: 390, see: [390, 360] }), []);
  assert.deepEqual(languages('language-picker-end', { names, ...end }), []);
  const refused = (id, n, at, ...keys) => { const got = languages(id, { ...at, names: n }); for (const k of keys) assert.ok(got.includes(k), `${k} not in ${got}`); };
  // The reviewer's three: the wheel does nothing and the last rows are renamed; one out of the window is another; no rows.
  refused('language-picker-end', names, top, 'list:Vietnamese in sight');
  refused('language-picker-end', names, { y: -250, see: [90, 360] }, 'list:Vietnamese in sight'); // inside the window, under the list's own edge
  refused('language-picker-end', change((n) => { for (let i = 18; i < names.length; i++) n[i] += '!'; }), top, 'list:names', 'list:Vietnamese in sight', 'span:Korean');
  for (const word of ['French', 'German', 'Hindi']) refused('language-picker', change((n) => { n[n.indexOf(word)] = 'Klingon'; }), { y: 390, see: [390, 360] }, 'list:names', `span:${word}`);
  refused('language-picker', [], top, 'list:names', 'list:Auto-detect in sight');
  // One missing, one too many, two swapped: also where only the other state's capture shows them.
  for (const id of ['language-picker', 'language-picker-end']) for (const f of [(n) => n.splice(2, 1), (n) => n.splice(25, 1), (n) => n.splice(5, 0, 'Klingon'), (n) => n.push('Klingon'), (n) => { [n[25], n[26]] = [n[26], n[25]]; }, (n) => { [n[2], n[3]] = [n[3], n[2]]; }]) refused(id, change(f), top, 'list:names');
});

test('Norwegian is ours and said to be: the captures have none, and the page must have it, in its place', () => {
  assert.deepEqual(LISTED.own.map((o) => o.name), ['Norwegian']);
  assert.ok(!LISTED.names.includes('Norwegian') && LISTED.names.length === 29);
  const top = { y: 90, see: [90, 360] };
  for (const id of ['language-picker', 'language-picker-end']) for (const names of [LISTED.names, LISTED.names.toSpliced(3, 0, 'Norwegian')]) assert.ok(languages(id, { ...top, names }).includes('list:names'), id);
  const edit = (f) => { const d = structuredClone(DIFFERENCES.find((x) => x.id === 'voice-row')); f(d.whole[0]); return listProblems(states, [d]).join('\n'); };
  assert.equal(edit(() => {}), '');
  assert.match(edit((w) => { w.names = withOwn(w); }), /no capture shows Norwegian/);
  assert.match(edit((w) => { w.own[0].name = 'Danish'; }), /Danish is in the captures: it is not ours/);
  assert.match(edit((w) => { delete w.own[0].why; }), /say why Norwegian is ours/);
});

test('our voice grid is read whole: every card, by name, order, number, place and look, in all three states', () => {
  const list = as(['voice-row']), got = (id, at) => { const s = get(id); return reds(run(s, grid(app1111(s, list), at), list)).filter((k) => !k.startsWith('box:')); };
  const change = (f) => { const n = [...VOICES]; f(n); return n; }, ids = Object.keys(DIFFERENCES.find((d) => d.id === 'voice-row').whole[1].seen);
  const refused = (id, at, ...keys) => { const g = got(id, at); for (const k of keys) assert.ok(g.includes(k), `${id}: ${k} not in ${g}`); };
  // Carina and Castor stand over the window's top edge there, and are judged all the same.
  assert.ok(onto(get('voice-picker'), done(list)).elements.find((e) => e.text === 'Carina').box[1] < -20);
  for (const id of ids) assert.deepEqual(got(id), [], id);
  // Not the instrument's whole reading: what is out of the window is missing, and fails.
  const s = get('voice-picker'), cut = app1111(s, list);
  for (const e of cut.elements) if (e.box[1] + e.box[3] < 0 || e.box[1] > 760) e.box = [0, 0, 0, 0];
  assert.ok(reds(run(s, cut, list)).includes('span:Carina'));
  // Missing, renamed, swapped or one too many: out of sight too, in every state.
  for (const id of ids) for (const f of [(n) => n.splice(4, 1), (n) => n.splice(27, 1), (n) => { n[0] = 'Klingon'; }, (n) => { n[27] = 'Klingon'; }, (n) => { [n[4], n[5]] = [n[5], n[4]]; }, (n) => { [n[24], n[25]] = [n[25], n[24]]; }, (n) => n.push('Klingon')]) refused(id, { names: change(f) }, 'list:names');
  refused('voice-picker', { names: change((n) => { n[4] = 'Klingon'; }) }, 'control:Carina', 'span:Carina', 'control:Play the Carina preview');
  // Scrolled a row too far or too little, or not at all.
  for (const id of ids) for (const by of [92, -92]) refused(id, { by }, `control:${{ 'voice-picker': 'Helix', 'voice-picker-start': 'Altair', 'voice-picker-end': 'Zenith' }[id]}`);
  refused('voice-picker-end', { by: 9 * 92 }, 'list:Zenith in sight');
});

test('the Voice row is lit while its picker is open, under the language list too', () => {
  const list = as(['voice-row']), s = get('language-picker'), lit = app1111(s, list), dark = app1111(s, list);
  assert.deepEqual(reds(run(s, lit, list)), []);
  delete dark.elements.find((e) => e.popup === 'dialog' && e.box[1] === 480.5).style['background-color'];
  assert.deepEqual(reds(run(s, dark, list)), ['control:Voice']);
});

test('a row that is gone names nothing: in Settings the menu at its height keeps its own name', () => {
  const view = onto(get('settings'), done(as(['voice-row']))), named = controls(view).filter((c) => c.name === 'Language').map((c) => c.e.label);
  assert.ok(view.elements.some((e) => e.text === 'Language' && e.box[2] === 0), 'the panel\'s old row is still in the capture, at size 0');
  assert.ok(view.elements.some((e) => e.role === 'combobox' && e.label === 'Theme'), 'and Theme stands in Settings');
  assert.deepEqual(named, ['Language, Follow system']);
});

const keys = (cases) => cases.map((c) => c.key);
const FOOT = 'box:page › div#3', BUTTONS = ['control:Cancel', 'span:Cancel', 'control:Create', 'span:Create'];

test('a gone line takes its own case only: New Bot\'s foot is gone, and the Cancel and Create it held are still checked', () => {
  const s = get('new-bot-dialog'), before = keys(run(s, s, none)), now = keys(run(s, app1111(s), all));
  assert.ok(before.includes(FOOT) && !now.includes(FOOT) && now.includes(`gone:${FOOT}`));
  for (const k of BUTTONS) {
    assert.ok(before.includes(k) && now.includes(k), k);
    const moved = app1111(s);
    namedElements(moved).find((c) => c.key === k).e.box[0] += 9;
    assert.ok(reds(run(s, moved, all)).includes(k), `${k} moved 9 px and still passes`);
  }
});

test('no check of any capture is lost: each is made in the view, or has a gone line', () => {
  for (const s of states) assert.deepEqual(lostCases(s, onto(s, done(all))), [], s.id);
  const d = structuredClone(DIFFERENCES.find((x) => x.id === 'new-bot'));
  Object.assign(d.edits.find((x) => x[0] === 'control:Cancel'), { 2: [316.5, 594, 1, 1] });
  assert.match(listProblems(states, [d]).join(), /new-bot-dialog is no longer checked for control:Cancel, and no line says it is gone/);
});

test('every gone check fails on the page that still draws the thing, and one that cannot is refused', () => {
  let n = 0;
  for (const s of states) for (const g of onto(s, done(all)).gone || []) { n++; assert.ok(reds(run(s, s, all)).includes(`gone:${g.key}`), `${s.id} ${g.key}`); }
  assert.ok(n > 60, `${n} gone checks`);
  const d = structuredClone(DIFFERENCES.find((x) => x.id === 'new-bot'));
  d.gone[0].pop();
  assert.match(listProblems(states, [d]).join(), /say why it is gone/);
  // An icon the capture drew by a font: ours would draw a picture, so it cannot be looked for as a box.
  const s = structuredClone(get('new-bot-dialog')), glyph = { i: s.elements.length, parent: 0, tag: 'i', box: [10, 300, 24, 24], style: {} };
  s.elements.push(glyph);
  const { key } = boxElements(s, { oracle: true }).find((b) => b.e === glyph);
  assert.match(listProblems([s], [{ ...d, edits: [], added: [], gone: [[key, glyph.box, ['new-bot-dialog'], 'gone']] }]).join(), /it can never fail/);
});

test('a recorded check that is no longer made is named, however many new ones there are', () => {
  const s = get('new-bot-dialog'), now = keys(run(s, app1111(s), all));
  assert.deepEqual(missingChecks([...now, 'box:extra › svg@1,2,30,30'], now, s, all, []), []);
  const fewer = now.filter((k) => !BUTTONS.includes(k)).concat('new:one', 'new:two', 'new:three', 'new:four', 'new:five');
  assert.deepEqual(missingChecks(now, fewer, s, all, []).sort(), [...BUTTONS].sort());
  const drop = (why, id = 'new-bot-dialog') => missingChecks(now, fewer, s, all, BUTTONS.map((k) => [k, [id], why])).length;
  assert.deepEqual([drop('a reason'), drop(''), drop('a reason', 'settings')], [0, 4, 4]);
  // A gone line the record had already does not let the thing's own check go later.
  assert.deepEqual(missingChecks([...now, FOOT], now, s, all, []), [FOOT]);
  // From 1.3.0's look to 1.11.1's: every check that went has its line, and a new name must be there itself.
  for (const x of states) assert.deepEqual(missingChecks(keys(run(x, x, none)), keys(run(x, app1111(x), all)), x, all, []), [], x.id);
  const t = get('turn-1040'), is = keys(run(t, app1111(t), all)).filter((k) => k !== 'span:Helix');
  assert.deepEqual(missingChecks(keys(run(t, t, none)), is, t, all, []), ['span:Helix 1.0x']);
});
