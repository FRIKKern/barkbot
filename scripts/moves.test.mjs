// What moves in the app when a person opens, closes, sends or answers, held to the recordings where there is one. Node only: the
// stylesheets are read as a browser would weigh them for one element (which rule wins, by media, weight and order), and the
// box's own movement (app/src/components/boxMoves.ts) is run on a stand-in element. How it looks is the film strips' and
// scripts/lib/panel-curve.mjs's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { boxMoves, moveFrom, MS, PANEL, SPRING } from '../app/src/components/boxMoves.ts';
import { pages } from './lib/home-page.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const recorded = (name, is) => JSON.parse(read(`fixtures/oracle-1.2.3/traces/2026-11-19-${name}.json`)).animations.find((a) => a.keyframes && is(a));

// The stylesheets, in the order styles.css names them: every rule with the media it holds in.
const rules = [];
for (const [, file] of read('app/src/styles.css').matchAll(/@import '\.\/(styles\/[\w-]+\.css)'/g)) {
  const css = read(`app/src/${file}`).replace(/\/\*[\s\S]*?\*\//g, '');
  const walk = (text, media) => {
    for (let i = 0; i < text.length;) {
      const open = text.indexOf('{', i);
      if (open < 0) return;
      let deep = 1, end = open + 1;
      for (; deep; end++) deep += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
      const head = text.slice(i, open).replace(/@[\w-]+ [^;{]*;/g, '').trim(), body = text.slice(open + 1, end - 1);
      if (head.startsWith('@media')) walk(body, [...media, head.slice(6).trim()]);
      else if (!head.startsWith('@')) rules.push({ media, head, body });
      i = end;
    }
  };
  walk(css, []);
}
const parts = (s, by) => { const out = ['']; let deep = 0; for (const c of s) { deep += c === '(' ? 1 : c === ')' ? -1 : 0; if (c === by && !deep) out.push(''); else out[out.length - 1] += c; } return out.map((x) => x.trim()).filter(Boolean); };
const holds = (media, { width, reduce }) => media.split(' and ').every((q) => {
  const [, k, v] = /^\(([\w-]+): ([^)]+)\)$/.exec(q.trim()) ?? [];
  if (k === 'max-width') return width <= parseFloat(v);
  if (k === 'min-width') return width >= parseFloat(v);
  if (k === 'prefers-reduced-motion') return v === (reduce ? 'reduce' : 'no-preference');
  return q.trim() === 'screen';
});
// One element's part of a selector: null where it does not match, else its weight.
function weigh(part, el) {
  let sum = 0, rest = part;
  for (const [whole, kind, list] of part.matchAll(/:(not|is)\(((?:[^()]|\([^()]*\))*)\)/g)) {
    const all = parts(list, ',').map((x) => [x, weigh(x, el)]), hit = all.filter(([, w]) => w !== null);
    if (kind === 'not' ? hit.length : !hit.length) return null;
    sum += Math.max(...(kind === 'not' ? all.map(([x]) => (x.match(/[.[:]/g) ?? []).length * 10) : hit.map(([, w]) => w)));
    rest = rest.replace(whole, '');
  }
  if (rest.includes(':')) return null; // a state nobody is in here
  for (const [, name, , value] of rest.matchAll(/\[([\w-]+)(='([^']*)')?\]/g)) { if (!(name in el.attrs) || (value !== undefined && el.attrs[name] !== value)) return null; sum += 10; }
  for (const [, c] of rest.replace(/\[[^\]]*\]/g, '').matchAll(/\.([\w-]+)/g)) { if (!el.cls.includes(c)) return null; sum += 10; }
  return /^[a-z*]/.test(rest) ? null : sum;
}
// `chain`: the element last, what it stands in before it.
function match(selector, chain) {
  const steps = parts(selector.replace(/\s*>\s*/g, ' >'), ' ');
  if (/[+~]/.test(selector)) return null;
  const go = (i, j) => {
    const child = steps[i].startsWith('>'), w = weigh(steps[i].replace('>', ''), chain[j]);
    if (w === null) return null;
    if (i === 0) return w;
    for (let k = j - 1; k >= 0; k--) { const up = go(i - 1, k); if (up !== null) return up + w; if (child) return null; }
    return null;
  };
  return go(steps.length - 1, chain.length - 1);
}
/** The value that wins for `prop` on the last of `chain`. */
function value(prop, chain, at) {
  let best = null;
  for (const r of rules) {
    if (!r.media.every((m) => holds(m, at))) continue;
    const said = [...r.body.matchAll(/(?:^|;)\s*([\w-]+):\s*([^;]+)/g)].filter(([, p]) => p === prop).at(-1)?.[2].trim();
    if (!said) continue;
    for (const s of parts(r.head, ',')) { const w = match(s, chain); if (w !== null && (!best || w >= best.w)) best = { w, said }; }
  }
  return best?.said ?? null;
}
const el = (cls, attrs = {}) => ({ cls: cls.split(' '), attrs });
const app = (attrs) => el('app', attrs);

const OPEN = { 'data-panel': 'open', 'data-narrow-open': '' }, SHUT = { 'data-panel': 'closed' };
const SLIDE = 'width 300ms var(--ease-panel), visibility 0s';
test('the details panel closes as it opens, 300 ms on the recorded curve, also in a window of 600 to 791; not as the window itself is made narrower, nor with reduced motion', () => {
  const panel = (attrs, at) => value('transition', [app(attrs), el('details')], at);
  assert.equal(value('--ease-panel', [el('x')], { width: 1042 }) ?? /--ease-panel: ([^;]+);/.exec(read('app/src/styles/base.css'))[1], PANEL);
  for (const width of [1042, 720, 600]) {
    assert.equal(panel({ 'data-panel': 'open', ...(width < 792 && OPEN) }, { width }), SLIDE, `open at ${width}`);
    assert.equal(panel(SHUT, { width }), `${SLIDE} 300ms`, `closed at ${width}`);
    assert.equal(panel(SHUT, { width, reduce: true }), 'none', `reduced motion at ${width}`);
    assert.equal(panel({ ...SHUT, 'data-sizing': '' }, { width }), 'none', `the window drawn past the line at ${width}`);
  }
  assert.deepEqual(['width', 'visibility', 'transition'].map((p) => value(p, [app({ 'data-panel': 'open' }), el('details')], { width: 720 })), ['0', 'hidden', 'none'], 'before the page knows its window: no panel, at once');
  assert.match(read('app/src/components/Shell.tsx'), /if \(isNarrow\(\)\) atOnce\(\)/, 'Shell says so as the window passes the line');
  for (const attrs of [OPEN, SHUT]) assert.equal(panel(attrs, { width: 390 }), 'none', "a phone's sheet comes and goes at once");
});

test("the phone's list and what dims behind it come and go together, and neither takes a press on its way out", () => {
  const at = { width: 390 }, one = (cls, attrs, p, m = at) => value(p, [app(attrs), el(cls)], m), LIST = { 'data-rail-open': '' };
  const time = (cls, attrs) => one(cls, attrs, 'transition').replace(/^(transform|opacity) /, '');
  for (const attrs of [LIST, {}]) assert.equal(time('rail-scrim', attrs), time('rail', attrs));
  assert.equal(time('rail-scrim', {}), '300ms var(--ease-panel), visibility 0s 300ms', 'drawn till it is clear');
  assert.deepEqual([one('rail-scrim', LIST, 'opacity'), one('rail-scrim', {}, 'opacity')], ['1', '0']);
  for (const cls of ['rail', 'rail-scrim']) {
    assert.deepEqual([one(cls, LIST, 'pointer-events'), one(cls, {}, 'pointer-events')], ['auto', 'none'], cls);
    assert.equal(one(cls, LIST, 'transition', { ...at, reduce: true }), 'none'); assert.equal(one(cls, {}, 'transition', { ...at, reduce: true }), 'none');
  }
  assert.equal(one('rail-scrim', LIST, 'display', { width: 1042 }), 'none', 'control: no backdrop in a wide window');
});

test('a question, and the files and pictures of a message, come in as recorded on 1.2.3; far up and with reduced motion they stand', () => {
  const at = { width: 1042 }, moves = (chain, m = at) => value('animation', chain, m);
  const row = recorded('file-2', (a) => a.target?.box?.[3] === 72 && a.timing.duration === 240), card = recorded('ask-choice', (a) => a.target?.tag === 'section' && a.timing.duration === 320);
  const said = (name, a) => `${name} ${a.timing.duration}ms ${a.keyframes[0].easing}`;
  for (const cls of ['file-stack', 'picture-tiles']) {
    assert.equal(moves([el('turn turn-attached'), el(cls)]), said('bubble-in', row), cls);
    assert.equal(moves([el('turn turn-attached far'), el(cls)]), null, `${cls}, far up`);
    assert.equal(moves([el('turn turn-attached'), el(cls)], { ...at, reduce: true }), 'none');
  }
  const ask = [el('turn turn-card turn-ask'), el('ask qcard'), el('qcard-box')];
  assert.equal(moves(ask.slice(0, 1)), said('bubble-in', row));
  assert.equal(moves(ask), said('card-in', card));
  assert.equal(moves([ask[0], el('qcard'), ask[2]]), null, 'the answered card is no new one');
  for (const n of [1, 3]) assert.equal(moves(ask.slice(0, n), { ...at, reduce: true }), 'none');
  assert.match(read('app/src/styles/cards.css'), /@keyframes card-in \{ from \{ opacity: 0; transform: scale\(0\.985\); \} \}/);
  assert.deepEqual([card.keyframes[0].opacity, card.keyframes[0].transform], ['0', 'scale(0.985)']);
});

// A box: `tall` is the height its words give it; while it moves it is drawn at `shown`.
function stand(t, { reduce = false } = {}) {
  let now = 5000;
  t.mock.method(performance, 'now', () => now);
  globalThis.matchMedia = () => ({ matches: reduce });
  globalThis.getComputedStyle = (e) => ({ borderTopLeftRadius: e.corner, gridTemplateRows: e.rows });
  t.after(() => { delete globalThis.matchMedia; delete globalThis.getComputedStyle; });
  const box = {
    tall: 44, width: 600, corner: '22px', shown: null, runs: [], heard: [],
    addEventListener: (type, f) => box.heard.push([type, f]), removeEventListener: (type, f) => { box.heard = box.heard.filter(([, x]) => x !== f); },
    type: () => box.heard.forEach(([type, f]) => type === 'input' && f()),
    getBoundingClientRect: () => ({ width: box.width, height: box.runs.at(-1)?.playState === 'running' ? box.shown : box.tall }),
    animate: (frames, timing) => { const a = { frames, timing, playState: 'running', currentTime: 0, cancel: () => { a.playState = 'idle'; a.currentTime = null; }, play: () => { a.playState = 'running'; } }; box.runs.push(a); return a; },
  };
  return { box, pass: (ms) => { now += ms; }, heights: () => box.runs.map((a) => a.frames.map((f) => f.height)) };
}

test('the message box moves to its new height in 300 ms on the recorded spring, its corners with it, both ways', (t) => {
  const { box, pass, heights } = stand(t), moves = boxMoves();
  moves(box); pass(2000);
  Object.assign(box, { tall: 136, corner: '18px' }); moves(box);
  const real = recorded('file-waiting-2', (a) => a.name === 'height');
  assert.deepEqual(box.runs[0].timing, { duration: real.timing.duration, easing: real.timing.easing });
  assert.deepEqual([SPRING, MS], [real.timing.easing, 300]);
  assert.deepEqual(heights(), [real.keyframes.map((k) => k.height)]);
  assert.deepEqual(box.runs[0].frames.map((f) => [f.borderRadius, f.overflow, f.alignContent, f.gridAutoRows]), [['22px', 'clip', 'end', 'max-content'], ['18px', 'clip', 'end', 'max-content']]);
  // No stylesheet may say the same for the box in another way: grid-template-rows is let be, for the movement holds the rows measured (below).
  assert.deepEqual(rules.filter((r) => /\.composer(?![\w-])/.test(r.head) && /(?:^|[;\s])grid(?:-template|-auto-rows)?\s*:/.test(r.body)).map((r) => r.head), []);
  box.runs[0].playState = 'finished';
  Object.assign(box, { tall: 44, corner: '22px' }); moves(box);
  assert.deepEqual(heights()[1], ['136px', '44px']);
});

test('on its way the message box keeps its rows as high as they end, also a row that takes what is left over', (t) => {
  const { box, pass, heights } = stand(t), moves = boxMoves(), rows = () => box.runs.at(-1).frames.map((f) => f.gridTemplateRows);
  Object.assign(box, { tall: 96, rows: '40px 28px' }); moves(box); pass(2000);
  Object.assign(box, { tall: 356, rows: '192px 75px 31px' }); moves(box);
  assert.deepEqual(rows(), ['192px 75px 31px', '192px 75px 31px']);
  // One more row of files in a box that is as high as it may be: the words' row gives way, and the box holds the new ones.
  Object.assign(box, { shown: 200, rows: '220px 47px 31px' }); moves(box);
  assert.deepEqual([rows(), heights().at(-1)], [['220px 47px 31px', '220px 47px 31px'], ['200px', '356px']]);
});

test('drawn again on its way it goes on; another line on its way starts from where it is drawn', (t) => {
  const { box, pass, heights } = stand(t), moves = boxMoves();
  moves(box); pass(2000);
  box.tall = 64; moves(box);
  box.shown = 51; box.runs[0].currentTime = 90; moves(box);
  assert.deepEqual([box.runs.length, box.runs[0].playState, box.runs[0].currentTime], [1, 'running', 90]);
  box.tall = 84; moves(box);
  assert.deepEqual([box.runs[0].playState, heights()[1]], ['idle', ['51px', '84px']]);
});

// The browser's own rules for an animation (Web Animations): one played anew waits for the next frame before it goes on, one given
// the time it began does not.
test('a page drawn in every frame, as while a fast answer comes, does not hold the box: it is there in its 300 ms', (t) => {
  const { box, pass } = stand(t), moves = boxMoves();
  let clock = 1000;
  globalThis.document = { timeline: { get currentTime() { return clock; } } };
  t.after(() => { delete globalThis.document; });
  moves(box); pass(2000);
  let start = null, held = null, state = 'idle';
  const run = {
    get startTime() { return start; }, set startTime(v) { start = v; held = null; state = 'running'; },
    get currentTime() { return state === 'idle' ? null : start === null ? held : clock - start; }, set currentTime(v) { if (start === null) held = v; else start = clock - v; },
    get playState() { return state !== 'idle' && run.currentTime >= MS ? 'finished' : state; },
    cancel() { start = held = null; state = 'idle'; }, play() { state = 'running'; held ??= 0; start = null; },
  };
  let begun = 0;
  box.animate = () => { begun++; run.play(); return run; };
  Object.defineProperty(box, 'runs', { get: () => [{ playState: run.playState }] });
  box.tall = 136; box.shown = 60; moves(box);
  const seen = [];
  for (let ms = 0; ms < 400 && run.playState === 'running'; ms += 16) {
    clock += 16; if (start === null && held !== null) { start = clock - held; held = null; } // the frame: what waited goes on
    seen.push(run.currentTime); moves(box); moves(box); // drawn twice in one frame too
  }
  assert.equal(begun, 1);
  assert.ok(seen.every((v, i) => !i || v > seen[i - 1]), `it stands still: ${seen.slice(0, 6)}`);
  assert.ok(seen.at(-1) >= MS && seen.length <= Math.ceil(MS / 16) + 2, `${seen.at(-1)} of ${MS} ms after ${seen.length} frames`);
});

test('in a high box the buttons stand at its foot, as recorded on 1.0.3; the words keep the middle of one line', () => {
  for (const waiting of ['', ' waiting']) for (const area of ['act', 'mic', 'send']) assert.equal(value('align-self', [el(`composer${waiting}`), el(`round round-${area}`)], { width: 1042 }), 'end');
  assert.equal(value('align-self', [el('composer'), el('prompt')], { width: 1042 }), null);
  // The recording: the arrow as it comes in, in a box on its way to 76 whose foot is at 744.
  const { animations } = JSON.parse(read('fixtures/oracle-1.0.3/traces/2026-11-14-ask-leave.json'));
  const box = animations.find((a) => a.name === 'height' && a.keyframes).target.box, [, top, , high] = animations.find((a) => a.target?.tag === 'i' && a.target.data?.includes('iconName')).target.box;
  assert.equal(box[1] + box[3], 744);
  assert.ok(Math.abs(744 - (top + high / 2) - (8 + 28 / 2)) <= 1, `the arrow's middle is ${744 - (top + high / 2)} over the foot`);
});

// A message box as a browser lays it out: `wide` is how wide its words are on one line, `lines` how many a person made. The + and the
// microphone stand 491 apart, so 475 beside them and 575 over them, as at 1042.
function laidOut(t, wide, lines = 1) {
  const node = {}, seen = { caret: 0 };
  const box = { dataset: {}, cls: ['composer'], classList: { contains: (c) => box.cls.includes(c) },
    querySelector: (s) => ({ getBoundingClientRect: () => (s === '.round-act' ? { left: 112, right: 140 } : { left: 631, right: 659 }) }) };
  const words = { wide, lines, text: 'words', get firstChild() { return words.text === null ? null : node; }, get textContent() { return words.text; }, childNodes: [], contains: () => (seen.caret++, false),
    get scrollHeight() { const room = 'over' in box.dataset || box.cls.includes('waiting') ? 575 : 475; return 20 * Math.max(words.lines, Math.ceil(words.wide / room)); } };
  const was = Object.fromEntries(['document', 'NodeFilter', 'getComputedStyle', 'getSelection'].map((k) => [k, globalThis[k]]));
  Object.assign(globalThis, { NodeFilter: { SHOW_TEXT: 4 }, getComputedStyle: () => ({ lineHeight: '20px', columnGap: '8px' }), getSelection: () => ({ focusNode: node }),
    document: { activeElement: words, createTreeWalker: () => { let i = 0; return { currentNode: node, nextNode: () => i++ === 0 }; }, createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ left: 116, right: 116 + words.wide, width: words.wide }) }) } });
  t.after(() => Object.assign(globalThis, was));
  return { box, words, seen, get over() { return 'over' in box.dataset; } };
}

