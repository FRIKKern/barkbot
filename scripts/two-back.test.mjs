// Messages that come back unsent to the box they were written in (Composer.tsx putBack), in the same moment or apart: the
// box holds them all, and is none of them, so the picture viewer's hands all of them on as it closes (outbox.ts viewerLeft),
// and one that turns out to have gone takes no other with it. Node only: the real box and the real outbox, no browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pages} from './lib/home-page.mjs';

const LOOK = 'No answer, so it may have been sent: look first.', NOT = 'It was not sent.', NOTE = {id: 'note', name: 'note.txt', size: '7B', data: 'bm90ZQ=='}, PICTURE = {id: 'p', name: 'image.png', data: '', ref: 'p'};
class Paragraph { constructor(...lines) { this.lines = lines; } append(...x) { this.lines.push(...x); } get text() { return this.lines.map((x) => (typeof x === 'string' ? x : '\n')).join(''); } }
/** The editor, as much of it as the box asks for: paragraphs, and what is typed (`innerText`). */
class Editor extends EventTarget {
  children = [];
  get innerText() { return this.children.map((p) => p.text).join('\n\n'); }
  set innerText(t) { this.children = t ? [new Paragraph(t)] : []; }
  replaceChildren(...x) { this.children = x; }
  append(...x) { this.children.push(...x); }
  prepend(...x) { this.children.unshift(...x); }
  focus() {}
}
/** A box and the outbox behind it; `about`: the picture viewer's. The i-th message sent is not taken: `sent[i].no(line)`. */
async function open(t, more = {}) {
  let n = 0;
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), now = Date.now;
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {}});
  t.after(() => { Date.now = now; was ? Object.defineProperty(globalThis, 'navigator', was) : delete globalThis.navigator; });
  const p = await pages(t, {newId: () => `new-${++n}`, sentList: () => [], idsOf: (a, b) => [...a, ...b].map((x) => x.id).join()});
  document.createElement = () => new Paragraph();
  const editor = new Editor();
  Paragraph.prototype.after = (x) => void editor.children.push(x); // here only the last one is come after
  const page = () => import(`../app/src/chat/outbox.ts?two-back=${Math.random()}`);
  const outbox = await page(), box = await p.mount('components/Composer.tsx'), sent = [], held = [], returned = [];
  let left, own;
  let v = box.draw({
    placeholder: '', historyKey: 'ada', beside: (x) => x, onDraft: (d) => void (left = d), onHolds: (h) => void held.push(h), onBox: (b) => void (own = b ?? own), ...more,
    onSend: (text, _p, files, at) => new Promise((ok) => {
      const h = {id: at.id, text, pictures: more.about ? [PICTURE] : [], files}, out = outbox.enter('ada', h, 0, !!more.about);
      at.id = out.id;
      sent.push({text, id: out.id, no: (line) => { if (at.here()) outbox.box(out, line, !!more.about); else returned.push(text); ok(line); }});
    }),
  });
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  prompt().ref.current = editor;
  const draw = async () => { await p.soon(); v = box.draw(); await p.soon(); v = box.draw(); };
  await draw();
  return {
    sent, held, returned, editor, draw, soon: p.soon, take: (id) => own.take(id),
    ask: async (text) => { editor.innerText = text; prompt().onInput({currentTarget: editor, nativeEvent: {}}); await draw(); prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: editor}); await draw(); },
    /** The box goes: what it held, and for the viewer's, what it hands on to the bot's own. */
    close: async () => { (await import('react')).reset(); return more.about ? outbox.viewerLeft('ada', left && {id: left.id ?? '', text: left.draft ?? '', pictures: [], files: [], line: left.line}, PICTURE, (x) => x) : left; },
    /** What the next page finds of the messages. */
    reload: async () => { Date.now = () => now() + 120_000; return (await (await page()).left('ada', 's', {maybe: LOOK, beside: (x) => x}, '')).flatMap((l) => words(l.held.text)).sort(); },
  };
}
const words = (t) => (t ?? '').split('\n').filter(Boolean).sort();
const ALL = ['and what more', 'and who drew it', 'and why'];
const ORDERS = {'the first answered first': (i) => i, 'the last answered first': (i) => -i};

