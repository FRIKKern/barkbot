// A file, and Enter in the very moment it has been read: the box has it, but is not drawn again yet. It goes with the message or stays in the
// box, and is never gone. The real box (app/src/components/Composer.tsx) with a stand-in React (lib/home-page.mjs), so that the test says when it
// is drawn, and a stand-in reader, so that it says when a file is read. No browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {took} from '../app/src/chat/sent-notes.ts';
import {shrink} from '../app/src/chat/shrink.ts';
import {pages} from './lib/home-page.mjs';

class Paragraph { constructor(...lines) { this.lines = lines; } append(...x) { this.lines.push(...x); } appendChild(x) { this.lines.push(x); } get text() { return this.lines.map((x) => (typeof x === 'string' ? x : x.data ?? '\n')).join(''); } }
class Editor extends EventTarget {
  children = [];
  get innerText() { return this.children.map((p) => p.text).join('\n'); }
  set innerText(t) { this.children = t ? [new Paragraph(t)] : []; }
  replaceChildren(...x) { this.children = x; }
  append(...x) { this.children.push(...x); }
  prepend(...x) { this.children.unshift(...x); }
  closest() { return null; }
  contains() { return true; }
  get lastChild() { return this.children.at(-1) ?? null; }
  appendChild(x) { this.children.push(x); }
  focus() {}
}
const file = (name, type = 'text/plain', words = name) => new File([words], name, {type});
const FOUR = 'A message takes four pictures and files at most', MAY = 'This message may have been sent.', BESIDE = 'Beside others: ';
const beside = (why) => (why.startsWith(BESIDE) ? why : BESIDE + why);
/** One box. `answer`: what a send comes back with. */
async function box(t, {start, answer = async () => null, given = {}, ...more} = {}) {
  let ids = 0, outer, v;
  const p = await pages(t, {newId: () => `id-${++ids}`, sentList: () => [], next: () => ++ids, fileSize: (n) => `${n}B`, svgPicture: async () => null, shrink: async (f) => new File(['s'], f.name, {type: f.type}), idsOf: (a, b) => JSON.stringify([...a, ...b].map((y) => y.id ?? y.name)), QUOTE_EVENT: 'barkbot:quote', quoted: (x) => (x ? ['> ' + x] : []), dictated: (x) => [x], ...given});
  document.createElement = () => new Paragraph(); document.hasFocus = () => false; window.matchMedia = () => ({matches: false});
  const reads = [], real = globalThis.FileReader, element = globalThis.HTMLElement;
  globalThis.FileReader = class { readAsDataURL(f) { reads.push({name: f.name, ok: () => { this.result = `data:${f.type};base64,${f.name}`; this.onload(); }, no: () => { this.error = Error('gone'); this.onerror(); }}); } };
  t.after(() => { globalThis.FileReader = real; globalThis.HTMLElement = element; });
  const sent = [], left = [], held = [], editor = new Editor(), page = await p.mount('components/Composer.tsx');
  if (start?.draft) editor.innerText = start.draft;
  const props = {placeholder: '', historyKey: 'ada', start, beside, onBox: (b) => { outer = b ?? outer; }, onDraft: (d) => left.push(d), onHolds: (h) => held.push(h),
    onSend: (text, pictures, files, at) => { const m = {id: at.id, text, names: [...pictures, ...files].map((x) => x.name), pictures, files}; sent.push(m); return answer(m); }, ...more};
  const look = (x) => { v = page.draw(x); };
  const prompt = () => v.all.find((y) => y.props?.className === 'prompt').props;
  look(props); prompt().ref.current = editor;
  const me = {
    sent, left, held, editor, reads, soon: p.soon, asks: p.asks,
    look: () => look(),
    draw: async (x) => { for (let i = 0; i < 3; i++) { look(x); x = undefined; await p.soon(); } },
    input: (words, nativeEvent = {}) => { editor.innerText = words; prompt().onInput({currentTarget: editor, nativeEvent}); },
    type: async (words) => { me.input(words); await me.draw(); },
    drop: (f) => v.all.find((y) => y.props?.onDrop).props.onDrop({dataTransfer: {files: [f]}, preventDefault() {}}),
    /** Files are picked, and drawn as being read. */
    pick: async (...files) => { v.all.find((y) => y.props?.type === 'file').props.onChange({target: {files, value: ''}}); await p.soon(); await me.draw(); },
    /** The next file under way has been read (or not: `no`). The box is not drawn. */
    lands: async (how = 'ok') => { reads.shift()[how](); await p.soon(); },
    /** Picked, read and drawn. */
    has: async (...files) => { for (const f of files) { await me.pick(f); await me.lands(); await me.draw(); } },
    /** Pressed in the box as it was drawn last. */
    enter: async (more) => { let taken = false; prompt().onKeyDown({key: 'Enter', preventDefault() { taken = true; }, nativeEvent: {}, currentTarget: editor, ...more}); await p.soon(); return taken; },
    press: async () => { v.all.find((y) => y.props?.area === 'send').props.onClick(); await p.soon(); },
    again: (...x) => outer.put(...x), take: (id) => outer.take(id), part: (...x) => outer.part(...x), prompt,
    /** The microphone is pressed, and what it hears then. */
    voice: () => { globalThis.HTMLElement ??= Paragraph; document.createTextNode = () => ({data: '', get text() { return this.data; }}); let its; window.SpeechRecognition = class { constructor() { its = this; } start() {} stop() {} abort() {} }; v.all.find((y) => y.props?.area === 'mic').props.onClick(); me.hears = (x) => its.onresult({results: [[{transcript: x}]]}); me.fails = async (error) => { its.onerror({error}); its.onend(); await me.draw(); }; me.ends = async () => { its.onend(); await me.draw(); }; },
    /** The file at `i` is taken out; the last one taken out is put back. */
    out: async (i) => { const a = v.all.find((y) => y.type?.part === 'Attachments').props; a.onUndoable({file: a.files[i], at: i}); a.onRemoveFile(i); await me.draw(); },
    undo: async () => { v.all.find((y) => y.type === 'button' && y.props.children === 'Undo').props.onClick(); await me.draw(); },
    /** The bot is left with nothing drawn in between. */
    leave: async () => (await import('react')).reset(),
    /** A bot is opened on the same page: the box is a new one, and what the browser had kept is asked for (`looked`: and has come). */
    opens: async (more = {}) => { editor.innerText = more.start?.draft ?? ''; look({historyKey: 'ada', start: undefined, looked: false, disabled: false, ...more}); prompt().ref.current = editor; await me.draw(); },
    get names() { const a = v.all.find((y) => y.type?.part === 'Attachments')?.props; return a ? [...a.pictures, ...a.files].map((x) => x.name) : []; },
    get waits() { return v.all.find((y) => y.type?.part === 'Attachments')?.props; },
    /** How many the drop outline counts as in the message. */
    get counted() { return v.all.find((y) => y.type?.part === 'DropZone').props.held; },
    get line() { return v.all.find((y) => y.props?.role === 'alert')?.props.children ?? null; },
    get quiet() { const lines = v.all.filter((y) => y.props?.className === 'composer-quiet' && y.props.role === 'status'); assert.equal(lines.length, 1); return lines[0].props.children; },
    get mic() { return v.all.find((y) => y.props?.area === 'mic').props; },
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

const CHANGED = 'Your message changed, so it was not sent. Send it again.';
async function waiting(me, how = 'enter') {
  assert.ok(me.reads.length && me.waits.arriving.length, 'a file is still being read and shown');
  await me[how](); await me.draw();
  assert.deepEqual([me.busy, me.sent.length, me.quiet], [true, 0, null]);
}
for (const edit of ['see th', '']) test(`an edit to "${edit}" while Enter waits keeps the words and picture until Send`, async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.png', 'image/png')); await waiting(me);
  const {id} = me.waits.arriving[0];
  await me.type(edit);
  const during = [me.busy, me.quiet, me.waits.arriving[0].id];
  await me.lands(); await me.draw();
  me.is([], edit, ['a.png']); assert.deepEqual(during, [false, CHANGED, id]);
  assert.deepEqual([me.quiet, me.waits.pictures[0].id, me.held.at(-1).text], [CHANGED, id, edit]);
  await me.type('see the lake'); assert.equal(me.quiet, CHANGED);
  await me.press(); await me.draw(); me.is([['see the lake', ['a.png']]]); assert.equal(me.quiet, null);
});
const SENT = 'That message was already sent. What you added is still here.';
test('another tab takes just the shared words while Send waits: the picture stays alone for review', async (t) => {
  const me = await box(t, {start: {id: 'shared', draft: 'see this'}});
  await me.pick(file('a.png', 'image/png')); await waiting(me, 'press');
  took('shared'); assert.equal(me.take('shared'), true); await me.draw();
  assert.deepEqual([me.editor.innerText, me.busy, me.quiet], ['', false, SENT]);
  await me.lands(); await me.draw(); me.is([], '', ['a.png']); assert.equal(me.quiet, SENT);
  await me.leave(); assert.deepEqual([kept(me).draft, kept(me).pictures[0].name], [undefined, 'a.png']);
});
test('a stored row takes a file-only message while Enter waits: the next file stays unsent', async (t) => {
  const me = await box(t);
  await me.has(file('first.txt')); const {id} = me.held.at(-1);
  await me.pick(file('next.txt')); await waiting(me);
  assert.equal(me.take(id), true); took(id); await me.draw();
  const during = [me.busy, me.quiet, me.names, shows(me)];
  await me.lands(); await me.draw(); me.is([], '', ['next.txt']); assert.equal(me.quiet, SENT);
  assert.deepEqual(during, [false, SENT, [], ['next.txt']]);
});
test('another tab has only started sending and the last read just failed: neither delivery nor a file is promised', async (t) => {
  const me = await box(t, {start: {id: 'pending', draft: 'see this'}});
  await me.pick(file('lost.txt')); await waiting(me); await me.lands('no');
  assert.equal(me.take('pending'), true); await me.draw(); me.is([], '', [], 'lost.txt could not be read');
  assert.equal(me.quiet, 'Another tab started sending that message.');
  await me.type('next'); assert.equal(me.quiet, null);
});
test('a read lands after take and the box closes before the next drawing: only the new file is kept', async (t) => {
  const me = await box(t, {start: {id: 'shared', draft: 'see this'}});
  await me.pick(file('next.txt')); await waiting(me);
  assert.equal(me.take('shared'), true); await me.lands(); await me.leave();
  assert.deepEqual([kept(me).draft, kept(me).files[0].name, me.sent.length], [undefined, 'next.txt', 0]);
});
for (const when of ['before the press is drawn', 'just before the waiting effect']) test(`an edit and Undo ${when} do not give Enter back`, async (t) => {
  const edit = () => { me.input('see th'); me.input('see this', {inputType: 'historyUndo'}); };
  let atEffect = false;
  const me = await box(t, {onHolds: (h) => { if (atEffect && h.files.length) { atEffect = false; edit(); } }});
  await me.type('see this'); await me.pick(file('note.txt'));
  if (when.startsWith('before')) { await me.enter(); edit(); }
  else { await waiting(me); atEffect = true; }
  await me.lands(); await me.draw(); assert.equal(atEffect, false, 'the edit ran');
  me.is([], 'see this', ['note.txt']); assert.equal(me.quiet, CHANGED);
});
test('words changed in Prompt without an input event are checked at delivery too', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('note.txt')); await waiting(me);
  await me.lands(); me.editor.innerText = 'see th'; await me.draw();
  me.is([], 'see th', ['note.txt']); assert.equal(me.quiet, CHANGED);
  await me.leave(); assert.equal(kept(me).draft, 'see th');
});
test('a fresh Send before either read ends sends just the correction, with both files in pick order', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.pick(file('b.txt')); await waiting(me);
  me.input('see these'); await waiting(me, 'press');
  await next(me, 'b.txt'); assert.deepEqual([me.names, me.busy, me.sent.length], [['b.txt'], true, 0]);
  await me.lands(); await me.draw(); me.is([['see these', ['a.txt', 'b.txt']]]); assert.equal(me.quiet, null);
});
for (const how of ['quote', 'dictation', 'paste', 'IME', 'Shift+Enter', 'plain Enter with ⌘↵']) test(`${how} changes a message while it waits: only a new press can send it`, async (t) => {
  const cmd = how === 'plain Enter with ⌘↵', me = await box(t, {sendWithCmd: cmd});
  if (how === 'dictation') await LATER['dictated words'](me, 'see this');
  else await me.type('see this');
  assert.equal(me.editor.innerText, 'see this');
  await me.pick(file('note.txt')); await waiting(me, cmd ? 'press' : 'enter');
  if (how === 'quote') await LATER['a quote'](me);
  else if (how === 'dictation') me.hears('see that');
  else if (how === 'paste') {
    document.execCommand = (op, _, text) => { assert.equal(op, 'insertText'); me.editor.innerText += text; }; // no input event yet
    me.prompt().onPaste({clipboardData: {files: [], getData: () => ' too'}, preventDefault() {}, currentTarget: me.editor});
  } else if (how === 'IME') me.input('see this 文', {isComposing: true});
  else {
    assert.equal(await me.enter({shiftKey: !cmd}), false, 'the browser adds the break');
    me.input('see this\n', {inputType: 'insertLineBreak'});
  }
  const words = {quote: 'see this\n> said\n\n', dictation: 'see that', paste: 'see this too', IME: 'see this 文'}[how] ?? 'see this\n';
  assert.equal(me.editor.innerText, words);
  assert.equal(await me.enter({repeat: true, metaKey: cmd}), true, 'a held key cannot confirm');
  await me.draw(); assert.deepEqual([me.busy, me.quiet], [false, CHANGED]);
  await me.lands(); await me.draw(); me.is([], words, ['note.txt']);
  await me.enter({metaKey: cmd}); await me.draw(); me.is([[words.trim(), ['note.txt']]]); assert.equal(me.quiet, null);
});
test('an unchanged voice result and a disabled Enter are not edits', async (t) => {
  const me = await box(t);
  await LATER['dictated words'](me, 'see this'); await me.pick(file('a.txt')); await waiting(me);
  me.hears('see this'); await me.draw(OFF); await me.enter(); await me.draw(ON);
  assert.deepEqual([me.busy, me.quiet], [true, null]);
  await me.lands(); await me.draw(); me.is([['see this', ['a.txt']]]);
});
test('an edit keeps the refusal and the warning to look first, without asking to send beside it', async (t) => {
  const look = 'A later version of this was sent. Look in the conversation before sending it.';
  const me = await box(t, {sentToo: () => look, unkept: true});
  await me.type('see this'); await me.pick(file('a.txt')); await waiting(me);
  await me.type('see th'); await me.lands('no'); await me.draw();
  me.is([], 'see th', [], `a.txt could not be read. ${look} This browser can't keep what you write.`);
  assert.equal(me.quiet, 'Your message changed, so it was not sent.');
  await me.type(''); assert.equal(me.quiet, null);
});
test('the last arriving file taken out after erasing the words ends the notice', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await waiting(me);
  await me.type(''); assert.equal(me.quiet, CHANGED);
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([]); assert.equal(me.quiet, null);
  await me.lands(); await me.type('other words'); me.is([], 'other words'); assert.equal(me.quiet, null);
});
test('switching away and back keeps the edit and reads the file again without sending', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('note.txt')); await waiting(me);
  await me.type('see th'); await me.leave(); await me.lands();
  const start = kept(me); assert.equal(start.draft, 'see th');
  await me.opens({historyKey: 'bo', looked: true}); me.is([]); assert.equal(me.reads.length, 0);
  await me.leave(); await me.opens({start, looked: true}); assert.deepEqual(shows(me), ['note.txt']);
  await me.lands(); await me.draw(); me.is([], 'see th', ['note.txt']);
});

