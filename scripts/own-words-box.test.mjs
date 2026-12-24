// The line over the box about words from another tab, and where those words come, in the real box (app/src/components/Composer.tsx) over what the
// real modules answer (lib/tabs.mjs): rule r of lib/keep-words-same.mjs step by step, with no browser. The page between them is a few lines of
// routes/index.tsx, whose `beside` is read there.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {W, tab, close, sleep, tick, reset} from './lib/tabs.mjs';
import {pages} from './lib/home-page.mjs';

const OTHER = 'Some of this was written in another tab.', LATER = 'A later version of this was sent. Look in the conversation before sending it.';
class Paragraph { constructor(...lines) { this.lines = lines; } append(...x) { this.lines.push(...x); } get text() { return this.lines.map((x) => (typeof x === 'string' ? x : '\n')).join(''); } }
class Editor extends EventTarget {
  children = [];
  get innerText() { return this.children.map((p) => p.text).join('\n'); }
  set innerText(t) { this.children = t ? [new Paragraph(t)] : []; }
  replaceChildren(...x) { this.children = x; }
  append(...x) { this.children.push(...x); }
  prepend(...x) { this.children.unshift(...x); }
  focus() {}
}
/** Waits for what takes a busy machine its time, a promise or what is asked again and again; says so if it never comes. */
async function comes(what, is, ms = 20_000) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new assert.AssertionError({message: `waited ${ms / 1000} s and it never came: ${what}`})), ms); });
  const asked = async () => { while (timer && !is()) await sleep(5); };
  try { return await Promise.race([typeof is === 'function' ? asked() : is, late]); } finally { clearTimeout(timer); timer = null; }
}
/** Tabs, each with the real box for one bot, of which one stands on the page at a time; `plain`: only what its box tells the modules. The
 *  modules of all of them are read first: from then on the page's stand-ins are in the way. */