test('words that do not fit beside the buttons stand over them, and the room beside decides both ways: at no width do they go to and fro', async (t) => {
  const { placeWords } = await import('../app/src/components/boxWords.ts');
  const at = laidOut(t, 100), place = (wide, lines = 1) => { Object.assign(at.words, { wide, lines }); placeWords(at.box, at.words); return at.over; };
  assert.equal(place(100), false, 'one short line');
  assert.equal(place(475), false, 'just as wide as the room');
  assert.equal(at.seen.caret, 0, 'nothing moved, so the caret is let be');
  assert.equal(place(476), true, 'one more');
  assert.equal(at.seen.caret, 1, 'they moved: the caret is brought into sight');
  assert.equal(place(560), true, 'on one line over the buttons, but it would not fit beside them');
  assert.equal(place(1000), true, 'two lines');
  assert.equal(place(470), false, 'and back');
  assert.equal(place(60, 2), true, 'a line made by hand');
  for (let wide = 465; wide < 485; wide += 0.25) for (const from of [100, 1000]) {
    place(from); const first = place(wide);
    for (let i = 0; i < 4; i++) assert.equal(place(wide), first, `${wide}, coming from ${from}`);
  }
  place(1000); at.box.cls.push('waiting'); assert.equal(place(1000), false, 'a file waits: that has its own place for them');
  at.box.cls.pop(); assert.equal(place(1000), true, 'taken out');
  at.words.text = ' '; assert.equal(place(0, 2), false, 'lines with nothing in them');
  at.words.text = null; assert.equal(place(900), false, 'an empty box, however long the name in it');
});