const four = () => ['1.txt', '2.txt', '3.txt', '4.txt'].map((n) => file(n));
test('a fifth picked while the fourth is read, and Enter: the four go, and the line says why it did not', async (t) => {
  const me = await box(t);
  await me.type('five'); await me.has(...four().slice(0, 3)); await me.pick(file('4.txt')); await me.pick(file('5.txt')); assert.deepEqual([me.line, me.reads.length], [FOUR, 1], 'at once');
  await me.lands(); await me.enter(); await me.draw();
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
const ANSWERING = 'Ada is still answering. Send this after.';
for (const [kind, [name, type]] of Object.entries(KINDS)) {
  async function duringRead(t, why = ANSWERING, words = '') {
    t.mock.timers.enable({apis: ['setInterval']});
    const me = await box(t, {stays: () => why});
    if (words) await me.type(words);
    await me.pick(file(name, type));
    assert.deepEqual([me.waits.arriving.map((x) => x.name), me.reads.map((x) => x.name)], [[name], [name]]);
    assert.deepEqual([me.quiet, me.sent.length], [null, 0]);
    assert.equal(await me.enter(), true); await me.draw();
    return {me, bot: (line) => { why = line; }, tick: async () => { t.mock.timers.tick(500); await me.draw(); }};
  }
  test(`Enter with only ${kind} being read while Ada answers explains why it stays and queues nothing`, async (t) => {
    const {me} = await duringRead(t);
    assert.deepEqual([me.quiet, me.busy], [ANSWERING, false]);
    assert.deepEqual([me.sent.length, me.waits.arriving[0].name], [0, name]);
  });
  test(`Ada finishes before ${kind} is read: only a new Enter sends it, once`, async (t) => {
    const {me, bot} = await duringRead(t);
    bot(null); await me.lands(); await me.draw(); me.is([], '', [name]);
    await me.enter(); await me.draw(); me.is([['', [name]]]);
  });
  test(`Ada finishes before ${kind} is read: the invitation to send stays as the read ends`, async (t) => {
    const {me, bot, tick} = await duringRead(t);
    bot(null); await tick(); assert.equal(me.quiet, 'You can send this now.');
    await me.lands(); await tick(); me.is([], '', [name]); assert.equal(me.quiet, 'You can send this now.');
  });
  test(`Ada is free throughout: Enter waits for ${kind} alone and sends it once`, async (t) => {
    const {me} = await duringRead(t, null);
    assert.deepEqual([me.busy, me.sent.length], [true, 0]);
    await me.lands(); await me.draw(); me.is([['', [name]]]);
  });
  test(`Ada starts answering after Enter but before ${kind} is read: it stays`, async (t) => {
    const {me, bot, tick} = await duringRead(t, null);
    assert.equal(me.busy, true);
    bot(ANSWERING); await me.lands(); await me.draw(); me.is([], '', [name]); assert.equal(me.quiet, ANSWERING);
    bot(null); await tick(); me.is([], '', [name]);
  });
  test(`Ada is still answering when ${kind} is read: it stays even after she finishes`, async (t) => {
    const {me, bot, tick} = await duringRead(t);
    await me.lands(); await me.draw(); me.is([], '', [name]); assert.equal(me.quiet, ANSWERING);
    bot(null); await tick(); me.is([], '', [name]);
  });
  test(`Enter while Ada answers keeps the words and ${kind} being read`, async (t) => {
    const {me, bot} = await duringRead(t, ANSWERING, 'see this');
    assert.deepEqual([me.quiet, me.busy], [ANSWERING, false]);
    bot(null); await me.lands(); await me.draw(); me.is([], 'see this', [name]);
  });
  test(`Enter while Ada answers and ${kind} cannot be read: only the refusal remains`, async (t) => {
    const {me, tick} = await duringRead(t);
    await me.lands('no'); await tick(); me.is([], '', [], `${name} could not be read`); assert.equal(me.quiet, null);
  });
  test(`Enter while Ada answers and ${kind} is taken out: the empty box has no reminder`, async (t) => {
    const {me, tick} = await duringRead(t);
    me.waits.onRemoveArriving(0); await me.soon(); await tick(); me.is([]); assert.equal(me.quiet, null);
    await me.lands(); await me.draw(); me.is([]); assert.equal(me.quiet, null);
  });
}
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
// What the line over the box says is of what is in the box, or of what just went without it: not of a file that did go, nor over new words.
test('refused, picked again while another is read, and Enter before that ends: both go, and no line says it could not be read', async (t) => {
  for (const [name, type] of Object.values(KINDS)) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file(name, type)); await me.pick(file('b.txt')); await me.lands('no'); await me.draw(); assert.equal(me.line, `${name} could not be read`);
    await me.pick(file(name, type)); await me.enter(); await me.draw(); await me.lands(); await me.draw(); await me.lands(); await me.draw();
    assert.deepEqual([...me.sent[0].names].sort(), [name, 'b.txt'].sort()); assert.equal(me.sent.length, 1); assert.deepEqual([me.line, me.busy], [null, false]); await me.leave();
  }
});
test('the same with no Enter: the line goes as the file lands, while the other is still read', async (t) => {
  const me = await box(t);
  await me.pick(file('a.txt')); await me.pick(file('b.txt')); await me.lands('no'); await me.draw();
  await me.pick(file('a.txt')); assert.equal(me.line, 'a.txt could not be read', 'not before it is here');
  await next(me, 'a.txt'); me.is([], '', ['a.txt']);
});
/** Of those being read, the one of this name is read (or not) now. */
const next = async (me, name, how) => { const i = me.reads.findIndex((r) => r.name === name); me.reads.unshift(...me.reads.splice(i, 1)); await me.lands(how); await me.draw(); };
const old = (name, at, words = name) => new File([words], name, {type: 'text/plain', lastModified: at});
test('empty, then saved and picked again; a fifth, picked again when there is room; an SVG that can be drawn the next time: no line of them is left', async (t) => {
  const a = await box(t);
  await a.pick(file('b.txt')); await a.pick(file('a.txt', 'text/plain', '')); await a.draw(); assert.equal(a.line, 'a.txt is empty');
  await a.pick(file('a.txt')); await next(a, 'a.txt'); a.is([], '', ['a.txt']); await a.leave();
  const b = await box(t);
  await b.has(...four().slice(0, 2)); await b.pick(file('slow.txt')); await b.pick(file('4.txt'), file('5.txt')); await next(b, '4.txt'); assert.equal(b.line, FOUR);
  await b.out(0); await b.out(0); await b.pick(file('5.txt')); await next(b, '5.txt'); assert.equal(b.line, null); assert.deepEqual(b.names, ['4.txt', '5.txt']); await b.leave();
  let can = false;
  const c = await box(t, {given: {svgPicture: async () => (can ? file('a.png', 'image/png') : null)}});
  await c.pick(file('b.txt')); await c.pick(file('a.svg', 'image/svg+xml')); await c.draw(); assert.match(c.line, /^a\.svg is a picture BarkBot cannot send/);
  can = true; await c.pick(file('a.svg', 'image/svg+xml')); await next(c, 'a.png'); c.is([], '', ['a.png']); await c.leave();
  const d = await box(t, {given: {svgPicture: async () => file('a.png', 'image/png')}});
  await d.pick(file('b.txt')); await d.pick(file('a.svg', 'image/svg+xml')); await next(d, 'a.png', 'no'); assert.equal(d.line, 'a.png could not be read');
  await d.pick(file('a.svg', 'image/svg+xml')); await next(d, 'a.png'); d.is([], '', ['a.png']);
});
test('two refused, one of them picked again: the line names the other, also after the send', async (t) => {
  const me = await box(t);
  await me.type('see'); await me.pick(file('a.txt'), file('c.txt')); await me.pick(file('b.txt')); await next(me, 'a.txt', 'no'); await next(me, 'c.txt', 'no'); assert.equal(me.line, 'a.txt and c.txt could not be read');
  await me.pick(file('a.txt')); await me.enter(); await next(me, 'a.txt'); assert.equal(me.line, 'c.txt could not be read');
  await next(me, 'b.txt'); me.is([['see', ['b.txt', 'a.txt']]], '', [], 'c.txt could not be read'); // b was added before a was picked again
});
test('another file of the same name, in the same pick or picked before the refusal: the line of the one that failed stays', async (t) => {
  for (const picks of [[[old('a.txt', 1), old('a.txt', 2)]], [[old('a.txt', 1)], [old('a.txt', 2)]]]) {
    const me = await box(t);
    await me.type('see'); for (const p of picks) await me.pick(...p);
    await me.lands('no'); await me.draw(); await me.enter(); await me.draw(); await me.lands(); await me.draw();
    me.is([['see', ['a.txt']]], '', [], 'a.txt could not be read'); await me.leave();
  }
});
test('two files of one name refused: named once, one picked again leaves the line, both take it away; which one can not be told: it stays', async (t) => {
  const me = await box(t), one = old('a.txt', 1), two = old('a.txt', 2);
  await me.pick(file('b.txt')); await me.pick(one, two); await next(me, 'a.txt', 'no'); await next(me, 'a.txt', 'no'); assert.equal(me.line, 'a.txt could not be read');
  await me.pick(old('a.txt', 3)); await next(me, 'a.txt'); assert.equal(me.line, 'a.txt could not be read');
  await me.pick(one); await next(me, 'a.txt'); assert.equal(me.line, 'a.txt could not be read');
  await me.pick(two); await next(me, 'a.txt'); assert.equal(me.line, null);
});
test('the very same file refused twice, and picked again, as it was or changed since: no line is left', async (t) => {
  for (const again of [1, 9]) {
    const me = await box(t), one = old('a.txt', 1);
    await me.pick(file('b.txt')); await me.pick(one); await me.pick(one); await next(me, 'a.txt', 'no'); await next(me, 'a.txt', 'no');
    await me.pick(old('a.txt', again)); await next(me, 'a.txt'); me.is([], '', ['a.txt']); await me.leave();
  }
});
test('picked again with another of its name, and refused once more: that one is here, and the line stays', async (t) => {
  const me = await box(t), one = old('a.txt', 1);
  await me.pick(file('b.txt')); await me.pick(one); await next(me, 'a.txt', 'no');
  await me.pick(one, old('a.txt', 2)); await next(me, 'a.txt', 'no'); await next(me, 'a.txt'); me.is([], '', ['a.txt'], 'a.txt could not be read');
});
test('a picture made smaller, and a small one of the same name added: what is said of the first stays', async (t) => {
  const me = await box(t);
  await me.pick(file('b.txt')); await me.pick(file('a.png', 'image/png', 'x'.repeat(3_000_001))); await next(me, 'a.png'); assert.match(me.line, /^a\.png was over 3 MB/);
  await me.pick(file('a.png', 'image/png')); await next(me, 'a.png'); me.is([], '', ['a.png', 'a.png'], /^a\.png was over 3 MB/);
});
const WAITS = 'Wait a little';
test('refused, picked again, and it can not send just now: the line that says why stays as the file lands', async (t) => {
  const me = await box(t);
  await me.type('see'); await me.pick(file('a.txt')); await me.pick(file('b.txt')); await me.lands('no'); await me.draw(); await me.pick(file('a.txt'));
  await me.draw({disabled: true, waits: WAITS}); await me.enter(); await me.draw(); assert.equal(me.line, `a.txt could not be read. ${WAITS}`);
  await next(me, 'a.txt'); assert.equal(me.line, WAITS); assert.equal(me.sent.length, 0);
});
/** Sent as a file that can't be read was still under way: its line stands over the empty box. */
const without = async (t, more) => { const me = await box(t, more); await me.type('see this'); await me.pick(file('a.txt')); await me.enter(); await me.lands('no'); await me.draw(); return me; };
const HISTORY = {given: {sentList: () => ['earlier']}};
const LATER = {
  'a quote': async (me, words = 'said') => { window.dispatchEvent(new CustomEvent('barkbot:quote', {detail: words})); await me.draw(); },
  'dictated words': async (me, words = 'said') => { me.voice(); await me.draw(); me.hears(words); await me.draw(); },
  'Arrow Up': async (me) => { me.prompt().onKeyDown({key: 'ArrowUp', preventDefault() {}, nativeEvent: {}, currentTarget: me.editor}); await me.draw(); },
};
for (const [what, does] of Object.entries(LATER)) test(`the line of a file that did not go is gone with ${what}, as with a letter`, async (t) => {
  const me = await without(t, HISTORY); me.is([['see this', []]], '', [], 'a.txt could not be read');
  await does(me); assert.notEqual(me.editor.innerText.trim(), ''); assert.equal(me.line, null);
});
/** Why the microphone could not listen is said over the box, with `there` in it. */
const deaf = async (t, there = async () => {}) => { const me = await box(t); await there(me); me.voice(); await me.draw(); await me.fails('network'); assert.equal(me.line, OFFLINE, 'control: it is said'); return me; };
const OFFLINE = 'Voice input could not reach the speech service';
const listens = (me) => !!me.mic.pressed;
test('voice input that ends says why, and says it was refused only when it was', async (t) => {
  const why = {
    'not-allowed': /needs the microphone, and it was refused$/,
    'audio-capture': /^Voice input could not open a microphone: connect one/,
    'service-not-allowed': /^Voice input is not allowed by this browser/,
    'no-speech': /^Voice input heard nothing$/,
    'some-new-reason': /^Voice input stopped listening/,
  };
  for (const [error, line] of Object.entries(why)) {
    const me = await box(t); me.voice(); await me.draw(); assert.ok(listens(me), 'control: it listens');
    await me.fails(error);
    assert.match(me.line ?? '', line, error); assert.equal(listens(me), false);
    assert.equal(/refused/.test(me.line), error === 'not-allowed', error);
  }
  const me = await box(t); me.voice(); await me.draw(); await me.fails('aborted'); assert.equal(me.line, null, 'a stop we asked for');
});
test('voice input the browser ends by itself says so and keeps the words; one its person ends says nothing', async (t) => {
  for (const by of ['the browser', 'no-speech', 'its person']) {
    const me = await box(t); me.voice(); await me.draw(); me.hears('some words'); await me.draw();
    const {ends, fails} = me, words = me.editor.innerText;
    assert.match(words, /some words/, 'control: they were heard'); assert.equal(me.line, null, 'nothing is said while it listens');
    if (by === 'its person') { me.mic.onClick(); await me.draw(); assert.equal(listens(me), false, 'control: it was stopped'); }
    await (by === 'no-speech' ? fails(by) : ends());
    assert.equal(me.line, by === 'its person' ? null : 'Voice input stopped listening: press it again to go on', by);
    assert.equal(listens(me), false); assert.equal(me.editor.innerText, words, 'no word is lost');
  }
});
for (const [what, does] of Object.entries({'a letter': (me) => me.type('n'), 'a quote': LATER['a quote'], 'a file added': (me) => me.pick(file('a.txt'))})) test(`why voice input could not listen is gone with ${what}, and not before`, async (t) => {
  const me = await deaf(t);
  await me.enter(); await me.draw(); assert.equal(me.line, OFFLINE, 'Enter in an empty box does nothing, and it stays'); assert.equal(me.sent.length, 0);
  await does(me); assert.equal(me.line, null);
});
test('why voice input could not listen is gone as the message is sent, also one that waits for its file', async (t) => {
  for (const waits of [false, true]) {
    const me = await deaf(t, async (me) => { await me.type('see this'); if (waits) await me.pick(file('a.txt')); });
    await me.enter(); await me.draw();
    if (waits) { assert.deepEqual([me.line, me.sent.length], [OFFLINE, 0], 'nothing has gone yet'); await me.lands(); await me.draw(); }
    me.is([['see this', waits ? ['a.txt'] : []]]); await me.leave();
  }
});
test('a line that has gone is not back with the next send, also not with one that waits', async (t) => {
  const me = await without(t);
  await me.type('n'); assert.equal(me.line, null); me.again({id: 'old', text: 'earlier', pictures: [], files: [{id: 'f', name: 'old.txt', size: '1B', data: 'x'}]}, '', 1); await me.enter(); await me.draw();
  me.is([['see this', []], ['earlier\nn', ['old.txt']]]);
});
test('an empty quote, a microphone that hears nothing and Arrow Up with nothing sent before put no words in the box: the line stays', async (t) => {
  const me = await without(t);
  for (const does of Object.values(LATER)) { await does(me, ''); assert.equal(me.line, 'a.txt could not be read'); }
  assert.equal(me.editor.innerText.trim(), '');
});
test('a line of the message being written is not gone with a quote or dictated words, as not with a letter', async (t) => {
  for (const what of ['a quote', 'dictated words']) {
    const me = await box(t);
    await me.pick(file('a.txt')); await me.lands('no'); await me.draw(); await LATER[what](me); assert.equal(me.line, 'a.txt could not be read', what); await me.type('more'); assert.equal(me.line, 'a.txt could not be read'); await me.leave();
  }
});
test('that message comes back unsent: both lines are there, for it is still without its file', async (t) => {
  const me = await without(t, {answer: async () => 'It was not sent.'});
  me.is([['see this', []]], 'see this', [], 'a.txt could not be read. It was not sent.');
});
test('after a send that waited, a letter does not take away why it can not send now', async (t) => {
  for (const how of ['ok', 'no']) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file('a.txt')); await me.enter(); await me.lands(how); await me.draw(); assert.equal(me.sent.length, 1);
    me.again({id: 'old', text: 'earlier', pictures: [], files: []}, 'It was not sent.', 1); await me.draw({disabled: true, waits: WAITS}); await me.enter(); await me.draw();
    assert.equal(me.line, `${WAITS}. It was not sent.`); await me.type('earlier n'); assert.ok(me.line.startsWith(WAITS), how);
    await me.draw({disabled: false, waits: undefined}); assert.equal(me.line, BESIDE + 'It was not sent.', 'and it goes when that is over, with nothing older behind it'); await me.leave();
  }
});
test('after a send that waited, a letter does not take away that there was no room for the file put back', async (t) => {
  const held = (...names) => ({id: names.join(), text: '', pictures: [], files: names.map((n) => ({id: n, name: n, size: '1B', data: 'x'}))});
  for (const fifth of [false, true]) {
    const me = await box(t);
    await me.type('go'); if (fifth) await me.has(...four().slice(0, 3)); await me.pick(...(fifth ? [file('4.txt'), file('5.txt')] : [file('a.txt')])); await me.enter(); await me.lands(); await me.draw();
    if (me.reads.length) { await me.lands(); await me.draw(); }
    assert.equal(me.sent.length, 1); assert.equal(me.line, fifth ? FOUR : null);
    me.again(held('1', '2', '3', '4'), '', 1); await me.draw(); await me.out(0); me.again(held('5'), '', 2); await me.draw(); await me.undo();
    assert.equal(me.line, FOUR); await me.type('n'); assert.equal(me.line, FOUR, String(fifth)); assert.equal(me.names.length, 4); await me.leave();
  }
});
// The line says only what is true at that moment: no reason that has passed, and none written over by one that matters less.
const LINE = (name, why) => `${name} ${why}`, UNREAD = 'could not be read', LARGE = 3_000_001;
const held = (...names) => ({id: names.join(), text: '', pictures: [], files: names.map((n) => ({id: n, name: n, size: '1B', data: 'x'}))});
/** A message comes back, also where there is no room for it beside what is being read. */
const comes = async (me, ...names) => { me.again(held(...names), '', 1); await me.draw(); };
/** Two wait and b.txt is being read; a.txt could not be read, is picked again, and a third comes back. */
const again = async (t) => { const me = await box(t), a = old('a.txt', 1); await me.has(...four().slice(0, 2)); await me.pick(file('b.txt')); await me.pick(a); await next(me, 'a.txt', 'no'); assert.equal(me.line, LINE('a.txt', UNREAD)); await me.pick(a); await comes(me, '3.txt'); return me; };
test('could not be read, picked again and read this time, and a message that came back makes it the fifth: it stands, and the line says four at most, and no more that it could not be read', async (t) => {
  const me = await again(t);
  await next(me, 'b.txt'); await next(me, 'a.txt'); me.is([], '', ['3.txt', '1.txt', '2.txt', 'b.txt', 'a.txt'], FOUR);
});
test('the same, with another that could not be read: that one is named still', async (t) => {
  const me = await box(t), a = old('a.txt', 1);
  await me.has(file('1.txt')); await me.pick(file('b.txt')); await me.pick(a, old('c.txt', 1)); await next(me, 'a.txt', 'no'); await next(me, 'c.txt', 'no'); assert.equal(me.line, 'a.txt and c.txt could not be read');
  await me.pick(a); await comes(me, '3.txt', '4.txt'); await next(me, 'b.txt'); await next(me, 'a.txt'); assert.equal(me.line, `${FOUR}. c.txt could not be read`);
});
test('could not be read, and picked again when the box is full: it is not read then, so both are said', async (t) => {
  const me = await box(t), a = old('a.txt', 1);
  await me.has(file('1.txt')); await me.pick(file('b.txt')); await me.pick(file('c.txt')); await me.pick(a); await next(me, 'a.txt', 'no'); await next(me, 'b.txt');
  me.again(held('5'), '', 1); await me.draw(); await me.pick(a); assert.equal(me.line, `a.txt could not be read. ${FOUR}`); await next(me, 'c.txt'); assert.equal(me.line, `a.txt could not be read. ${FOUR}`);
});
test('a name that can not be sent, and picked again when the box is full: the name can not be sent still', async (t) => {
  const me = await box(t), a = old('a\\b.txt', 1);
  await me.has(...four().slice(0, 3)); await me.pick(file('b.txt')); await me.pick(a); await me.draw(); assert.match(me.line, /^a\\b\.txt has a name/);
  me.again(held('5'), '', 1); await me.draw(); await me.pick(a); await me.draw(); assert.match(me.line, new RegExp(`^a\\\\b\\.txt has a name.*\\. ${FOUR}$`));
});
test('the fifth, picked again when there is room, and it can not be read: only that; and both if the box is full again', async (t) => {
  for (const full of [false, true]) {
    const me = await box(t), a = old('a.txt', 1);
    await me.has(...four().slice(0, 2)); await me.pick(file('b.txt')); await me.pick(file('c.txt')); await next(me, 'b.txt'); await me.pick(a); await me.draw(); assert.equal(me.line, FOUR);
    await me.out(0); await me.pick(a); if (full) { await next(me, 'c.txt'); await comes(me, '5'); }
    await next(me, 'a.txt', 'no'); assert.equal(me.line, full ? `${FOUR}. a.txt could not be read` : 'a.txt could not be read'); await me.leave();
  }
});
test('another file of the same name is the fifth: the one that could not be read is named still', async (t) => {
  const me = await box(t);
  await me.has(...four().slice(0, 2)); await me.pick(file('b.txt')); await me.pick(old('a.txt', 1)); await next(me, 'a.txt', 'no');
  await comes(me, '3.txt'); await me.pick(old('a.txt', 2)); await next(me, 'b.txt'); assert.equal(me.line, `a.txt could not be read. ${FOUR}`);
});
test('another file of the same name, refused for another reason: the one that could not be read is named still', async (t) => {
  const me = await box(t);
  await me.pick(file('b.txt')); await me.pick(old('a.txt', 1)); await next(me, 'a.txt', 'no');
  await me.pick(new File(['x'.repeat(LARGE)], 'a.txt', {type: 'text/plain', lastModified: 2})); assert.equal(me.line, 'a.txt could not be read. a.txt is over 3 MB');
});
test('a picture made smaller, and the same one again as the fifth: what is said of the first stays', async (t) => {
  const me = await box(t), a = new File(['x'.repeat(LARGE)], 'a.png', {type: 'image/png', lastModified: 1});
  await me.has(...four().slice(0, 2)); await me.pick(file('b.txt')); await me.pick(a); await next(me, 'a.png'); await me.pick(a); await next(me, 'b.txt');
  assert.equal(me.line, `a.png was over 3 MB and was made smaller to fit. ${FOUR}`);
});
test('refused twice for the same reason: named once, and in the place it had', async (t) => {
  const me = await box(t), a = old('a.txt', 1);
  await me.pick(file('b.txt')); await me.pick(a, old('c.txt', 1)); await next(me, 'a.txt', 'no'); await next(me, 'c.txt', 'no'); await me.pick(a); await next(me, 'a.txt', 'no'); assert.equal(me.line, 'a.txt and c.txt could not be read');
});
const OFF = {disabled: true, waits: WAITS}, ON = {disabled: false, waits: undefined};
async function blockedEnter(me, words = '', names = []) {
  await me.draw(OFF); me.is([], words, names);
  assert.equal(await me.enter(), true); await me.draw();
  me.is([], words, names, WAITS);
}
for (const words of ['next', '']) test(`Enter while the last message waits with ${words ? 'words' : 'a finished file'} alone`, async (t) => {
  const me = await box(t), names = words ? [] : ['a.txt'];
  try {
    if (words) await me.type(words); else await me.has(file('a.txt'));
    await blockedEnter(me, words, names);
    await me.draw(ON); me.is([], words, names);
    await me.enter(); await me.draw(); me.is([[words, names]]);
  } finally { await me.leave(); }
});
function waitingFile(end, after) {
  test(`Enter while the last message waits with only a file being read, then ${end}`, async (t) => {
    const me = await box(t);
    try {
      await me.pick(file('a.txt'));
      assert.deepEqual([shows(me), me.reads.map((r) => r.name)], [['a.txt'], ['a.txt']]);
      await blockedEnter(me);
      assert.deepEqual(shows(me), ['a.txt']);
      await after(me);
    } finally {
      await me.leave();
      while (me.reads.length) await me.lands('no');
    }
  });
}
for (const first of ['file', 'message']) waitingFile(`the ${first} finishes first`, async (me) => {
  if (first === 'file') {
    await me.lands(); await me.draw(); me.is([], '', ['a.txt'], WAITS);
    await me.draw(ON);
  } else {
    await me.draw(ON); me.is([]); assert.deepEqual(shows(me), ['a.txt']);
    await me.lands(); await me.draw();
  }
  me.is([], '', ['a.txt']);
  await me.enter(); await me.draw(); me.is([['', ['a.txt']]]);
});
waitingFile('the read fails', async (me) => {
  await me.lands('no'); await me.draw(); me.is([], '', [], 'a.txt could not be read');
  await me.draw(ON); me.is([], '', [], 'a.txt could not be read');
});
waitingFile('the file is removed', async (me) => {
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([]); assert.equal(me.waits, undefined);
  await me.type('next'); me.is([], 'next');
  await me.lands(); await me.draw(ON); me.is([], 'next');
});
waitingFile('the bot changes', async (me) => {
  await me.leave(); await me.opens({historyKey: 'bo', looked: true, ...ON});
  await me.lands(); await me.draw(); me.is([]); assert.equal(me.waits, undefined);
  await me.leave(); await me.opens({looked: true}); assert.deepEqual(shows(me), ['a.txt']);
  await me.lands(); await me.draw(); me.is([], '', ['a.txt']);
});
waitingFile('the last message comes back with four files', async (me) => {
  const names = four().map((f) => f.name);
  assert.equal(me.again(held(...names), 'It was not sent.', 1), true);
  await me.draw(ON); me.is([], '', names, `${FOUR}. It was not sent.`);
  await me.lands(); await me.draw();
  const all = [...names, 'a.txt'], line = `${FOUR}. ${BESIDE}It was not sent.`;
  me.is([], '', all, line);
  assert.equal(await me.enter(), true); await me.draw(); me.is([], '', all, line);
});
for (const how of ['paste', 'drop']) test(`a ${how} while the first send waits explains the refusal beside the draft warning`, async (t) => {
  let release;
  const me = await box(t, {answer: () => new Promise((ok) => { release = ok; })});
  await me.type('first'); await me.has(file('first.txt')); await me.enter(); await me.draw(OFF);
  me.again({id: 'old', text: 'later', pictures: [], files: []}, MAY, 1); await me.draw();
  if (how === 'paste') me.prompt().onPaste({clipboardData: {files: [file('screen.png', 'image/png')], getData: () => ''}, preventDefault() {}});
  else me.drop(file('later.txt'));
  await me.draw();
  assert.match(me.line, /file was not added.*Try again/);
  assert.ok(me.line.includes(MAY));
  assert.equal(me.reads.length, 0);
  release(null); await me.soon(); await me.draw(ON);
  me.is([['first', ['first.txt']]], 'later', [], /may have been sent/);
});
function offerCopy(botId) {
  const copy = new CustomEvent('barkbot:attach-files', {cancelable: true, detail: [file('marked.png', 'image/png')]});
  if (botId) copy.botId = botId;
  window.dispatchEvent(copy);
  return copy.taken ? 'taken' : copy.defaultPrevented ? 'full' : 'unanswered';
}
for (const draft of ['', 'for Bo']) test(`a late copy for Ada leaves Bo's ${draft ? 'draft and file' : 'empty box'} alone`, async (t) => {
  const me = await box(t);
  await me.leave(); await me.opens({historyKey: 'bo', looked: true});
  if (draft) { await me.type(draft); await me.has(file('bo.txt')); }
  assert.equal(offerCopy('ada'), 'unanswered');
  await me.draw();
  assert.deepEqual([me.reads.length, me.waits?.arriving ?? []], [0, []]);
  me.is([], draft, draft ? ['bo.txt'] : []);
});
for (const [historyKey, named] of [['ada', 'ada'], ['ada', undefined], ['', 'ada']]) test(`the copy for ${named ?? 'any bot'} goes once to ${historyKey || 'a scene'}`, async (t) => {
  const me = await box(t, {historyKey, looked: true});
  assert.equal(offerCopy(named), 'taken');
  assert.equal(me.reads.length, 1);
  await me.lands(); await me.draw(); me.is([], '', ['marked.png']);
});
test('only the right bot can say its box is full', async (t) => {
  const me = await box(t);
  await me.has(...four());
  assert.equal(offerCopy('bo'), 'unanswered');
  assert.equal(offerCopy('ada'), 'full');
  assert.equal(me.reads.length, 0);
  me.is([], '', ['1.txt', '2.txt', '3.txt', '4.txt']);
});
test('Done checks at delivery and only the box that queued the picture answers', async (t) => {
  const me = await box(t);
  await me.has(...four().slice(0, 3)); await me.draw(OFF);
  assert.equal(offerCopy(), 'unanswered'); assert.equal(me.reads.length, 0);
  await me.draw(ON);
  assert.equal(offerCopy(), 'taken');
  assert.equal(offerCopy(), 'full', 'the fourth is still being read');
  assert.deepEqual(me.reads.map((r) => r.name), ['marked.png']);
  await me.lands(); await me.draw();
  me.is([], '', ['marked.png', '1.txt', '2.txt', '3.txt']);
  await me.leave(); assert.equal(offerCopy(), 'unanswered');
  await me.opens({wordsOnly: true}); assert.equal(offerCopy(), 'unanswered');
  assert.equal(me.reads.length, 0);
});
test('Enter says why it can not send now, and a file still being read is refused then: both are said; that is over, and the file is named still', async (t) => {
  const me = await box(t);
  await me.type('see'); await me.pick(file('a.txt')); await me.draw(OFF); await me.enter(); await me.draw(); assert.equal(me.line, WAITS);
  await me.lands('no'); await me.draw(); me.is([], 'see', [], `a.txt could not be read. ${WAITS}`);
  await me.type('see it'); assert.equal(me.line, `a.txt could not be read. ${WAITS}`); await me.enter(); await me.draw(); assert.equal(me.line, `a.txt could not be read. ${WAITS}`, 'and once');
  await me.draw(ON); me.is([], 'see it', [], 'a.txt could not be read');
  await me.enter(); await me.draw(); me.is([['see it', []]]);
});
test('a file was refused, and then Enter says why it can not send now: both are said, and the file is named still when that is over', async (t) => {
  const me = await box(t);
  await me.type('see'); await me.pick(file('a.txt')); await me.lands('no'); await me.draw(OFF); await me.enter(); await me.draw(); assert.equal(me.line, `a.txt could not be read. ${WAITS}`);
  await me.draw(ON); assert.equal(me.line, 'a.txt could not be read'); await me.draw(OFF); assert.equal(me.line, 'a.txt could not be read', 'not before Enter is pressed again');
});
test('why it can not send now, and an Undo there is no room for: both are said', async (t) => {
  const me = await box(t);
  await me.type('see'); await me.has(...four()); await me.out(0); me.again(held('5'), '', 1); await me.draw(OFF); await me.enter(); await me.draw(); assert.equal(me.line, WAITS);
  await me.undo(); assert.equal(me.line, `${FOUR}. ${WAITS}`); assert.equal(me.names.length, 4);
});
test('refused as one is picked again, and an Undo there was no room for since: that line stays as the file lands', async (t) => {
  const me = await box(t), a = old('a.txt', 1);
  await me.has(...four().slice(0, 2)); await me.pick(file('b.txt')); await me.pick(a); await next(me, 'a.txt', 'no'); await me.pick(a);
  await me.out(0); me.again(held('5', '6', '7'), '', 1); await me.draw(); await me.undo(); assert.equal(me.line, FOUR); await me.out(0); await next(me, 'a.txt'); assert.equal(me.line, FOUR); assert.ok(me.names.includes('a.txt'));
});
const EARLIER = {id: 'old', text: 'earlier', pictures: [], files: [{id: 'f', name: 'old.txt', size: '1B', data: 'x'}]};
test('a file did not go with a message, and its line was there to be read: Enter on one that came back that moment sends it, and the line is gone', async (t) => {
  const me = await without(t);
  assert.equal(me.line, 'a.txt could not be read'); me.again(EARLIER, '', 1); await me.enter(); await me.draw();
  me.is([['see this', []], ['earlier', ['old.txt']]]);
});
test('the same, and one more comes back as it is about to go, so that it waits once more: the line is gone all the same', async (t) => {
  let me, more = false;
  me = await without(t, {onHolds: () => { if (!more) return; more = false; me.again(held('5'), '', 2); }});
  me.again(EARLIER, '', 1); await me.enter(); more = true; await me.draw(); assert.equal(more, false);
  me.is([['see this', []], ['earlier', ['old.txt', '5']]]);
});
test('the same, but Enter sends nothing (five wait): the line stays', async (t) => {
  const me = await without(t);
  me.again(held('1', '2', '3', '4', '5'), '', 1); await me.enter(); await me.draw(); assert.equal(me.sent.length, 1); assert.equal(me.line, `${FOUR}. a.txt could not be read`);
});
test('Enter twice in a hurry, the second over the emptied box: the line stays', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.enter(); await me.lands('no'); me.look(); await me.enter(); await me.draw(); me.is([['see this', []]], '', [], 'a.txt could not be read');
});
test('a new pick after such a line, refused while Enter waits: that line is new, and stays', async (t) => {
  const me = await without(t);
  me.again(EARLIER, '', 1); await me.enter(); await me.pick(file('a.txt')); assert.equal(me.sent.length, 1, 'it waits for that one'); await me.lands('no'); await me.draw();
  me.is([['see this', []], ['earlier', ['old.txt']]], '', [], 'a.txt could not be read');
});
// The mixes: how it was refused, in one pick or two, when Enter was told to wait, and what was done to the words since.
const WHY = {
  reading: {there: [file('1.txt')], pick: (n) => old(n, 1), no: true, line: (n) => (n.length > 1 ? 'a.txt and c.txt could not be read' : 'a.txt could not be read')},
  size: {there: [file('1.txt')], pick: (n) => new File(['x'.repeat(LARGE)], n, {type: 'text/plain'}), line: (n) => (n.length > 1 ? 'a.txt and c.txt are over 3 MB' : 'a.txt is over 3 MB')},
  'the fifth': {there: four().slice(0, 3), pick: (n) => old(n, 1), line: () => FOUR}, // slow.txt is the fourth
};
const SINCE = {typed: (me) => me.type('more'), quoted: (me) => LATER['a quote'](me), dictated: (me) => LATER['dictated words'](me), undone: async (me) => { await me.out(0); await me.undo(); }};
for (const [why, w] of Object.entries(WHY)) for (const [what, does] of Object.entries(SINCE)) test(`refused for ${why}, ${what} since, and Enter that can not send: each is said once, and nothing is lost or sent`, async (t) => {
  for (const names of [['a.txt'], ['a.txt', 'c.txt']]) for (const picks of names.length > 1 ? [1, 2] : [1]) for (const late of w.no ? [false, true] : [false]) {
    const me = await box(t, {start: {draft: 'see'}}), both = w.line(names), one = [names, picks, late].join(' ');
    const refused = async () => { if (w.no) for (const n of names) await next(me, n, 'no'); assert.ok(me.line.startsWith(both), one); };
    await me.has(...w.there); await me.pick(file('slow.txt')); // has a place, and is read all the while, so what two picks refused is said together
    if (picks > 1) for (const n of names) await me.pick(w.pick(n)); else await me.pick(...names.map(w.pick));
    if (!late) await refused();
    await does(me); const words = me.editor.innerText, there = me.names;
    if (!late) assert.equal(me.line, both, one);
    await me.draw(OFF); await me.enter(); await me.draw(); if (late) await refused();
    assert.equal(me.line, `${both}. ${WAITS}`, one);
    await me.draw(ON); assert.equal(me.line, both, one); assert.deepEqual([me.editor.innerText, me.names, me.sent.length], [words, there, 0], one);
    assert.deepEqual(me.reads.map((r) => r.name), ['slow.txt'], `${one}: it is being read still`); await me.leave();
  }
});