async function tabs(t, n, plain) {
  reset();
  const all = [];
  for (let i = 0; i < n; i++) all.push(await tab('s', {ls: W.disk}));
  const source = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(source, /^const beside = \(why: string\) => outbox\.asWritten\(besideOthers\(why\)\)$/m);
  assert.match(source, /<Composer [^\n]*sentToo=\{\(id, line\) => outbox\.sentToo\(chat\.botId, id, line\)\}/);
  assert.match(source, /<Composer [^\n]*restored=\{stored\} onRestored=\{\(\) => draftKept\.drawn\(chat\.botId\)\}/);
  const p = await pages(t, {newId: () => all[0].o.newId(), sentList: () => [], fileSize: (n) => `${n}B`, idsOf: (a, b) => JSON.stringify([...a, ...b].map((y) => y.id ?? y.name))});
  document.createElement = () => new Paragraph(); document.hasFocus = () => false; window.matchMedia = () => ({matches: false});
  return all.map((x, i) => (i < plain ? told(x) : box(p, x)));
}
const linesOf = ({o, conv}) => ({maybe: 'This message may have been sent.', beside: (why) => o.asWritten(conv.besideOthers(why))});
function told(x) {
  const {o, d} = x, LINES = linesOf(x);
  let holds = o.EMPTY;
  return {
    show: async () => { holds = (await d.load('ada', 's', undefined, LINES, () => true)) ?? o.EMPTY; d.placed('ada', LINES); d.drawn('ada'); await tick(); },
    type: async (text, files = []) => { holds = {...o.EMPTY, id: o.newId(), text, files}; o.changed('ada', holds.id, d.hold('ada', holds, LINES)); await sleep(3); },
    /** What it holds is sent and taken. */
    sent: () => { const {id, text} = holds, out = o.enter('ada', holds, 0); x.notes.note(id, 's', text, []); x.notes.took(id); d.hold('ada', o.EMPTY, LINES); o.drop(out); },
    /** The same, but its page has not done with it: the message's row stands still. */
    leaves: () => { const {id, text} = holds; o.enter('ada', holds, 0); d.moving('ada'); void d.hold('ada', o.EMPTY, LINES); x.notes.note(id, 's', text, []); x.notes.took(id); },
    /** Sent, and on its way till what it answers is called. */
    goes: () => { const {id, text} = holds, out = o.enter('ada', holds, 0); d.moving('ada'); holds = o.EMPTY; void d.hold('ada', o.EMPTY, LINES); x.notes.note(id, 's', text, []); return () => { x.notes.took(id); o.drop(out); d.again('ada', LINES); }; },
    close: () => close(x), get says() { return [holds.text, holds.line ?? null]; },
  };
}
function box(p, x) {
  const {o, d} = x, LINES = linesOf(x), {beside} = LINES;
  let v, page, editor, props, drafts, outer, ends = () => {};
  const draw = async (more) => { for (let i = 0; i < 3; i++) { v = page.draw(more); more = undefined; await p.soon(); await tick(); } };
  /** The bot is opened, as Home does it: the box at once, and what this browser keeps for it as it is read. */
  const show = async (bot = 'ada', drawn = true) => {
    ends();
    let alive = true;
    const start = bot === 'ada' ? drafts : undefined, {reset: leave} = await import('react');
    ends = () => { alive = false; leave(); };
    page = await p.mount('components/Composer.tsx'); editor = new Editor();
    if (start?.draft) editor.innerText = start.draft;
    props = {placeholder: '', historyKey: bot, start, beside, sentToo: (id, line) => o.sentToo(bot, id, line), onRestored: () => d.drawn(bot), ...(x.asks && {lost: (now, drafts) => { const how = o.lost(bot, 's', now, drafts); return how && {line: 'An earlier try may have been sent.', kept: how === 'here'}; }}), onBox: (b) => { outer = b; }, onSend: async () => null, onDraft: (g) => { if (bot === 'ada') drafts = g ?? undefined; }, onHolds: (h) => void (x.open && o.changed(bot, h.id, d.hold(bot, h, LINES)))};
    v = page.draw(props); v.all.find((y) => y.props?.className === 'prompt').props.ref.current = editor;
    const found = await d.load(bot, 's', start && {id: start.id ?? '', text: start.draft?.trim() ?? '', pictures: start.pictures ?? [], files: start.files ?? [], line: start.line}, LINES, () => alive);
    if (!drawn) return d.placed(bot, LINES); // the bot is left before React has drawn it
    await draw(found ? {restored: {id: found.id, draft: found.text || undefined, pictures: found.pictures, files: found.files, line: found.line, pieces: found.pieces}} : undefined);
    d.placed(bot, LINES); await tick();
  };
  return {
    /** The browser tells the page that another tab has written: it is drawn again if it listens. */
    hears: async () => { const was = (await import('react')).heard; window.dispatchEvent(new Event('storage')); if ((await import('react')).heard > was) await draw(); },
    show, close: () => { close(x); ends(); },
    type: async (words) => { editor.innerText = words; v.all.find((y) => y.props?.className === 'prompt').props.onInput({currentTarget: editor, nativeEvent: {}}); await draw(); await sleep(3); },
    /** Told that a message was taken, as the page does it (routes/index.tsx partFiles). */
    /** The box asks of its words too whether they may have gone, as the page has it do (`lost`). */
    asks: () => { x.asks = true; },
    /** A file is taken out with its own button, and put back with the Undo beside it. */
    takeOut: async (at = 0) => { const {files, onRemoveFile, onUndoable} = v.all.find((y) => y.type?.part === 'Attachments').props; onRemoveFile(at); onUndoable({file: files[at], at}); await draw(); await sleep(3); },
    undo: async () => { v.all.find((y) => y.props?.children === 'Undo').props.onClick(); await draw(); await sleep(3); },
    /** Words this box sent and no answer came for; they came back, and it was emptied. */
    unheard: async (text) => { const out = o.enter('ada', {...o.EMPTY, id: o.newId(), text}, 0); x.notes.note(out.id, 's', text, []); o.box(out, LINES.maybe); o.changed('ada', '', d.hold('ada', o.EMPTY, LINES)); await sleep(3); },
    took: async () => { const its = d.wentWith?.('ada'); if (its) outer.part(its.files, its.line); await draw(); await sleep(3); },
    /** Every read of the store of files is held from here: what lets each go. */
    hold: () => { const reads = [], {open} = x.idb; x.idb.open = (name) => { const r = open(name); let its; Object.defineProperty(r, 'result', {get: () => its, set: (db) => { its = {...db, transaction: (...of) => { const tx = db.transaction(...of), {objectStore} = tx; tx.objectStore = () => { const s = objectStore(), {get} = s; s.get = (k) => { const q = get(k), asked = {get result() { return q.result; }}; q.onsuccess = () => reads.push(() => asked.onsuccess()); return asked; }; return s; }; return tx; }}; }}); return r; }; return reads; },
    pick: async (file) => { v.all.find((y) => y.props?.type === 'file').props.onChange({target: {files: [file], value: ''}}); for (let i = 0; i < 6; i++) { await sleep(5); await draw(); } },
    get editor() { return editor; },
    get files() { return v.all.find((y) => y.type?.part === 'Attachments')?.props.files.map((f) => f.name) ?? []; },
    get says() { return [editor.innerText, v.all.find((y) => y.props?.role === 'alert')?.props.children ?? null]; },
  };
}