for (const count of [2, 3]) for (const [first, by] of Object.entries(ORDERS)) for (const [when, drawn, last] of [['apart', true, true], ['in the same moment', false, true], ['in the same moment, and the box gone before it is drawn', false, false]]) {
  const asked = ALL.slice(0, count), what = `${count} messages not sent, ${first}, ${when}`;
  const back = async (h, line = LOOK) => {
    for (const x of asked) await h.ask(x);
    assert.deepEqual(h.sent.map((s) => s.text), asked, 'all were sent');
    for (const s of [...h.sent].sort((a, b) => by(h.sent.indexOf(a) - h.sent.indexOf(b)))) { s.no(line); if (drawn) await h.draw(); }
    if (last) await h.draw(); else await h.soon();
    assert.deepEqual(words(h.editor.innerText), asked, 'control: the box shows them');
  };
  test(`the picture viewer: ${what}: closed, all are the bot's, also after a reload`, async (t) => {
    const h = await open(t, {about: 'p', wordsOnly: true});
    await back(h);
    const now = await h.close();
    assert.deepEqual(words(now?.held.text), asked);
    assert.match(now.out.line, /may have been sent/);
    assert.deepEqual(await h.reload(), asked);
  });
  test(`the bot's own box, the first with a file: ${what}: it is none of them, and one that went after all takes no other with it`, async (t) => {
    const h = await open(t, {start: {files: [NOTE]}});
    await back(h);
    if (!last) assert.equal(h.take(h.sent[by(1) > 0 ? 0 : count - 1].id), false, 'nor before it is drawn');
    await h.draw();
    const holds = h.held.at(-1);
    assert.deepEqual([words(holds.text), holds.files], [asked, [NOTE]]);
    for (const s of h.sent) { assert.notEqual(holds.id, s.id); assert.equal(h.take(s.id), false); }
    assert.deepEqual(words(h.editor.innerText), asked);
  });
}
test('the bot\'s own box goes in the moment two messages came back to it: what it leaves for its bot has both, and the file', async (t) => {
  const h = await open(t, {start: {files: [NOTE]}});
  await h.ask('one'); await h.ask('two');
  h.sent[0].no(LOOK); h.sent[1].no(NOT); await h.soon();
  const left = await h.close();
  assert.deepEqual([words(left.draft), left.files, h.sent.some((s) => s.id === left.id)], [['one', 'two'], [NOTE], false]);
  assert.match(left.line, /may have been sent/);
});
test('one that may have gone and one that did not, back in the same moment: the line says that one may have been sent', async (t) => {
  for (const lines of [[LOOK, NOT], [NOT, LOOK]]) {
    const h = await open(t);
    await h.ask('one'); await h.ask('two');
    h.sent.forEach((s, i) => s.no(lines[i])); await h.draw();
    assert.match(h.held.at(-1).line, /may have been sent/);
    await h.close();
  }
});
test('the viewer closed before the answers, or between them: each message is given to the bot', async (t) => {
  for (const before of [0, 1]) {
    const h = await open(t, {about: 'p', wordsOnly: true});
    await h.ask('one'); await h.ask('two');
    if (before) { h.sent[0].no(LOOK); await h.draw(); }
    const now = await h.close();
    for (const s of h.sent.slice(before)) s.no(LOOK);
    assert.deepEqual([...words(now?.held.text), ...h.returned].sort(), ['one', 'two']);
  }
});
test('control: one message back in an empty box is still that message, and leaves it when it went after all', async (t) => {
  const h = await open(t);
  await h.ask('one'); h.sent[0].no(LOOK); await h.draw();
  assert.equal(h.held.at(-1).id, h.sent[0].id);
  assert.equal(h.take(h.sent[0].id), true);
  assert.equal(h.editor.innerText, '');
});