// A picture stands in the box from the moment it is picked (Attachments.tsx: it shimmers till it is read), and is in the message when it is read.
const shows = (me) => me.waits.arriving.map((x) => x.name);
test('a picture is shown while it is read: the box can be written in, and the picture is then the same one', async (t) => {
  const me = await box(t);
  await me.pick(file('a.png', 'image/png'), file('b.txt'));
  assert.deepEqual([shows(me), me.names], [['a.png', 'b.txt'], []]);
  const {id} = me.waits.arriving[0];
  await me.type('see this'); assert.deepEqual(shows(me), ['a.png', 'b.txt']);
  await me.lands(); await me.draw();
  assert.deepEqual([shows(me), me.waits.pictures.map((x) => x.id)], [['b.txt'], [id]]);
  await me.lands(); await me.draw(); await me.enter(); await me.draw();
  me.is([['see this', ['a.png', 'b.txt']]]);
});
test('a picture taken out while it is read is gone: nothing is said of it, and the words go without it', async (t) => {
  for (const how of ['ok', 'no']) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file('a.png', 'image/png'), file('b.png', 'image/png'));
    assert.deepEqual(shows(me), ['a.png', 'b.png']);
    me.waits.onRemoveArriving(0); await me.draw(); assert.deepEqual(shows(me), ['b.png']);
    await me.lands(how); await me.draw(); assert.deepEqual([shows(me), me.names, me.line], [['b.png'], [], null]);
    await me.lands(); await me.enter(); await me.draw();
    me.is([['see this', ['b.png']]]);
    await me.leave();
  }
});
test('a picture that can not be read, or not be drawn, is named and leaves no place that shimmers', async (t) => {
  const real = globalThis.Image; let fails = false;
  globalThis.Image = class { set src(_) { queueMicrotask(() => (fails ? this.onerror() : this.onload())); } };
  t.after(() => { globalThis.Image = real; });
  for (const how of ['no', 'ok']) {
    const me = await box(t);
    fails = how === 'ok';
    await me.type('see'); await me.pick(file('a.png', 'image/png')); await me.lands(how); await me.draw();
    me.is([], 'see', [], 'a.png could not be read'); assert.equal(me.waits, undefined);
    fails = false; await me.has(file('c.png', 'image/png')); assert.deepEqual(me.names, ['c.png'], 'control');
    await me.leave();
  }
});
test('Enter while the only thing in the box is a picture being read: it goes when it is read', async (t) => {
  const me = await box(t);
  await me.pick(file('a.png', 'image/png')); await me.press(); await me.draw(); assert.deepEqual([me.busy, me.sent.length], [true, 0]);
  await me.lands(); await me.draw(); me.is([['', ['a.png']]]);
});
test('no place is shown for what is refused before it is read, nor for a fifth', async (t) => {
  const me = await box(t);
  await me.has(file('1.txt'), file('2.txt'), file('3.txt'));
  await me.pick(file('no.heic', 'image/heic'), new File([], 'empty.png', {type: 'image/png'}), file('4.png', 'image/png'), file('5.png', 'image/png'));
  assert.deepEqual(shows(me), ['4.png']);
  await me.lands(); await me.draw(); assert.deepEqual([shows(me), me.names], [[], ['4.png', '1.txt', '2.txt', '3.txt']]);
});
// Taken out while it is read, a picture is waited for no more: neither by an Enter already pressed nor by the next one.
test('Enter on a lone picture being read, it is taken out, and new words begun: they are not sent as the read ends, but by the next Enter', async (t) => {
  for (const how of ['ok', 'no', null]) { // null: the read never ends
    const me = await box(t);
    await me.pick(file('a.png', 'image/png')); await me.enter(); await me.draw(); assert.equal(me.busy, true);
    me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([]);
    await me.type('half a sen'); if (how) await me.lands(how); await me.draw(); me.is([], 'half a sen');
    await me.type('half a sentence, whole'); await me.enter(); await me.draw(); me.is([['half a sentence, whole', []]]);
    await me.leave();
  }
});
test('Enter with words and a picture being read, and it is taken out: the words stay till the next Enter, which sends them at once', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.png', 'image/png')); await me.enter(); await me.draw();
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([], 'see this');
  await me.enter(); await me.draw(); me.is([['see this', []]]);
});
test('one of two is taken out after Enter: the other goes with its message, whichever it was, in one pick or two', async (t) => {
  for (const at of [0, 1]) for (const picks of [1, 2]) {
    const me = await box(t), two = [file('a.png', 'image/png'), file('b.png', 'image/png')], left = ['b.png', 'a.png'][at];
    await me.type('see this');
    if (picks === 1) await me.pick(...two); else for (const f of two) await me.pick(f);
    await me.enter(); await me.draw();
    me.waits.onRemoveArriving(at); await me.soon(); await me.draw();
    assert.deepEqual([shows(me), me.busy, me.sent.length], [[left], true, 0], `${left} is waited for`);
    const read = me.reads.findIndex((r) => r.name === left); me.reads.splice(0, read); await me.lands(); await me.draw();
    me.is([['see this', [left]]]);
    await me.leave();
  }
});
test('a file still being read holds the message as before, though the picture picked with it is taken out', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.png', 'image/png'), file('b.txt')); await me.enter(); await me.draw();
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); assert.deepEqual([me.busy, me.sent.length], [true, 0]);
  me.reads.shift(); await me.lands(); await me.draw(); me.is([['see this', ['b.txt']]]);
});
test('one was read, and the last one waited for is taken out: all that is there stays till the next Enter', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.png', 'image/png'), file('b.png', 'image/png')); await me.enter(); await me.draw();
  await me.lands(); await me.draw(); assert.equal(me.sent.length, 0);
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([], 'see this', ['a.png']);
  await me.enter(); await me.draw(); me.is([['see this', ['a.png']]]);
});
test('a drawing or a large picture that is never done holds nothing either, once it is taken out', async (t) => {
  const never = () => new Promise(() => {});
  for (const [given, f] of [[{svgPicture: never}, file('a.svg', 'image/svg+xml')], [{shrink: never}, new File(['x'.repeat(LARGE)], 'a.png', {type: 'image/png'})]]) {
    const me = await box(t, {given});
    await me.type('see this'); await me.pick(f); assert.deepEqual(shows(me), [f.name]); await me.enter(); await me.draw();
    me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([], 'see this');
    await me.enter(); await me.draw(); me.is([['see this', []]]);
    await me.leave();
  }
});
// The real chat/shrink.ts here; only the browser's drawing is stood in for. (Which files move: scripts/moving-picture.test.mjs.)
const riff = (kind, ...parts) => { const body = Buffer.concat([Buffer.from(kind, 'latin1'), ...parts]), size = Buffer.alloc(4); size.writeUInt32LE(body.length); return Buffer.concat([Buffer.from('RIFF'), size, body]); };
const DATA = Buffer.alloc(LARGE + 1, 'x'), SIZE = Buffer.alloc(4); SIZE.writeUInt32LE(DATA.length); // an even length
for (const [what, name, bytes, line] of [
  ['a WebP that moves is refused', 'moves.webp', riff(`WEBPVP8X\n\0\0\0\x02${'\0'.repeat(9)}ANMF`, SIZE, DATA), 'moves.webp is over 3 MB'],
  ['control: a GIF is refused', 'moves.gif', Buffer.concat([Buffer.from('GIF89a'), DATA]), 'moves.gif is over 3 MB'],
  ['control: a still WebP is made smaller and waits', 'still.webp', riff(`WEBPVP8X\n\0\0\0\x10${'\0'.repeat(9)}VP8 `, SIZE, DATA), 'still.webp was over 3 MB and was made smaller to fit'],
]) test(`over 3 MB, ${what}, and the line says so`, async (t) => {
  const was = {createImageBitmap: globalThis.createImageBitmap, OffscreenCanvas: globalThis.OffscreenCanvas}, waits = name === 'still.webp' ? [name] : [];
  t.after(() => Object.assign(globalThis, was));
  globalThis.createImageBitmap = async () => ({width: 100, height: 80, close() {}});
  globalThis.OffscreenCanvas = class { getContext() { return {drawImage() {}}; } async convertToBlob({type}) { return new Blob(['small'], {type}); } };
  let work;
  const me = await box(t, {given: {shrink: (f, max) => (work = shrink(f, max))}});
  assert.deepEqual([me.line, me.names, me.reads.length], [null, [], 0]);
  await me.pick(new File([bytes], name, {type: `image/${name.split('.')[1]}`}));
  assert.ok(work, 'the box asked for it to be made smaller'); await work; await me.draw();
  assert.deepEqual(me.reads.map((r) => r.name), waits, 'read, to be sent');
  if (waits.length) { await me.lands(); await me.draw(); }
  me.is([], '', waits, line);
});
// A text file or a PDF has its card in the box from the moment it is added, with its name and size, and can be taken out while it is read.
const cards = (me) => me.waits.arriving.map((x) => [x.name, x.size]);
test('a file is shown while it is read, with its name and size, and is then the same card', async (t) => {
  for (const f of [file('a.txt'), file('a.pdf', 'application/pdf'), file('a.ts', 'video/mp2t')]) {
    const me = await box(t);
    await me.pick(f); assert.deepEqual([cards(me), me.names], [[[f.name, `${f.size}B`]], []]);
    const {id} = me.waits.arriving[0];
    await me.type('see this'); await me.lands(); await me.draw();
    assert.deepEqual([shows(me), me.waits.files.map((x) => [x.id, x.name, x.size])], [[], [[id, f.name, `${f.size}B`]]]);
    await me.enter(); await me.draw(); me.is([['see this', [f.name]]]);
    await me.leave();
  }
});
test('a file taken out while it is read is as if never added: with Enter pressed before or after, and however the read ends', async (t) => {
  for (const how of ['ok', 'no', null]) for (const first of [true, false]) { // null: the read never ends
    const me = await box(t), one = `${how}, Enter ${first ? 'before' : 'after'}`;
    await me.type('see this'); await me.pick(file('a.txt'));
    if (first) { await me.enter(); await me.draw(); assert.deepEqual([me.busy, me.sent.length], [true, 0], one); }
    me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([], 'see this');
    if (how) { await me.lands(how); await me.draw(); me.is([], 'see this'); }
    await me.enter(); await me.draw(); me.is([['see this', []]]);
    await me.draw(); me.is([['see this', []]]);
    await me.leave();
  }
});
test('a long paste whose words are never read can be taken out too', async (t) => {
  const me = await box(t), text = Object.getOwnPropertyDescriptor(Blob.prototype, 'text');
  Object.defineProperty(Blob.prototype, 'text', {configurable: true, writable: true, value: () => new Promise(() => {})}); t.after(() => Object.defineProperty(Blob.prototype, 'text', text));
  me.prompt().onPaste({preventDefault() {}, clipboardData: {files: [], getData: () => 'x '.repeat(3000)}, currentTarget: me.editor}); await me.soon(); await me.draw();
  assert.deepEqual(shows(me), ['Pasted text.txt']); await me.lands(); await me.enter(); await me.draw(); assert.equal(me.busy, true);
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([]);
  await me.type('short'); await me.enter(); await me.draw(); me.is([['short', []]]);
});
test('two files picked one after the other, the last one read first: each stands where it was added, and so they go', async (t) => {
  const me = await box(t);
  await me.type('two'); await me.pick(file('a.txt')); await me.pick(file('b.txt'));
  const [a] = me.waits.arriving;
  me.reads.reverse(); await me.lands(); await me.draw();
  assert.deepEqual([shows(me), me.names, me.waits.place(a.id)], [['a.txt'], ['b.txt'], 0], 'the one still read stands before it');
  await me.lands(); await me.draw(); assert.deepEqual(me.names, ['a.txt', 'b.txt']);
  await me.enter(); await me.draw(); me.is([['two', ['a.txt', 'b.txt']]]);
});
test('a file that can not be read is named once and leaves no card; what is refused before it is read has none', async (t) => {
  const me = await box(t);
  await me.pick(file('a.txt')); assert.deepEqual(shows(me), ['a.txt']);
  await me.lands('no'); await me.draw(); me.is([], '', [], 'a.txt could not be read'); assert.equal(me.waits, undefined);
  await me.pick(file('slow.txt'), file('film.mp4', 'video/mp4'), new File([], 'empty.txt', {type: 'text/plain'}), new File(['x'.repeat(LARGE)], 'large.txt', {type: 'text/plain'}));
  assert.deepEqual(shows(me), ['slow.txt']);
});
test('pictures and files together: four places, none for a fifth, which gets one when another is taken out', async (t) => {
  const me = await box(t);
  await me.pick(file('1.txt'), file('2.png', 'image/png'), file('3.txt'), file('4.png', 'image/png'), file('5.txt'));
  assert.deepEqual(shows(me), ['1.txt', '2.png', '3.txt', '4.png']);
  me.waits.onRemoveArriving(0); await me.soon(); await me.draw();
  me.reads.shift(); for (let i = 0; i < 3; i++) { await me.lands(); await me.draw(); }
  assert.deepEqual([shows(me), me.names], [['5.txt'], ['2.png', '4.png', '3.txt']]);
  await me.lands(); await me.draw(); await me.enter(); await me.draw(); me.is([['', ['2.png', '4.png', '3.txt', '5.txt']]]);
});
test('a picture or file and one that is refused in one pick, Enter, and the first is taken out: the words stay till the next Enter', async (t) => {
  for (const [first, type] of Object.values(KINDS)) for (const [last, says] of [[file('film.mp4', 'video/mp4'), 'film.mp4 is not a picture, a text file or a PDF'], [new File([], 'empty.txt', {type: 'text/plain'}), 'empty.txt is empty']]) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file(first, type), last); await me.enter(); await me.draw(); assert.deepEqual([me.busy, me.sent.length], [true, 0]);
    me.waits.onRemoveArriving(0); await me.soon(); await me.draw(); me.is([], 'see this', [], says);
    await me.enter(); await me.draw(); assert.deepEqual(me.sent.map((m) => [m.text, m.names]), [['see this', []]]);
    await me.leave();
  }
  const me = await box(t); // control: nothing is taken out, so the words go
  await me.type('see this'); await me.pick(file('film.mp4', 'video/mp4'), file('a.txt')); await me.enter(); await me.draw(); await me.lands(); await me.draw();
  assert.deepEqual(me.sent.map((m) => m.names), [['a.txt']]);
});