test('rule r: words in two tabs, one loaded again, the other closed: they come beside what stands there, and the line says so till its person writes', async (t) => {
  const [first, two, again, last] = await tabs(t, 4, 2);
  await first.show(); await first.type('written in the first tab');
  await two.show(); assert.deepEqual(two.says, ['written in the first tab', null], 'read in the second');
  await two.type('written in the second tab');
  assert.deepEqual(first.says, ['written in the first tab', null]);
  await first.type('written in the first tab, and more');
  first.close(); await again.show();
  assert.deepEqual(again.says, ['written in the first tab, and more', null], 'loaded again');
  assert.deepEqual(two.says, ['written in the second tab', null]);
  two.close();
  assert.deepEqual(again.says, ['written in the first tab, and more', null], 'not before the bot is opened');
  await again.show('bo'); await again.show('ada');
  const both = 'written in the second tab\nwritten in the first tab, and more';
  assert.deepEqual(again.says, [both, OTHER], 'opened again');
  again.close(); await last.show();
  assert.deepEqual(last.says, [both, OTHER], 'loaded again');
  await last.type(`${both}!`);
  assert.deepEqual(last.says, [`${both}!`, null], 'its person writes');
});
test('in a box in use, what was written later comes after what stands there', async (t) => {
  const [b, a] = await tabs(t, 2, 1);
  await a.show(); await b.show(); await a.type('one'); await b.type('two'); b.close();
  await a.show('bo'); await a.show('ada');
  assert.deepEqual(a.says, ['one\ntwo', OTHER]);
  await a.type('one\ntwo, more'); assert.deepEqual(a.says, ['one\ntwo, more', null]);
});
const SENT = 'This was sent from another tab. Look in the conversation before sending it again.';
test('sent from another tab with this box open: the words stay, the line comes at once, is there after another bot, and goes as its person writes', async (t) => {
  const [b, a] = await tabs(t, 2, 1);
  await a.show(); await a.type('can you'); await b.show(); await b.type('can you please'); await b.type('can you');
  await a.hears(); assert.deepEqual(a.says, ['can you', null]);
  b.sent(); await tick(); await a.hears(); assert.deepEqual(a.says, ['can you', SENT]);
  await a.show('bo'); assert.deepEqual(a.says, ['', null]); await a.show('ada'); assert.deepEqual(a.says, ['can you', SENT]);
  await a.type('can you c'); assert.deepEqual(a.says, ['can you c', null]);
});
test('words of a closed tab found for a box in use, and the bot left before they were drawn: they come the next time, and are kept when their person writes on', async (t) => {
  const [b, a, c] = await tabs(t, 3, 1);
  await a.show(); await b.show(); await a.type('one'); await b.type('two'); b.close();
  await a.show('bo'); await a.show('ada', false); await a.show('bo'); await a.show('ada');
  assert.deepEqual(a.says, ['one\ntwo', OTHER]);
  await a.type('one\ntwo, more'); a.close(); await c.show(); assert.deepEqual(c.says, ['one\ntwo, more', null]);
});
test('an older version of what was sent says so over the box, till its person writes', async (t) => {
  const [a, b, c] = await tabs(t, 3, 2);
  await a.show(); await a.type('can you'); await b.show(); await b.type('can you call Ada');
  b.sent(); a.close(); await c.show();
  assert.deepEqual(c.says, ['can you', LATER]);
  await c.type('can you, please'); assert.deepEqual(c.says, ['can you, please', null]);
});
test('only a file waits, the page is loaded again and every read of the store is held: let go, the file is back, and the box is the same, empty, with the focus', async (t) => {
  const [a, b] = await tabs(t, 2, 1);
  await a.show(); await a.type('', [{id: 'f', name: 'note.txt', size: '3B', data: 'bm8='}]); await comes('the file in the store', () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.name === 'note.txt')); a.close();
  const reads = b.hold(), shown = b.show();
  await comes('two reads held at once', () => reads.length > 1); assert.deepEqual(b.files, []);
  const box = b.editor, moved = []; document.activeElement = box; box.focus = () => moved.push('focus');
  reads.splice(0).forEach((answer) => answer()); reads.push = (answer) => answer();
  await comes('the box, once the reads are let go', shown);
  assert.deepEqual(b.files, ['note.txt']); assert.equal(b.editor, box); assert.equal(document.activeElement, box); assert.deepEqual(moved, []);
  assert.deepEqual(b.says, ['', null]);
});
test('only a file waits and its tab is closed before the store has it: the box says that it is not kept, once, and is empty with the focus', async (t) => {
  const [a, b, c] = await tabs(t, 3, 1);
  await a.show(); W.idbMode = (mode) => (mode === 'readwrite' ? 'fail' : 'ok'); await a.type('', [{id: 'f', name: 'note.txt', size: '3B', data: 'bm8='}]); a.close(); W.idbMode = () => 'ok';
  await b.show(); assert.deepEqual([b.files, b.says], [[], ['', 'Not kept, so add again: note.txt.']]);
  b.close(); await c.show(); assert.deepEqual([c.files, c.says], [[], ['', null]], 'loaded again');
  await c.type('words'); assert.deepEqual(c.says, ['words', null]);
});
test('a file alone was lost with its tab, and the bot is opened again in a tab that shows the words of another open one: the line comes beside them, and nothing names the file any more', async (t) => {
  const [a, x, b] = await tabs(t, 3, 2);
  await a.show(); await a.type('of an open tab'); await b.show(); assert.deepEqual(b.says, ['of an open tab', null]);
  W.idbMode = (mode) => (mode === 'readwrite' ? 'fail' : 'ok'); await x.type('', [{id: 'f', name: 'note.txt', size: '3B', data: 'bm8='}]); x.close(); W.idbMode = () => 'ok';
  await b.show('bo'); await b.show('ada'); assert.deepEqual([b.files, b.says], [[], ['of an open tab', 'Not kept, so add again: note.txt.']]);
  assert.deepEqual(Object.keys(W.disk).filter((k) => k.startsWith('barkbot.own.') && W.disk[k].includes('note.txt') && JSON.parse(W.disk[k]).items.length), []); assert.deepEqual(a.says, ['of an open tab', null]);
});
for (const stores of [true, false]) test(`a file alone was lost, and is added again in the real box as the line asks: the line goes at once${stores ? ', and is not back when the page is loaded again' : '; the store refuses it once more, and the next page names it once'}`, async (t) => {
  const {FileReader} = globalThis; t.after(() => { globalThis.FileReader = FileReader; });
  globalThis.FileReader = class { readAsDataURL(f) { void f.arrayBuffer().then((b) => { this.result = `data:;base64,${Buffer.from(b).toString('base64')}`; this.onload(); }); } };
  const [a, b, c] = await tabs(t, 3, 1), refuse = () => { W.idbMode = (mode) => (mode === 'readwrite' ? 'fail' : 'ok'); }, LOST = 'Not kept, so add again: note.txt.';
  await a.show(); refuse(); await a.type('', [{id: 'f', name: 'note.txt', size: '3B', data: 'bm8='}]); a.close(); W.idbMode = () => 'ok';
  await b.show(); assert.deepEqual([b.files, b.says], [[], ['', LOST]]); if (!stores) refuse();
  await b.pick(new File(['no'], 'other.txt', {type: 'text/plain'})); assert.deepEqual([b.files, b.says], [['other.txt'], ['', LOST]], 'another file');
  await b.pick(new File(['no!'], 'note.txt', {type: 'text/plain'})); assert.deepEqual([b.files, b.says], [['other.txt', 'note.txt'], ['', null]], 'added');
  if (stores) await comes('both in the store', () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.length === 2);
  b.close(); W.idbMode = () => 'ok'; await c.show();
  assert.deepEqual([c.files, c.says], stores ? [['other.txt', 'note.txt'], ['', null]] : [[], ['', 'Not kept, so add again: other.txt, note.txt.']], 'loaded again');
});
for (const words of ['', 'see this']) test(`${words ? 'words and a file are' : 'a file alone is'} sent and taken, and the tab goes before the store has moved the file: the real box says nothing, nor of the words typed next`, async (t) => {
  const [a, b] = await tabs(t, 2, 1);
  await a.show(); W.idbMode = (mode) => (mode === 'readwrite' ? 'fail' : 'ok'); await a.type(words, [{id: 'f', name: 'note.txt', size: '3B', data: 'bm8='}]);
  a.leaves(); await tick(); a.close(); W.idbMode = () => 'ok';
  await b.show(); assert.deepEqual([b.files, b.says], [[], ['', null]]); await b.type('quite new words'); assert.deepEqual(b.says, ['quite new words', null]);
});
// The page's own few lines for it (partFiles), as they stand there.
for (const typed of ['', 'and this']) test(`a file that is on its way from another tab stands here with its doubt, and that message is taken${typed && ', with words typed beside it'}: the file and the line leave, the words and a file of one's own stay`, async (t) => {
  const source = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.match(source, /const its = open && draftKept\.wentWith\(open\.botId\)\n  if \(its\) open\.box\.part\(its\.files, its\.line\)/);
  assert.match(source, /leave\(id\)\n      partFiles\(openBox\.current\)/); assert.match(source, /useEffect\(\(\) => partFiles\(openBox\.current\), \[stored, looked\]\)/);
  const {FileReader} = globalThis; t.after(() => { globalThis.FileReader = FileReader; });
  globalThis.FileReader = class { readAsDataURL(f) { void f.arrayBuffer().then((b) => { this.result = `data:;base64,${Buffer.from(b).toString('base64')}`; this.onload(); }); } };
  const [a, b] = await tabs(t, 2, 1), F = {id: 'f', name: 'note.txt', size: '3B', data: 'bm8='};
  await a.show(); await a.type('', [F]); await comes('the file in the store', () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.id === 'f'));
  W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); const done = a.goes(); await sleep(5);
  b.asks(); await b.show(); assert.deepEqual([b.files, b.says[0]], [['note.txt'], '']); assert.match(b.says[1], /may have been sent/);
  if (typed) { await b.type(typed); await b.pick(new File(['bo'], 'note.txt', {type: 'text/plain'})); assert.deepEqual(b.files, ['note.txt', 'note.txt']); assert.match(b.says[1], /may have been sent/); }
  await b.took(); assert.equal(b.files.length, typed ? 2 : 1, 'not before it is taken');
  done(); await tick(); await b.took();
  assert.deepEqual([b.files, b.says], [typed ? ['note.txt'] : [], [typed, null]]);
  if (typed) { await b.type('and this!'); assert.deepEqual([b.files, b.says], [['note.txt'], ['and this!', null]]); }
});
/** A file on its way from the first tab, whose store does not move it, shown with its doubt in the real box of the second; `done`: it is taken, and the box is told. */
async function lentTo(t, n = 2, before) {
  const [a, b, ...more] = await tabs(t, n, 1), F = {id: 'f', name: 'note.txt', size: '3B', data: 'bm8='};
  b.asks(); more.forEach((c) => c.asks()); await before?.(b);
  await a.show(); await a.type('', [F]); await comes('the file in the store', () => W.dbs['barkbot-waiting']?.all.get('ada')?.files.some((f) => f.id === 'f'));
  W.idbMode = (what) => (what === 'readwrite' ? 'fail' : 'ok'); const took = a.goes(); await sleep(5);
  await b.show(); assert.deepEqual(b.files, ['note.txt']); assert.match(b.says[1], MAY);
  return {a, b, more, done: async () => { took(); await tick(); await b.took(); }};
}
const MAY = /may have been sent/;
test('a file is taken out here, its message is taken, and Undo is pressed: the file is back with the line that it may have been sent, also when written on, taken out once more, and in the next tab', async (t) => {
  const {a, b, more: [c], done} = await lentTo(t, 3);
  await b.type('and this'); await b.takeOut(); assert.deepEqual([b.files, b.says[0]], [[], 'and this']);
  await done(); assert.deepEqual([b.files, b.says], [[], ['and this', null]], 'no doubt of the words');
  await b.undo(); assert.deepEqual([b.files, b.says[0]], [['note.txt'], 'and this']); assert.match(b.says[1] ?? '', MAY);
  await b.type('and this!'); assert.match(b.says[1] ?? '', MAY);
  await b.takeOut(); assert.deepEqual([b.files, b.says], [[], ['and this!', null]]); await b.undo(); assert.match(b.says[1] ?? '', MAY);
  W.idbMode = () => 'ok'; await b.type('and this, too'); await sleep(20); b.close(); a.close(); await tick();
  await c.show(); assert.deepEqual([c.files, c.says[0]], [['note.txt'], 'and this, too']); assert.match(c.says[1] ?? '', MAY);
});
test('the same with nothing beside the file, and with Undo pressed before its message is taken: never there with no line', async (t) => {
  const {b, done} = await lentTo(t);
  await b.takeOut(); assert.deepEqual([b.files, b.says], [[], ['', null]]); await done(); await b.undo(); assert.deepEqual(b.files, ['note.txt']); assert.match(b.says[1] ?? '', MAY);
});
test('Undo before the message is taken: the file leaves with it as it would have', async (t) => {
  const {b, done} = await lentTo(t);
  await b.type('and this'); await b.takeOut(); await b.undo(); assert.deepEqual(b.files, ['note.txt']); assert.match(b.says[1] ?? '', MAY);
  await done(); assert.deepEqual([b.files, b.says], [[], ['and this', null]]);
});
test('a file of one\'s own is taken out, another tab\'s message is taken, and Undo is pressed: no line comes with it', async (t) => {
  const {FileReader} = globalThis; t.after(() => { globalThis.FileReader = FileReader; });
  globalThis.FileReader = class { readAsDataURL(f) { void f.arrayBuffer().then((b) => { this.result = `data:;base64,${Buffer.from(b).toString('base64')}`; this.onload(); }); } };
  const {b, done} = await lentTo(t);
  await b.type('and this'); await b.pick(new File(['mine'], 'mine.txt', {type: 'text/plain'})); await b.takeOut(1); await done(); assert.deepEqual([b.files, b.says], [[], ['and this', null]]);
  await b.undo(); assert.deepEqual([b.files, b.says], [['mine.txt'], ['and this', null]]);
});
test('words of one\'s own that may have gone are typed again beside the file, which is taken out: its message is taken, and the words are still said to be in doubt', async (t) => {
  const {b, done} = await lentTo(t, 2, (b) => b.unheard('call Ada at nine'));
  await b.type('call Ada at nine'); await b.takeOut(); assert.match(b.says[1] ?? '', MAY);
  await done(); assert.deepEqual([b.files, b.says[0]], [[], 'call Ada at nine']); assert.match(b.says[1] ?? '', MAY);
  await b.type('quite other words'); assert.deepEqual(b.says, ['quite other words', null]);
});
