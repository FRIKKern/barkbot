// A file, and Enter in the very moment it has been read: the box has it, but is not drawn again yet. It goes with the message or stays in the
// box, and is never gone. The real box (app/src/components/Composer.tsx) with a stand-in React (lib/home-page.mjs), so that the test says when it
// is drawn, and a stand-in reader, so that it says when a file is read. No browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pages} from './lib/home-page.mjs';

class Paragraph { constructor(...lines) { this.lines = lines; } append(...x) { this.lines.push(...x); } get text() { return this.lines.map((x) => (typeof x === 'string' ? x : '\n')).join(''); } }
class Editor extends EventTarget {
  children = [];
  get innerText() { return this.children.map((p) => p.text).join('\n'); }
  set innerText(t) { this.children = t ? [new Paragraph(t)] : []; }
  replaceChildren(...x) { this.children = x; }
  append(...x) { this.children.push(...x); }
  prepend(...x) { this.children.unshift(...x); }
  closest() { return null; }
  focus() {}
}
const file = (name, type = 'text/plain', words = name) => new File([words], name, {type});
const FOUR = 'A message takes four pictures and files at most', MAY = 'This message may have been sent.', BESIDE = 'Beside others: ';
const beside = (why) => (why.startsWith(BESIDE) ? why : BESIDE + why);
/** One box. `answer`: what a send comes back with. */
async function box(t, {start, answer = async () => null, ...more} = {}) {
  let ids = 0, outer, v;
  const p = await pages(t, {newId: () => `id-${++ids}`, sentList: () => [], next: () => ++ids, fileSize: (n) => `${n}B`, svgPicture: async () => null, shrink: async (f) => new File(['s'], f.name, {type: f.type}), idsOf: (a, b) => JSON.stringify([...a, ...b].map((y) => y.id ?? y.name))});
  document.createElement = () => new Paragraph(); document.hasFocus = () => false; window.matchMedia = () => ({matches: false});
  const reads = [], real = globalThis.FileReader;
  globalThis.FileReader = class { readAsDataURL(f) { reads.push({name: f.name, ok: () => { this.result = `data:${f.type};base64,${f.name}`; this.onload(); }, no: () => { this.error = Error('gone'); this.onerror(); }}); } };
  t.after(() => { globalThis.FileReader = real; });
  const sent = [], left = [], held = [], editor = new Editor(), page = await p.mount('components/Composer.tsx');
  if (start?.draft) editor.innerText = start.draft;
  const props = {placeholder: '', historyKey: 'ada', start, beside, onBox: (b) => { outer = b ?? outer; }, onDraft: (d) => left.push(d), onHolds: (h) => held.push(h),
    onSend: (text, pictures, files, at) => { const m = {id: at.id, text, names: [...pictures, ...files].map((x) => x.name), pictures, files}; sent.push(m); return answer(m); }, ...more};
  const look = (x) => { v = page.draw(x); };
  const prompt = () => v.all.find((y) => y.props?.className === 'prompt').props;
  look(props); prompt().ref.current = editor;
  const me = {
    sent, left, held, editor, reads, soon: p.soon,
    draw: async (x) => { for (let i = 0; i < 3; i++) { look(x); x = undefined; await p.soon(); } },
    type: async (words) => { editor.innerText = words; prompt().onInput({currentTarget: editor, nativeEvent: {}}); await me.draw(); },
    /** Files are picked, and drawn as being read. */
    pick: async (...files) => { v.all.find((y) => y.props?.type === 'file').props.onChange({target: {files, value: ''}}); await p.soon(); await me.draw(); },
    /** The next file under way has been read (or not: `no`). The box is not drawn. */
    lands: async (how = 'ok') => { reads.shift()[how](); await p.soon(); },
    /** Picked, read and drawn. */
    has: async (...files) => { for (const f of files) { await me.pick(f); await me.lands(); await me.draw(); } },
    /** Pressed in the box as it was drawn last. */
    enter: async () => { prompt().onKeyDown({key: 'Enter', preventDefault() {}, nativeEvent: {}, currentTarget: editor}); await p.soon(); },
    press: async () => { v.all.find((y) => y.props?.area === 'send').props.onClick(); await p.soon(); },
    again: (...x) => outer.put(...x), part: (...x) => outer.part(...x), prompt,
    /** The bot is left with nothing drawn in between. */
    leave: async () => (await import('react')).reset(),
    get names() { const a = v.all.find((y) => y.type?.part === 'Attachments')?.props; return a ? [...a.pictures, ...a.files].map((x) => x.name) : []; },
    get line() { return v.all.find((y) => y.props?.role === 'alert')?.props.children ?? null; },
    get busy() { return !!v.all.find((y) => y.props?.area === 'send').props.busy; },
    /** What went, once each, and what stands in the box now. */
    is(went, words = '', names = [], line = null) {
      assert.deepEqual(sent.map((m) => [m.text, m.names]), went, 'sent');
      assert.deepEqual([editor.innerText, me.names], [words, names], 'in the box');
      if (line instanceof RegExp) assert.match(me.line ?? '', line); else assert.equal(me.line, line);
      assert.equal(me.busy, false, 'nothing waits to be sent');
    },
  };
  return me;
}