/** The Remove of the one of this name, pressed in the box as it was drawn last. */
const remove = (me, name) => {
  const w = me.waits, at = (all) => all.findIndex((x) => x.name === name);
  if (at(w.arriving) >= 0) return w.onRemoveArriving(at(w.arriving));
  const [kind, all, drop] = at(w.files) >= 0 ? ['file', w.files, w.onRemoveFile] : ['picture', w.pictures, w.onRemovePicture];
  w.onUndoable({[kind]: all[at(all)], at: at(all)}); drop(at(all));
};
const TWO = Object.values(KINDS).map(([a, type]) => [a, a.replace('a', 'b'), type]);
test('Remove takes out the one it stands on, also as another lands before it at that moment; Undo puts it back where it was added', async (t) => {
  for (const [a, b, type] of TWO) {
    const me = await box(t);
    await me.pick(file(a, type)); await me.pick(file(b, type)); await next(me, b); assert.deepEqual([shows(me), me.names], [[a], [b]]);
    await me.lands(); remove(me, b); await me.draw(); assert.deepEqual(me.names, [a]);
    await me.undo(); assert.deepEqual(me.names, [a, b]);
    remove(me, a); await me.draw(); assert.deepEqual(me.names, [b]); await me.undo(); assert.deepEqual(me.names, [a, b], 'control: with nothing landing');
    await me.leave();
  }
});
test('Remove on one that is read at that very moment takes it out: an Enter that waited for it sends nothing by itself', async (t) => {
  for (const [a, , type] of TWO) for (const first of [true, false]) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file(a, type)); if (first) { await me.enter(); await me.draw(); }
    await me.lands(); remove(me, a); await me.draw(); me.is([], 'see this');
    await me.enter(); await me.draw(); me.is([['see this', []]]); await me.leave();
  }
});
test('two pictures picked one after the other, the last one read first: each stands where it was added, and so they go', async (t) => {
  const me = await box(t);
  await me.type('two'); await me.pick(file('a.png', 'image/png')); await me.pick(file('b.png', 'image/png'));
  const [a] = me.waits.arriving;
  await next(me, 'b.png'); assert.deepEqual([shows(me), me.names, me.waits.place(a.id, me.waits.pictures)], [['a.png'], ['b.png'], 0], 'the one still read stands before it');
  await me.lands(); await me.draw(); assert.deepEqual(me.names, ['a.png', 'b.png']);
  await me.enter(); await me.draw(); me.is([['two', ['a.png', 'b.png']]]);
});
test('a fifth picked while one of the four shown is read is refused at once: it is not read, holds no Enter and takes no place', async (t) => {
  const never = () => new Promise(() => {});
  for (const fifth of [file('5.txt'), file('5.png', 'image/png'), file('5.svg', 'image/svg+xml'), new File(['x'.repeat(LARGE)], '5.png', {type: 'image/png'})]) {
    const me = await box(t, {given: {svgPicture: never, shrink: never}});
    await me.type('see'); await me.has(...four().slice(0, 3)); await me.pick(file('4.txt'));
    await me.pick(fifth); assert.deepEqual([me.line, shows(me), me.reads.map((r) => r.name), me.counted], [FOUR, ['4.txt'], ['4.txt'], 4], fifth.name);
    await me.enter(); await me.draw(); await me.lands(); await me.draw(); me.is([['see', ['1.txt', '2.txt', '3.txt', '4.txt']]], '', [], FOUR); await me.leave();
  }
});
test('four stand there, one of them being read: a marked copy is left with its sender, and a long paste goes in as words', async (t) => {
  const me = await box(t), long = 'word '.repeat(1000), put = [];
  await me.has(...four().slice(0, 3)); await me.pick(file('4.txt'));
  const copy = new CustomEvent('barkbot:attach-files', {cancelable: true, detail: [file('marked.png', 'image/png')]});
  window.dispatchEvent(copy); await me.soon(); await me.draw(); assert.deepEqual([copy.defaultPrevented, me.line], [true, null]);
  document.execCommand = (_, __, words) => void put.push(words);
  me.prompt().onPaste({clipboardData: {files: [], getData: (k) => (k === 'text/plain' ? long : ''), types: ['text/plain']}, preventDefault() {}, currentTarget: me.editor}); await me.soon(); await me.draw();
  assert.deepEqual(put, [long]); assert.match(me.line, /^The pasted text went in as words/);
});
test('two in one pick, Enter, one is taken out before its turn and the other can not be read: the words stay till the next Enter', async (t) => {
  for (const [a, b, type] of TWO) {
    const me = await box(t), no = `${a} could not be read`;
    await me.type('see this'); await me.pick(file(a, type), file(b, type)); await me.enter(); await me.draw();
    remove(me, b); await me.soon(); await me.draw(); assert.deepEqual([me.busy, me.sent.length], [true, 0]);
    await me.lands('no'); await me.draw(); me.is([], 'see this', [], no);
    await me.enter(); await me.draw(); me.is([['see this', []]]); await me.leave();
  }
});
test('the same, but it was taken out before Enter, or Enter is pressed once more after: the words go, as before', async (t) => {
  for (const when of ['before', 'once more']) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file('a.txt'), file('b.txt'));
    if (when === 'once more') { await me.enter(); await me.draw(); }
    remove(me, 'b.txt'); await me.soon(); await me.draw(); await me.enter(); await me.draw();
    await me.lands('no'); await me.draw(); me.is([['see this', []]], '', [], 'a.txt could not be read'); await me.leave();
  }
});
test('Arrow Up in an empty box while a file or picture is being read does nothing, as when it is read; with nothing there it brings back the last words', async (t) => {
  for (const [a, , type] of TWO) {
    const me = await box(t, HISTORY);
    await me.pick(file(a, type)); await LATER['Arrow Up'](me); me.is([]);
    await me.lands(); await LATER['Arrow Up'](me); assert.equal(me.editor.innerText, '');
    remove(me, a); await me.draw(); await LATER['Arrow Up'](me); assert.equal(me.editor.innerText, 'earlier', 'control'); await me.leave();
  }
});
test('Undo while a new one is read in the place of the one taken out: both stay, the line says four at most at once, and Enter sends nothing till one is out', async (t) => {
  const all = ['1.txt', '2.txt', '3.txt', '4.txt', '5.txt'];
  for (const early of [true, false]) {
    const me = await box(t);
    await me.type('see'); await me.has(...four()); remove(me, '1.txt'); await me.draw(); await me.pick(file('5.txt')); assert.equal(me.line, null);
    if (early) { await me.enter(); await me.draw(); }
    await me.undo(); assert.deepEqual([me.names, shows(me), me.line], [all.slice(0, 4), ['5.txt'], FOUR]);
    await me.lands(); await me.draw(); me.is([], 'see', all, FOUR);
    await me.enter(); await me.draw(); me.is([], 'see', all, FOUR);
    remove(me, '2.txt'); await me.draw(); me.is([], 'see', ['1.txt', '3.txt', '4.txt', '5.txt']);
    await me.enter(); await me.draw(); me.is([['see', ['1.txt', '3.txt', '4.txt', '5.txt']]]); await me.leave();
  }
});
test('two in two picks, Enter, one is taken out and the other can not be read: the words stay till the next Enter, whichever it was', async (t) => {
  for (const [a, b, type] of TWO) for (const [gone, left] of [[a, b], [b, a]]) {
    const me = await box(t);
    await me.type('see this'); await me.pick(file(a, type)); await me.pick(file(b, type)); await me.enter(); await me.draw();
    remove(me, gone); await me.soon(); await me.draw(); assert.deepEqual([me.busy, me.sent.length], [true, 0]);
    await next(me, left, 'no'); me.is([], 'see this', [], `${left} could not be read`);
    await me.enter(); await me.draw(); me.is([['see this', []]]); await me.leave();
  }
});
test('three in one pick, Enter, the first is read, the last is taken out and the second can not be read: all stays till the next Enter', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt'), file('b.txt'), file('c.txt')); await me.enter(); await me.draw();
  await next(me, 'a.txt'); remove(me, 'c.txt'); await me.soon(); await me.draw(); await next(me, 'b.txt', 'no');
  me.is([], 'see this', ['a.txt'], 'b.txt could not be read');
  await me.enter(); await me.draw(); me.is([['see this', ['a.txt']]]);
});
test('a message comes back unsent while a new one is read, and there is no room for both: the new one stays, the line says four at most at once, and Enter sends nothing till one is out', async (t) => {
  for (const [a, , type] of TWO) for (const early of [true, false]) {
    const me = await box(t);
    await me.type('see'); await me.has(...four().slice(0, 2)); await me.pick(file(a, type));
    if (early) { await me.enter(); await me.draw(); }
    await comes(me, 'old1', 'old2'); assert.deepEqual([shows(me), me.names.length, me.line], [[a], 4, FOUR]);
    await me.lands(); await me.draw(); const all = me.names; assert.deepEqual([all.length, all.includes(a)], [5, true]); me.is([], 'see', all, FOUR);
    await me.enter(); await me.draw(); me.is([], 'see', all, FOUR);
    remove(me, 'old1'); await me.draw(); const left = all.filter((x) => x !== 'old1'); me.is([], 'see', left);
    await me.enter(); await me.draw(); me.is([['see', left]]); await me.leave();
  }
});
test('three, Enter, and one is taken out, one read and one can not be read, in any order: all stays till the next Enter', async (t) => {
  const DOES = {out: async (me) => { remove(me, 'a.txt'); await me.soon(); await me.draw(); }, read: (me) => next(me, 'b.txt'), not: (me) => next(me, 'c.txt', 'no')};
  for (const order of ['out read not', 'out not read', 'read out not', 'read not out', 'not out read', 'not read out']) {
    const me = await box(t);
    await me.type('see this'); for (const n of ['a.txt', 'b.txt', 'c.txt']) await me.pick(file(n)); await me.enter(); await me.draw();
    for (const what of order.split(' ')) { assert.deepEqual([me.busy, me.sent.length], [true, 0], order); await DOES[what](me); }
    assert.equal(me.sent.length, 0, order); me.is([], 'see this', ['b.txt'], 'c.txt could not be read');
    await me.enter(); await me.draw(); me.is([['see this', ['b.txt']]]); await me.leave();
  }
});
test('two, Enter, one is read and then taken out, and the other can not be read: the words stay till the next Enter', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.pick(file('b.txt')); await me.enter(); await me.draw();
  await next(me, 'a.txt'); remove(me, 'a.txt'); await me.draw(); await next(me, 'b.txt', 'no'); me.is([], 'see this', [], 'b.txt could not be read');
  await me.enter(); await me.draw(); me.is([['see this', []]]);
});