test('with its words over the buttons the box is as high as recorded, 76 with one line and 96 with two, and as wide inside as with a file waiting', () => {
  const at = { width: 1042 }, over = [el('composer', { 'data-over': '' })], words = [...over, el('prompt')], file = [el('composer waiting')];
  const [top, foot] = [0, 2].map((i) => parseFloat(/calc\(([\d.]+)px/.exec(value('padding', over, at).split(/ (?=calc)/)[i])[1])), gap = parseFloat(value('row-gap', over, at));
  const box = (lines) => top + lines * 20 + gap + 28 + foot;
  const real = (v, name) => JSON.parse(read(`fixtures/oracle-${v}/traces/${name}.json`)).animations.find((a) => a.name === 'height' && a.keyframes).keyframes.at(-1).height;
  assert.deepEqual([box(1), box(2)].map((h) => `${h}px`), [real('1.0.3', '2026-11-14-ask-leave'), real('1.2.3', '2026-11-19-ask-choice')]);
  for (const [prop, a, b] of [['border-radius', over, file], ['margin', words, [...file, el('prompt')]]]) assert.equal(value(prop, a, at), value(prop, b, at), prop);
  assert.match(value('grid-template-areas', over, at), /^'prompt prompt prompt prompt' 'act \. mic send'$/);
  assert.equal(value('padding', [el('composer waiting', { 'data-over': '' })], at), value('padding', file, at), 'a file waiting: as before');
  assert.equal(value('row-gap', [el('composer')], at), null, 'one line: as before');
  assert.equal(value('border-radius', [el('viewer-compose'), ...over], at), '22px', "the picture viewer's panel is 26 round, 4 out from it");
});

test('a long draft in a window made lower or higher: the next letter does not send the box back to move again', (t) => {
  const { box, pass, heights } = stand(t), moves = boxMoves();
  globalThis.innerHeight = 760; t.after(() => { delete globalThis.innerHeight; });
  box.tall = 304; moves(box); pass(2000);
  globalThis.innerHeight = 500; box.tall = 200; moves(box); // a letter
  assert.deepEqual(heights(), []);
  box.tall = 218; moves(box);
  assert.deepEqual(heights(), [['200px', '218px']], 'control: a line after it moves');
});

test('a shorter window keeps the line being edited in sight in the middle of a long draft', (t) => {
  const { box, heights } = stand(t), node = { nodeType: 3 };
  // 50 lines, caret on line 32. The prompt takes 40% of the window less 56 for the buttons and padding.
  const words = { firstChild: node, contains: (n) => n === node, scrollTop: 393,
    getBoundingClientRect: () => ({ top: 0, bottom: box.tall - 56, height: box.tall - 56 }) };
  const selection = { focusNode: node, focusOffset: 0, isCollapsed: true };
  const line = () => ({ top: 622 - words.scrollTop, bottom: 638 - words.scrollTop, height: 16 });
  const plain = box.getBoundingClientRect;
  box.getBoundingClientRect = () => ({ ...plain(), bottom: box.tall - 10 });
  globalThis.getComputedStyle = (e) => e === words ? { lineHeight: '20px' } : { borderTopLeftRadius: box.corner, paddingTop: '10px', borderTopWidth: '0px' };
  globalThis.getSelection = () => selection;
  globalThis.document = { activeElement: words, createRange: () => ({ setStart() {}, collapse() {}, getBoundingClientRect: line }) };
  t.after(() => { delete globalThis.document; delete globalThis.getSelection; delete globalThis.innerHeight; });
  const lower = (from, focused = true, collapsed = true) => {
    const moves = boxMoves();
    words.scrollTop = from; document.activeElement = focused ? words : null; selection.isCollapsed = collapsed;
    for (const height of [760, 500]) {
      globalThis.innerHeight = height; box.tall = height * 0.4; moves(box, words);
    }
    return words.scrollTop;
  };
  assert.equal(lower(393), 497, 'only far enough to see the caret, with three pixels to spare');
  assert.equal(lower(550), 550, 'already in sight');
  assert.equal(lower(100), 100, 'scrolled up to read earlier lines');
  assert.equal(lower(393, false), 393, 'focus elsewhere');
  assert.equal(lower(393, true, false), 393, 'a selection');
  assert.deepEqual(heights(), []);
});

test('when a second row of files shortens only Prompt, it scrolls once to keep the caret in sight', (t) => {
  const { box, heights, pass } = stand(t), node = { nodeType: 3 };
  globalThis.innerHeight = 400;
  box.tall = 256;
  box.getBoundingClientRect = () => ({ width: box.width, height: box.tall, bottom: 384 });
  // Eight 23 px lines. Prompt ends 45.5 px above the foot of the box on either draw.
  const bottom = 384 - 45.5;
  let room, scroll;
  const writes = [], selection = { focusNode: node, focusOffset: 0, isCollapsed: true };
  const words = { firstChild: node, contains: (n) => n === node,
    getBoundingClientRect: () => ({ top: bottom - room, bottom, height: room }),
    get scrollTop() { return scroll; }, set scrollTop(to) { scroll = Math.min(to, 184 - room); writes.push(scroll); } };
  const line = () => ({ top: bottom - room + 163 - scroll, bottom: bottom - room + 182 - scroll, height: 19 });
  globalThis.getComputedStyle = (e) => e === words ? { lineHeight: '23px' } : { borderTopLeftRadius: '18px', paddingTop: '8px', borderTopWidth: '0.5px' };
  globalThis.getSelection = () => selection;
  globalThis.document = { activeElement: words, createRange: () => ({ setStart() {}, collapse() {}, getBoundingClientRect: line }) };
  t.after(() => { delete globalThis.document; delete globalThis.getSelection; delete globalThis.innerHeight; });
  const add = (from, focused = true, collapsed = true) => {
    const moves = boxMoves();
    scroll = from; document.activeElement = focused ? words : null; selection.isCollapsed = collapsed;
    room = 140; moves(box, words); pass(2000);
    room = 76; moves(box, words); moves(box, words); // arriving, then read
    room = 140; scroll = Math.min(scroll, 44); moves(box, words); // taken out
    return writes.splice(0);
  };
  assert.deepEqual(add(44), [108], 'one scroll to keep the caret at the end in sight');
  assert.deepEqual(add(0), [], 'scrolled up to read');
  assert.deepEqual(add(44, false), [], 'focus elsewhere');
  assert.deepEqual(add(44, true, false), [], 'a selection');
  assert.deepEqual(heights(), []);
});

test('after a paste the caret is in sight: the box scrolls as far as the caret needs and no further, up or down, and nothing else does', async (t) => {
  const { caretInSight } = await import('../app/src/components/caretInSight.ts');
  // A box of 100 on the screen, 20 to a line, its caret on line `n`; `empty`: a line with no letters, whose break has the place.
  const at = (n, from, { empty = false, inside = true } = {}) => {
    const box = { scrollTop: from, childNodes: [1], contains: () => inside, getBoundingClientRect: () => ({ top: 200, bottom: 300 }) };
    const line = () => ({ top: 200 + n * 20 - box.scrollTop + 2, bottom: 200 + n * 20 - box.scrollTop + 18, height: 16 });
    const node = empty ? { nodeType: 1, childNodes: [{ nodeType: 1, getBoundingClientRect: line }] } : { nodeType: 3, childNodes: [] };
    globalThis.getSelection = () => ({ focusNode: node, focusOffset: 0 });
    globalThis.document = { createRange: () => ({ setStart() {}, collapse() {}, getBoundingClientRect: () => (empty ? { top: 0, bottom: 0, height: 0 } : line()) }) };
    caretInSight(box);
    return box.scrollTop;
  };
  t.after(() => { delete globalThis.getSelection; delete globalThis.document; });
  assert.equal(at(29, 0), 501, 'the last of thirty lines: at the foot');
  assert.equal(at(14, 0), 201, 'in the middle: only as far as the caret');
  assert.equal(at(2, 0), 0, 'in sight already: nothing moves');
  assert.equal(at(3, 200), 59, 'over the top: up to it');
  assert.equal(at(29, 0, { empty: true }), 501, 'on an empty line');
  assert.equal(at(29, 0, { inside: false }), 0, 'a caret somewhere else is let be');
  // Both places where a paste puts words in ask for it, right after the words are in.
  const paste = /onPaste=\{[\s\S]*?onKeyDown=/.exec(read('app/src/components/Composer.tsx'))[0];
  assert.deepEqual([paste.match(/execCommand\('insertText'/g).length, paste.match(/execCommand\('insertText', false, text\)\s+caretInSight\(e\.currentTarget\)/g)?.length], [2, 2]);
});

test('it does not move for a letter, for a window made narrower, for a kept draft as the page comes, nor with reduced motion', (t) => {
  const { box, pass } = stand(t), moves = boxMoves();
  moves(box); pass(300); box.tall = 64; moves(box);
  assert.equal(box.runs.length, 0, 'a kept draft');
  pass(2000); moves(box);
  Object.assign(box, { tall: 84, width: 400 }); moves(box);
  assert.equal(box.runs.length, 0, 'a letter, a window');
  box.tall = 104; moves(box);
  assert.equal(box.runs.length, 1, 'control');
  const calm = stand(t, { reduce: true }), other = boxMoves();
  other(calm.box); calm.pass(2000); calm.box.tall = 64; other(calm.box);
  assert.equal(calm.box.runs.length, 0);
});

test("the message box is asked at every drawing, and moves; the picture viewer's does not", async (t) => {
  const real = {}, { box, pass, heights } = stand(t);
  const p = await pages(t, { useBoxMoves: (...x) => real.useBoxMoves(...x) });
  Object.assign(real, await import('../app/src/components/useBoxMoves.ts?moves'));
  const drawn = async (more) => {
    (await import('react')).reset(); Object.assign(box, { tall: 44, runs: [] });
    const c = await p.mount('components/Composer.tsx'), props = { placeholder: 'Message Ada', onSend: () => {}, ...more };
    c.draw(props).all.find((x) => x.props?.className === 'composer').props.ref.current = box;
    c.draw(); pass(2000);
    box.tall = 64; c.draw();
    return heights();
  };
  assert.deepEqual(await drawn({}), [['44px', '64px']]);
  assert.deepEqual(await drawn({ wordsOnly: true }), []);
  // A new line at the end: the words are the same, so nothing is drawn, only typed.
  (await import('react')).reset(); Object.assign(box, { tall: 44, runs: [], heard: [] });
  const c = await p.mount('components/Composer.tsx'), at = { placeholder: 'Message Ada', onSend: () => {} };
  c.draw({ ...at, wordsOnly: true }).all.find((x) => x.props?.className === 'composer').props.ref.current = box;
  c.draw({ wordsOnly: false }); pass(2000);
  box.tall = 56; box.type();
  assert.deepEqual(heights(), [['44px', '56px']]);
  // The words are put in their place first, and the box moves once, to the height it has then; the viewer's words are placed too.
  for (const wordsOnly of [false, true]) {
    (await import('react')).reset(); Object.assign(box, { runs: [], heard: [], dataset: {}, classList: { contains: () => false } });
    const words = { firstChild: {}, textContent: 'two lines', scrollHeight: 20, contains: () => false, getBoundingClientRect: () => ({ top: 10.5 - box.tall, bottom: -45.5 }) };
    Object.defineProperty(box, 'tall', { configurable: true, get: () => ('over' in box.dataset ? 96 : words.scrollHeight + 24) });
    globalThis.getComputedStyle = (e) => (e === words ? { lineHeight: '20px' } : { borderTopLeftRadius: box.corner, paddingTop: '10px', borderTopWidth: '0.5px' });
    const plain = box.getBoundingClientRect; box.getBoundingClientRect = () => ({ ...plain(), bottom: 0 });
    const d = await p.mount('components/Composer.tsx'), all = d.draw({ ...at, wordsOnly }).all;
    all.find((x) => x.props?.className === 'composer').props.ref.current = box; all.find((x) => x.props?.className === 'prompt').props.ref.current = words;
    d.draw({ historyKey: 'b' }); d.draw(); pass(2000);
    words.scrollHeight = 40; box.shown = 76; d.draw();
    assert.deepEqual(['over' in box.dataset, heights()], [true, wordsOnly ? [] : [['76px', '96px']]], 'from where its last line is in sight');
    box.getBoundingClientRect = plain;
  }
});

// The box's foot at 0; its words' last line `up` over it, the caret's own top `caret` over it, and 10.5 is left over a line.
test('words that go over the buttons, or up as a file is added, are in sight in every frame: the box grows from no less than its last line and the caret need', (t) => {
  const { box, pass, heights } = stand(t), moves = boxMoves(), plain = box.getBoundingClientRect, was = globalThis.getSelection;
  let up = 0, high = 0, caret = null;
  const words = { firstChild: {}, contains: () => true, getBoundingClientRect: () => ({ bottom: 20 - up, top: -high }) };
  box.getBoundingClientRect = () => ({ ...plain(), bottom: 0 });
  globalThis.getComputedStyle = (e) => (e === words ? { lineHeight: '20px' } : { borderTopLeftRadius: box.corner, paddingTop: '10px', borderTopWidth: '0.5px' });
  globalThis.getSelection = () => (caret === null ? null : { focusNode: { nodeType: 3 }, focusOffset: 0 });
  globalThis.document = { createRange: () => ({ setStart() {}, collapse() {}, getBoundingClientRect: () => ({ top: -caret, bottom: 16 - caret, height: 16 }) }) };
  t.after(() => { delete globalThis.document; if (was) globalThis.getSelection = was; else delete globalThis.getSelection; });
  const to = (tall, last, first = last, at = last - 2) => { Object.assign(box, { tall, runs: [] }); [up, high, caret] = [last, first, at]; moves(box, words); const all = heights(); box.runs.forEach((a) => { a.playState = 'finished'; }); return all; };
  to(44, 32); pass(2000);
  assert.deepEqual(to(76, 65.5), [], 'one line, now over the buttons: it is there at once');
  assert.deepEqual(to(44, 32), [['76px', '44px']], 'and back beside them, where they are in sight all the way');
  assert.deepEqual(to(96, 65.5, 85.5), [['76px', '96px']], 'two lines');
  assert.deepEqual(to(116, 65.5, 105.5), [['96px', '116px']], 'one more line, as before');
  to(44, 32); assert.deepEqual(to(304, 65.5, 293.5), [['76px', '304px']], 'thirty lines pasted');
  to(44, 32); assert.deepEqual(to(304, 65.5, 293.5, 193.5), [['204px', '304px']], 'the caret higher up than the last line');
  to(44, 32); assert.deepEqual(to(136, 65.5), [['76px', '136px']], 'a file added beside words');
  assert.deepEqual(to(44, 32), [['136px', '44px']], 'and taken out');
  words.firstChild = null; assert.deepEqual(to(136, 65.5), [['44px', '136px']], 'control: no words, as recorded');
  // A letter on the way, in a box that is not yet high enough for it.
  box.tall = 44; box.runs = []; moves(box, words); box.runs.forEach((a) => { a.playState = 'finished'; }); box.runs = [];
  box.tall = 136; moves(box, words); box.shown = 50; words.firstChild = {}; moves(box, words);
  assert.deepEqual(heights(), [['44px', '136px'], ['76px', '136px']]);
});

test('an answered question closes from the open card to the answered one, 178 to 96, as recorded', async (t) => {
  const real = recorded('choose-b', (a) => a.type === 'WebAnimation');
  assert.deepEqual([real.timing.duration, real.timing.easing, real.keyframes.map((k) => k.height)], [MS, PANEL, ['178px', '96px']]);
  const calls = [], p = await pages(t, { PANEL, moveFrom: (el, from, curve) => calls.push([el, from.height, curve]), toBox: () => {}, readPicks: () => ({}), keepPicks: () => {} });
  const card = await p.mount('components/Cards.tsx'), props = { id: 'a', sessionId: 's', bot: 'Luna', locked: false, onChoose: () => {}, questions: [{ question: 'Which tree?', header: null, multi: false, options: [{ label: 'maple' }, { label: 'cedar' }] }] };
  const all = card.draw(props).all, answered = {}, turn = { querySelector: () => answered };
  const open = { closest: () => turn, getBoundingClientRect: () => ({ height: 178 }) };
  all.find((x) => x.props?.className === 'ask qcard').props.ref.current = { querySelector: () => open, closest: () => null };
  assert.equal(calls.length, 0);
  all.filter((x) => x.props?.className === 'ask-choice')[1].props.onClick({ detail: 1 });
  card.draw({ locked: true });
  assert.deepEqual(calls, [[answered, 178, PANEL]]);
  card.draw();
  assert.equal(calls.length, 1, 'once');
  const { box } = stand(t); box.tall = 96;
  moveFrom(box, { height: 178 }, PANEL);
  assert.deepEqual(box.runs[0].frames, [{ height: '178px', overflow: 'clip' }, { height: '96px', overflow: 'clip' }]);
});

const waits = recorded('pictures-waiting', (a) => a.timing.duration === 1400), fades = recorded('pictures-waiting', (a) => a.target?.data === 'fade loaded');
test('a picture added shimmers while it is read and then fades in, as recorded on 1.2.3; with reduced motion it stands', () => {
  const at = { width: 1042 }, tile = (read) => el('attach-pic', read ? { 'data-read': read } : {}), css = read('app/src/styles/composer.css');
  assert.match(css, new RegExp(`\\[data-read='reading'\\] \\.attach-pic-open::before \\{[^}]*animation: pic-waits ${waits.timing.duration}ms ${waits.timing.easing} infinite`));
  assert.deepEqual([waits.keyframes.map((k) => k.backgroundPositionX), waits.keyframes[0].easing], [['200%', '-200%'], 'ease-in-out']);
  assert.match(css, /@keyframes pic-waits \{ from \{ background-position: 200% 0; animation-timing-function: ease-in-out; \} to \{ background-position: -200% 0; \} \}/);
  assert.match(css, new RegExp(`\\[data-read='read'\\] img \\{ animation: pic-in ${fades.timing.duration}ms ${fades.timing.easing}; \\}`));
  assert.deepEqual(fades.keyframes.map((k) => k.opacity), ['0', '1']);
  assert.match(css, /@keyframes pic-in \{ from \{ opacity: 0; \} \}/);
  const still = /@media \(prefers-reduced-motion: reduce\) \{ ([^{}]*pic-open::before[^{}]*)\{ animation: none; \} \}/.exec(css)?.[1] ?? '';
  assert.deepEqual(parts(still, ','), [".attach-pic[data-read='reading'] .attach-pic-open::before", ".attach-pic[data-read='read'] img"]);
  assert.equal(value('animation', [tile(), el('attach-pic-open')], at), null, 'one that was read before it came stands');
});

test('the tile shimmers until its picture can be seen, however that ends; one from a kept draft never does', async (t) => {
  const p = await pages(t, { numberSame: (x) => x }), { render, reset } = await import('react');
  const row = await p.mount('components/Attachments.tsx'), gone = [];
  const one = { id: 'a', name: 'lake.png', data: '' }, whole = { ...one, data: 'AA', src: 'data:image/png;base64,AA' }, kept = { ...whole, id: 'k' };
  const items = (props) => row.draw({ files: [], pictures: [], arriving: [], onRemoveArriving: (i) => gone.push(i), onRemovePicture: () => {}, ...props }).all.filter((x) => x.props?.picture);
  const [before] = items({ arriving: [one] }), [after] = items({ pictures: [whole] }), [draft] = items({ pictures: [kept] });
  assert.equal(before.key, after.key, 'the same tile, so it shimmers on');
  const drawn = (x) => { let tree; for (let i = 0; i < 2; i++) tree = render(() => x.type(x.props)); const [open] = tree.props.children; return { read: tree.props['data-read'], busy: open.props['aria-busy'], img: open.props.children || null }; };
  for (const ends of ['onLoad', 'onError']) {
    reset();
    assert.deepEqual(drawn(before), { read: 'reading', busy: true, img: null });
    const there = drawn(after);
    assert.deepEqual([there.read, there.img.props.src], ['reading', whole.src]);
    there.img.props[ends]();
    assert.deepEqual([drawn(after).read, drawn(after).busy], ['read', undefined], ends);
  }
  // Two of them, the last one read first: each keeps its tile and its spot, and answers for itself.
  const two = { ...one, id: 'b', name: 'moon.png' }, spots = (props) => items({ place: () => 0, ...props }).map((x) => [x.key, x.props.picture.id, !!x.props.reading]);
  const [both, half] = [spots({ arriving: [one, two] }), spots({ arriving: [one], pictures: [{ ...two, data: 'AA' }] })];
  assert.deepEqual([both.map((x) => x[0]), half.map((x) => x.slice(1))], [half.map((x) => x[0]), [['a', true], ['b', false]]]);
  items({ arriving: [one], pictures: [two], place: () => 0 })[0].props.onRemove({ currentTarget: {} }); assert.deepEqual(gone, [0]);
  reset();
  const still = drawn(draft);
  assert.deepEqual([still.read, still.busy, still.img.props.onLoad], [undefined, undefined, undefined]);
});

test("a file's card shimmers as a picture's place while it is read, stands with reduced motion, and is the same card in the same spot when it is read", async (t) => {
  const css = read('app/src/styles/composer.css'), at = { width: 1042 }, card = (reading) => [el('attach-file', reading ? { 'data-read': 'reading' } : {}), el('attach-file-box')];
  const [, tile] = /reading'\] \.attach-pic-open::before \{[^}]*(linear-gradient\([^;]*\)) 0 0/.exec(css), moves = `pic-waits ${waits.timing.duration}ms ${waits.timing.easing} infinite`;
  assert.deepEqual([value('background-image', card(true), at), value('animation', card(true), at)], [tile, moves]);
  assert.equal(value('animation', card(true), { ...at, reduce: true }), 'none');
  assert.deepEqual([value('background-image', card(false), at), value('animation', card(false), at)], [null, null], 'control: one that is read');
  const p = await pages(t, { numberSame: (all) => all.map((x, i) => (all.filter((y) => y.name === x.name).length > 1 ? { ...x, name: `${x.name} (${i + 1})` } : x)) }), row = await p.mount('components/Attachments.tsx'), did = [];
  const one = (id, name) => ({ id, name, size: '2KB', data: '' }), picture = { id: 'p', name: 'p.png', data: '' };
  const drawn = (props) => { const { all } = row.draw({ files: [], pictures: [], arriving: [], place: undefined, onRemoveArriving: (i) => did.push(['reading', i]), onRemoveFile: (i) => did.push(['read', i]), onRemovePicture: () => {}, ...props }); const by = (c) => all.filter((x) => x.props?.className === c);
    return by('attach-file').map((x, i) => ({ key: x.key, says: x.props['aria-label'], reading: x.props['data-read'] === 'reading', busy: by('attach-file-open')[i].props['aria-busy'], size: by('file-size')[i].props.children, out: () => by('attach-file-remove')[i].props.onClick({ currentTarget: {} }) })); };
  const [a, b] = [one('a', 'plan.txt'), one('b', 'plan.txt')], still = ({ key, says, size }) => ({ key, says, size });
  const before = drawn({ arriving: [picture, a, b] }), half = drawn({ files: [{ ...b, data: 'AA' }], arriving: [picture, a], place: () => 0 }), after = drawn({ files: [a, b].map((x) => ({ ...x, data: 'AA' })) });
  assert.deepEqual([before, half, after].map((all) => all.map((x) => [x.reading, x.busy])), [[[true, true], [true, true]], [[true, true], [false, undefined]], [[false, undefined], [false, undefined]]]);
  assert.deepEqual(before.map((x) => [x.says, x.size]), [['plan.txt (1)', '2KB'], ['plan.txt (2)', '2KB']], 'read aloud by its name, once');
  for (const all of [half, after]) assert.deepEqual(all.map(still), before.map(still), 'the same card in the same spot');
  before[1].out(); half[0].out(); half[1].out(); assert.deepEqual(did, [['reading', 2], ['reading', 1], ['read', 0]]);
});

test("the working line's mark grows and fades in as recorded; with reduced motion the line neither shrinks nor fades as it goes", () => {
  const at = { width: 1042 }, going = (prop, m) => value(prop, [el('working leaving')], { ...at, ...m });
  const mark = recorded('ask-choice', (a) => a.timing.duration === 340);
  assert.equal(value('animation', [el('working'), el('work-mark')], at), `mark-in 340ms ${mark.keyframes[0].easing}`);
  assert.deepEqual([mark.keyframes[0].opacity, mark.keyframes[0].transform], ['0', 'scale(0.6)']);
  assert.match(read('app/src/styles/transcript.css'), /@keyframes mark-in \{ from \{ opacity: 0; transform: scale\(0\.6\); \} \}/);
  assert.equal(going('transform'), 'scale(0.92)', 'control');
  assert.deepEqual([going('transform', { reduce: true }), going('transition', { reduce: true }), going('opacity', { reduce: true })], ['none', 'none', '0']);
});