const KINDS = {'a file': ['a.txt', 'text/plain'], 'a picture': ['a.png', 'image/png']};
for (const [kind, [name, type]] of Object.entries(KINDS)) {
  for (const how of ['enter', 'press']) test(`${kind} read as ${how === 'enter' ? 'Enter' : 'the Send button'} is pressed goes with the words, once`, async (t) => {
    const me = await box(t);
    await me.type('see this'); await me.pick(file(name, type)); await me.lands();
    await me[how](); await me.draw();
    me.is([['see this', [name]]]);
    await me.draw(); await me.enter(); await me.draw(); assert.equal(me.sent.length, 1, 'and nothing by itself after');
  });
  test(`${kind} alone, with no words: it goes`, async (t) => {
    const me = await box(t);
    await me.pick(file(name, type)); await me.lands(); await me.enter(); await me.draw();
    me.is([['', [name]]]);
  });
  test(`${kind}, and the message comes back unsent: both are in the box, under the id that was sent`, async (t) => {
    const me = await box(t, {answer: async () => 'It was not sent.'});
    await me.type('see this'); await me.pick(file(name, type)); await me.lands(); await me.enter(); await me.draw();
    me.is([['see this', [name]]], 'see this', [name], 'It was not sent.');
    assert.equal(me.held.at(-1).id, me.sent[0].id);
  });
  test(`${kind} read as another bot is picked: the draft that is kept has it`, async (t) => {
    const me = await box(t);
    await me.type('see this'); const was = me.held.at(-1).id;
    await me.pick(file(name, type)); await me.lands(); await me.leave();
    const [d] = me.left, h = me.held.at(-1);
    assert.deepEqual([d.draft, [...d.pictures, ...d.files].map((x) => x.name)], ['see this', [name]]);
    assert.notEqual(d.id, was, 'another message than the words alone');
    assert.deepEqual([h.id, h.text, [...h.pictures, ...h.files].map((x) => x.name)], [d.id, 'see this', [name]], 'and it is kept, as if it had been drawn');
    assert.equal(me.sent.length, 0);
  });
}
test('two files in one pick, the last read as Enter is pressed: both go', async (t) => {
  const me = await box(t);
  await me.type('two'); await me.pick(file('a.txt'), file('b.txt')); await me.lands(); await me.draw(); await me.lands(); await me.enter(); await me.draw();
  me.is([['two', ['a.txt', 'b.txt']]]);
});
test('two picks, one read as Enter is pressed and one still being read: it waits for both, and goes once', async (t) => {
  const me = await box(t);
  await me.type('two'); await me.pick(file('a.txt')); await me.pick(file('b.txt')); await me.lands(); await me.enter(); await me.draw();
  assert.equal(me.sent.length, 0); assert.equal(me.busy, true);
  await me.lands(); await me.draw();
  me.is([['two', ['a.txt', 'b.txt']]]);
});
test('Enter twice in that moment: one message', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands(); await me.enter(); await me.enter(); await me.draw();
  me.is([['see this', ['a.txt']]]);
});
test('Enter while it is read, as before: it goes with the words', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.enter(); await me.draw(); assert.equal(me.sent.length, 0);
  await me.lands(); await me.draw();
  me.is([['see this', ['a.txt']]]);
});
test('Enter once it is drawn, as before: it goes at once', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.has(file('a.txt')); await me.enter();
  assert.deepEqual(me.sent.map((m) => m.names), [['a.txt']]);
});
const four = () => ['1.txt', '2.txt', '3.txt', '4.txt'].map((n) => file(n));
test('the fifth is refused as Enter is pressed: the four go, and the line says why it did not', async (t) => {
  const me = await box(t);
  await me.type('five'); await me.has(...four().slice(0, 3)); await me.pick(file('4.txt')); await me.pick(file('5.txt'));
  await me.lands(); await me.draw(); await me.lands(); await me.enter(); await me.draw();
  me.is([['five', ['1.txt', '2.txt', '3.txt', '4.txt']]], '', [], FOUR);
});
test('the fourth is read as Enter is pressed: all four go, with no line', async (t) => {
  const me = await box(t);
  await me.type('four'); await me.has(...four().slice(0, 3)); await me.pick(file('4.txt')); await me.lands(); await me.enter(); await me.draw();
  me.is([['four', ['1.txt', '2.txt', '3.txt', '4.txt']]]);
});
test('one that cannot be read, known as Enter is pressed: the words go, and the line names it', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands('no'); await me.enter(); await me.draw();
  me.is([['see this', []]], '', [], 'a.txt could not be read');
});
test('one that cannot be read, with no words: nothing goes, and the line names it', async (t) => {
  const me = await box(t);
  await me.pick(file('a.txt')); await me.lands('no'); await me.enter(); await me.draw();
  me.is([], '', [], 'a.txt could not be read');
});
test('refused at once, with nothing to read, and Enter in that moment: the line is there', async (t) => {
  const me = await box(t);
  await me.type('see this'); me.prompt().onPaste({clipboardData: {files: [file('a.zip', 'application/zip')], getData: () => '', types: ['Files']}, preventDefault() {}, currentTarget: me.editor}); await me.soon();
  await me.enter(); await me.draw();
  me.is([['see this', []]], '', [], 'a.zip is not a picture, a text file or a PDF');
});
test('a line that was there to be read goes with the next send, as before', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands('no'); await me.draw(); assert.equal(me.line, 'a.txt could not be read');
  await me.enter(); await me.draw();
  me.is([['see this', []]]);
});
test('a long paste that waits as a file, and Enter as it has been read: it goes, and no line says that it waits', async (t) => {
  const me = await box(t), long = 'word '.repeat(1000);
  await me.type('see this'); me.prompt().onPaste({clipboardData: {files: [], getData: (k) => (k === 'text/plain' ? long : ''), types: ['text/plain']}, preventDefault() {}, currentTarget: me.editor}); await me.soon(); await me.draw();
  me.reads.shift().ok(); for (let i = 0; i < 5; i++) await new Promise((ok) => setTimeout(ok, 5));
  await me.enter(); await me.draw();
  me.is([['see this', ['Pasted text.txt']]]);
});
test('a message comes back unsent with its file as Enter is pressed: all of it goes, none is lost', async (t) => {
  const me = await box(t);
  await me.type('new');
  assert.equal(me.again({id: 'old', text: 'earlier', pictures: [], files: [{id: 'f', name: 'old.txt', size: '1B', data: 'x'}]}, 'It was not sent.', 1), true);
  await me.enter(); await me.draw();
  me.is([['earlier\nnew', ['old.txt']]]);
});
test('the same with a picture', async (t) => {
  const me = await box(t);
  await me.type('new');
  me.again({id: 'old', text: 'earlier', files: [], pictures: [{id: 'p', name: 'old.png', data: 'x', src: 'x'}]}, 'It was not sent.', 1);
  await me.enter(); await me.draw();
  me.is([['earlier\nnew', ['old.png']]]);
});
test('a message comes back just as the one that waited is to go: it waits for one drawing more, and is not left waiting', async (t) => {
  let once = true;
  const me = await box(t, {onHolds: (h) => { if (!once || !h.files.length) return; once = false; me.again({id: 'old', text: 'earlier', pictures: [], files: [{id: 'f', name: 'old.txt', size: '1B', data: 'x'}]}, 'It was not sent.', 1); }});
  await me.type('new'); await me.pick(file('a.txt')); await me.lands(); await me.enter(); await me.draw();
  assert.equal(once, false); assert.equal(me.sent.length, 1); assert.deepEqual([...me.sent[0].names].sort(), ['a.txt', 'old.txt']); assert.deepEqual([me.editor.innerText, me.names, me.busy], ['', [], false]);
});
test('a file goes from the box with another tab\'s message as Enter is pressed: it is not sent once more', async (t) => {
  const me = await box(t, {start: {id: 's', draft: 'mine', files: [{id: 'f', name: 'old.txt', size: '1B', data: 'x'}]}});
  await me.draw(); me.part(['f']); await me.enter(); await me.draw();
  me.is([['mine', []]]);
});
test('a file read as the message before it has gone and the box is not drawn since: the next Enter sends it, and the first one\'s file goes once', async (t) => {
  const me = await box(t);
  await me.type('first'); await me.has(file('a.txt')); me.prompt().onPaste({clipboardData: {files: [file('b.txt')], getData: () => '', types: ['Files']}, preventDefault() {}, currentTarget: me.editor}); await me.soon();
  // Drawn without the read, sent by the page itself, and then read.
  await me.enter(); await me.lands(); await me.draw();
  me.is([['first', ['a.txt', 'b.txt']]]);
});
test('the bot is busy: nothing goes, the words and the file stay', async (t) => {
  const me = await box(t, {stays: () => 'Ada is working.'});
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands(); await me.enter(); await me.draw();
  me.is([], 'see this', ['a.txt']);
});
test('the bot gets busy between Enter and the drawing: nothing goes, the words and the file stay', async (t) => {
  let busy = false;
  const me = await box(t, {stays: () => (busy ? 'Ada is working.' : null)});
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands(); await me.enter(); busy = true; await me.draw();
  me.is([], 'see this', ['a.txt']);
});
test('sent, and another bot is picked before the box is drawn: no draft of it is left', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.has(file('a.txt')); await me.enter(); await me.leave();
  assert.deepEqual(me.sent.map((m) => m.names), [['a.txt']]);
  assert.deepEqual(me.left, [null]); assert.deepEqual([me.held.at(-1).id, me.held.at(-1).text, me.held.at(-1).files], ['', '', []]);
});
test('Enter in that moment, and another bot is picked before the box is drawn: nothing goes, and the draft has the file', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands(); await me.enter(); await me.leave();
  assert.equal(me.sent.length, 0); assert.deepEqual([me.left[0].draft, me.left[0].files.map((f) => f.name)], ['see this', ['a.txt']]);
});
test('a draft with a line that it may have been sent, a file read as the bot is left: the line is of what stands beside it', async (t) => {
  const me = await box(t, {start: {id: 's', draft: 'mine', line: MAY}});
  await me.draw(); await me.pick(file('a.txt')); await me.lands(); await me.leave();
  assert.deepEqual([me.left[0].line, me.left[0].files.map((f) => f.name)], [BESIDE + MAY, ['a.txt']]);
});
test('a file asked for as not kept is added again as the bot is left: it is not asked for any more', async (t) => {
  const me = await box(t, {start: {id: 's', draft: 'mine', line: 'Not kept, so add again: a.txt.'}});
  await me.draw(); await me.pick(file('a.txt')); await me.lands(); await me.leave();
  assert.deepEqual([me.left[0].line ?? null, me.left[0].files.map((f) => f.name)], [null, ['a.txt']]);
});
test('left with nothing new since it was drawn: nothing more is told than before', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.has(file('a.txt')); const n = me.held.length; await me.leave();
  assert.equal(me.held.length, n); assert.deepEqual(me.left[0].files.map((f) => f.name), ['a.txt']);
});
test('a start that sends by itself goes once, also with a kept file that comes in that moment', async (t) => {
  const me = await box(t, {start: {id: 's', draft: 'hello', send: true}, restored: {id: 'k', files: [{id: 'f', name: 'kept.txt', size: '1B', data: 'x'}]}});
  await me.draw({restored: undefined});
  assert.equal(me.sent.length <= 1, true); assert.deepEqual([...me.sent.flatMap((m) => m.names), ...me.names], ['kept.txt']);
});
test('voice: listening as the file has been read and Enter is pressed: it stops, and the words and the file go', async (t) => {
  const did = [], was = globalThis.HTMLElement;
  const me = await box(t);
  globalThis.HTMLElement = class {}; t.after(() => { globalThis.HTMLElement = was; });
  window.SpeechRecognition = class { start() { did.push('start'); } stop() { did.push('stop'); } abort() { did.push('abort'); } };
  document.createTextNode = () => ''; me.editor.appendChild = () => {};
  await me.type('said'); await me.pick(file('a.txt'));
  window.dispatchEvent(Object.assign(new Event('keydown', {cancelable: true}), {code: 'KeyD', key: 'd', metaKey: true})); await me.draw();
  assert.deepEqual(did, ['start']);
  await me.lands(); await me.enter(); await me.draw();
  assert.deepEqual(did, ['start', 'abort']); me.is([['said', ['a.txt']]]);
});
test('the line of a file that did not go is there till its person writes, or adds another', async (t) => {
  for (const next of ['type', 'pick']) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file('a.txt')); await me.lands('no'); await me.enter(); await me.draw();
    assert.equal(me.line, 'a.txt could not be read');
    if (next === 'type') await me.type('n'); else await me.pick(file('b.txt'));
    assert.equal(me.line, null, next); await me.leave();
  }
});
test('a picture made smaller, read as Enter is pressed: it goes, and no line speaks of it', async (t) => {
  const me = await box(t);
  await me.type('big'); await me.pick(file('a.png', 'image/png', 'x'.repeat(3_000_001))); await me.lands(); await me.enter(); await me.draw();
  me.is([['big', ['a.png']]]);
});
test('Enter in that moment, the bot switched before any drawing, and opened again: the box has all, nothing waits, and the next Enter sends it once', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.lands(); await me.enter(); await me.leave();
  const [d] = me.left, next = await box(t, {start: {id: d.id, draft: d.draft, files: d.files}});
  await next.draw(); next.is([], 'see this', ['a.txt']);
  await next.enter(); await next.draw(); next.is([['see this', ['a.txt']]]); assert.equal(next.sent[0].id, d.id, 'the same message'); assert.equal(me.sent.length, 0);
});
test('Enter while it is read, and the bot is switched before that is over: nothing goes, then or after', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.enter(); await me.draw(); await me.leave(); await me.lands();
  assert.equal(me.sent.length, 0); assert.equal(me.left[0].draft, 'see this');
});
test('the same file refused twice, so that nothing new is drawn: Enter is not left waiting', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.pick(file('a.txt')); await me.lands('no'); await me.draw(); await me.lands('no'); await me.enter(); await me.draw();
  me.is([['see this', []]], '', [], 'a.txt could not be read');
});
test('a message comes back unsent as the bot is left: the draft that is left has it, and the box tells nothing more than before', async (t) => {
  const me = await box(t);
  await me.type('new'); const n = me.held.length;
  me.again({id: 'old', text: 'earlier', pictures: [], files: [{id: 'f', name: 'old.txt', size: '1B', data: 'x'}]}, 'It was not sent.', 1); await me.leave();
  assert.deepEqual([me.left[0].draft, me.left[0].files.map((f) => f.name)], ['earlier\nnew', ['old.txt']]); assert.equal(me.held.length, n);
});