// A file being read as another bot is picked is in no draft. It is read again in its bot's next box, and is never gone without a word.
const beingRead = (me) => (me.waits?.arriving ?? []).map((x) => x.name);
const kept = (me) => { const d = me.left.at(-1); return d ? {id: d.id, draft: d.draft, pictures: d.pictures, files: d.files} : undefined; };
test('a file and a picture still being read as another bot is picked: they are read again as the bot is opened, and go once with the words', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt')); await me.pick(file('a.png', 'image/png')); await me.leave();
  assert.deepEqual([kept(me).draft, kept(me).pictures, kept(me).files], ['see this', [], []], 'the draft has the words alone');
  await me.lands(); await me.lands(); assert.equal(me.reads.length, 0, 'both reads of the box that went have ended');
  await me.opens({start: kept(me)});
  assert.deepEqual([beingRead(me), me.reads.length], [[], 0], 'not before the draft is here');
  await me.draw({looked: true});
  assert.deepEqual([beingRead(me).sort(), me.names], [['a.png', 'a.txt'], []], 'both are shown as being read');
  await me.lands(); await me.lands(); await me.draw(); me.is([], 'see this', ['a.png', 'a.txt']);
  await me.enter(); await me.draw(); me.is([['see this', ['a.png', 'a.txt']]]);
  await me.leave(); await me.opens({looked: true}); assert.deepEqual([beingRead(me), me.names, me.reads.length], [[], [], 0], 'and they come once');
});
test('three in one pick, the first read and the second taken out as another bot is picked: only the third is read again, and none stands twice', async (t) => {
  const me = await box(t);
  await me.type('see this'); await me.pick(file('a.txt'), file('b.txt'), file('c.txt')); await me.lands(); await me.draw();
  me.waits.onRemoveArriving(beingRead(me).indexOf('b.txt')); await me.soon(); await me.draw(); await me.leave();
  assert.deepEqual(kept(me).files.map((x) => x.name), ['a.txt']);
  me.reads.length = 0;
  await me.opens({start: kept(me), looked: true}); assert.deepEqual([beingRead(me), me.names], [['c.txt'], ['a.txt']]);
  await me.lands(); await me.draw(); me.is([], 'see this', ['a.txt', 'c.txt']);
});
test('it comes to no other bot, nor to the picture viewer or a box that takes none, and waits for its own', async (t) => {
  const me = await box(t);
  await me.pick(file('a.txt')); await me.leave(); me.reads.length = 0;
  for (const other of [{historyKey: 'bo'}, {wordsOnly: true}, {disabled: true}]) {
    await me.opens({looked: true, wordsOnly: false, ...other}); assert.deepEqual([beingRead(me), me.reads.length], [[], 0], JSON.stringify(other));
    await me.leave();
  }
  await me.opens({looked: true, wordsOnly: false, disabled: true}); await me.draw({disabled: false});
  assert.deepEqual(beingRead(me), ['a.txt'], 'once the box takes files again');
  await me.lands('no'); await me.draw(); me.is([], '', [], 'a.txt could not be read');
});
test('left again before it has been read: it is still not gone; sent or refused before that, it does not come back', async (t) => {
  const me = await box(t);
  await me.pick(file('a.txt')); await me.leave(); await me.opens({looked: true}); await me.leave(); me.reads.length = 0;
  await me.opens({looked: true}); assert.deepEqual(beingRead(me), ['a.txt']); await me.lands(); await me.draw(); assert.deepEqual(me.names, ['a.txt']);
  await me.enter(); await me.draw(); assert.deepEqual(me.sent.map((m) => m.names), [['a.txt']]);
  await me.pick(file('b.txt')); await me.lands('no'); await me.draw(); await me.leave(); me.reads.length = 0;
  await me.opens({looked: true}); assert.deepEqual([beingRead(me), me.names, me.reads.length], [[], [], 0]);
});

// The page is loaded again or closed: what is being read is in no draft, and goes with it. So it asks first, and at no other time.
test('leaving the page asks first while a file or a picture is being read, and no more once it is read, refused or taken out', async (t) => {
  const me = await box(t);
  assert.equal(me.asks(), false, 'nothing there');
  await me.type('see this'); assert.equal(me.asks(), false, 'words are kept as they are written');
  for (const [name, type] of Object.values(KINDS)) {
    await me.pick(file(name, type)); assert.equal(me.asks(), true, `${name} is being read`);
    await me.lands(); assert.equal(me.asks(), false, `${name} is read`); await me.draw(); assert.equal(me.asks(), false, `${name} is drawn`);
  }
  await me.pick(file('b.txt'), file('c.txt')); await me.lands('no'); await me.draw(); assert.equal(me.asks(), true, 'one is refused, and the other is still read');
  me.waits.onRemoveArriving(beingRead(me).indexOf('c.txt')); assert.equal(me.asks(), false, 'and that is taken out');
  await me.leave(); assert.equal(me.asks(), false, 'the box has gone, with nothing being read');
});
test('a file waits for its own bot\'s box while another bot is open: leaving the page asks first there too, till it is read', async (t) => {
  const me = await box(t);
  await me.pick(file('a.txt')); await me.leave(); me.reads.length = 0;
  await me.opens({historyKey: 'bo', looked: true}); assert.deepEqual([me.reads.length, me.asks()], [0, true], 'nothing is read at Bo, and it asks');
  await me.leave(); await me.opens({looked: true}); assert.equal(me.asks(), true, 'it is being read again');
  await me.lands(); await me.draw(); assert.deepEqual([me.names, me.asks()], [['a.txt'], false]);
});
