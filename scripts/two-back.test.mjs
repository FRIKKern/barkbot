// Messages that come back unsent to the box they were written in (Composer.tsx putBack), in the same moment or apart: the
// box holds them all, and is none of them, so the picture viewer's hands all of them on as it closes (outbox.ts viewerLeft),
// and one that turns out to have gone takes no other with it. Node only: the real box and the real outbox, no browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pages} from './lib/home-page.mjs';

// The page's own sentences (useConversation.ts), and what one becomes over other words.
const MAY = 'it may have been sent: look in the conversation before sending it again.', AGAIN = 'it may have been sent, but sending it again is safe: it will not go twice.';
const LOOK = `This message had no answer from Barkpark, so ${MAY}`, SAFE = `This message had no answer from Barkpark, so ${AGAIN}`, beside = (l) => l.replace(AGAIN, MAY);
const EARLIER = `An earlier try had no answer, so ${MAY}`, NOT = 'It was not sent.', NOTE = {id: 'note', name: 'note.txt', size: '7B', data: 'bm90ZQ=='}, PICTURE = {id: 'p', name: 'image.png', data: '', ref: 'p'};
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
    placeholder: '', historyKey: 'ada', beside, onDraft: (d) => void (left = d), onHolds: (h) => void held.push(h), onBox: (b) => void (own = b ?? own), ...more,
    onSend: (text, _p, files, at) => new Promise((ok) => {
      const h = {id: at.id, text, pictures: more.about ? [PICTURE] : [], files}, out = outbox.enter('ada', h, 0, !!more.about, at.line);
      at.id = out.id;
      sent.push({text, id: out.id, key: out.key, went: () => { outbox.drop(out); ok(null); }, refused: (why) => sent.at(-1).no(outbox.doubted(out, why, EARLIER, beside)), no: (line) => { if (at.here()) outbox.box(out, line, !!more.about); else returned.push(text); ok(line); }});
    }),
  });
  const prompt = () => v.all.find((x) => x.props?.className === 'prompt').props;
  prompt().ref.current = editor;
  const draw = async () => { await p.soon(); v = box.draw(); await p.soon(); v = box.draw(); };
  await draw();
  return {
    quiet: () => v.all.find((x) => x.props?.className === 'composer-quiet')?.props.children || null,
    line: () => v.all.find((x) => x.props?.role === 'alert')?.props.children ?? null,
    paste: (text) => prompt().onPaste({preventDefault() {}, clipboardData: {files: [], getData: () => text}}),
    restore: async (d) => { document.hasFocus = () => false; v = box.draw({restored: d}); await draw(); },
    waits: () => v.all.find((x) => x.type?.part === 'Attachments').props, undo: () => v.all.find((x) => x.type === 'button' && x.props.children === 'Undo').props.onClick(),
    sent, held, returned, editor, draw, soon: p.soon, early: box.early, take: (id) => own.take(id),
    type: async (text) => { editor.innerText = text; prompt().onInput({currentTarget: editor, nativeEvent: {}}); await draw(); },
    /** Enter; `early` comes before the box is drawn again. */
    enter: async (early) => { prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: editor}); early?.(); await draw(); },
    async ask(text) { await this.type(text); await this.enter(); },
    /** The box goes: what it held, and for the viewer's, what it hands on to the bot's own. */
    close: async () => { (await import('react')).reset(); return more.about ? outbox.viewerLeft('ada', left && {id: left.id ?? '', text: left.draft ?? '', pictures: [], files: [], line: left.line}, PICTURE, beside) : left; },
    /** What the next page finds of the messages. */
    reload: async () => { Date.now = () => now() + 120_000; return (await (await page()).left('ada', 's', {maybe: LOOK, beside}, '')).flatMap((l) => words(l.held.text)).sort(); },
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

// What stands in the viewer's box is what goes on: nothing that was corrected or taken out there.
const VIEWER = {about: 'p', wordsOnly: true};
const handed = async (h) => { const now = await h.close(); return [now?.held.text, now?.out.id, now?.out.line, await h.reload()]; };
test('the picture viewer: one not sent is corrected and sent, and is not taken either: closed, the bot has the corrected one, still that message', async (t) => {
  const h = await open(t, VIEWER);
  await h.ask('who drw it'); h.sent[0].no(SAFE); await h.draw();
  await h.ask('who drew it'); h.sent[1].no(SAFE); await h.draw();
  assert.deepEqual(await handed(h), ['who drew it', h.sent[1].id, SAFE, ['who drew it']]);
});
test('the picture viewer: one not sent is taken out, another is asked and not sent: closed, the bot has the other, still that message', async (t) => {
  const h = await open(t, VIEWER);
  await h.ask('one'); h.sent[0].no(LOOK); await h.draw();
  await h.type(''); await h.ask('two'); h.sent[1].no(SAFE); await h.draw();
  assert.deepEqual(await handed(h), ['two', h.sent[1].id, SAFE, ['two']]);
});
test('the picture viewer: one not sent is corrected and sent, another is not sent, and the corrected one goes: closed, the bot has the other only', async (t) => {
  const h = await open(t, VIEWER);
  await h.ask('who drw it'); h.sent[0].no(LOOK); await h.draw();
  await h.ask('who drew it'); await h.ask('and when');
  h.sent[2].no(NOT); await h.draw(); h.sent[1].went(); await h.soon();
  assert.deepEqual(await handed(h), ['and when', h.sent[2].id, NOT, ['and when']]);
});
test('the picture viewer: all that came back is taken out: closed, the bot has nothing of it', async (t) => {
  const h = await open(t, VIEWER);
  await h.ask('one'); h.sent[0].no(LOOK); await h.draw(); await h.type('');
  assert.deepEqual(await handed(h), [undefined, undefined, undefined, []]);
});
test('one message, no answer three times: it goes under one id and one key, from the box and from the viewer', async (t) => {
  for (const more of [{}, VIEWER]) {
    const h = await open(t, more);
    await h.ask('one');
    for (const i of [0, 1]) { h.sent[i].no(SAFE); await h.draw(); assert.equal(h.line(), SAFE); await h.enter(); }
    assert.equal(new Set(h.sent.map((s) => `${s.id} ${s.key}`)).size, 1);
    h.sent[2].no(SAFE); await h.draw();
    const now = await h.close();
    assert.deepEqual([now.id ?? now.out.id, now.line ?? now.out.line], [h.sent[0].id, SAFE]);
  }
});
test('words together are not said to be safe to send again, nor when the box goes before it is drawn, and the next box says the same', async (t) => {
  for (const typed of [false, true]) {
    const h = await open(t);
    await h.ask('one'); if (typed) await h.type('two'); else await h.ask('two');
    for (const s of h.sent) s.no(SAFE);
    await h.soon();
    const left = await h.close();
    assert.deepEqual([words(left.draft), left.line], [['one', 'two'], LOOK]);
    const k = await open(t, {start: left});
    assert.equal(k.line(), LOOK);
    await k.close();
  }
});
test('one that may have gone is changed and sent, and is not taken; new words stand there: the line still says that one may have been sent', async (t) => {
  const h = await open(t);
  await h.ask('one'); h.sent[0].no(LOOK); await h.draw();
  await h.ask('one more'); await h.type('something new');
  h.sent[1].no(NOT); await h.draw();
  assert.equal(h.line(), `${NOT} ${LOOK}`);
});
test('one stands in the box, another has come and is not drawn yet, and the first went after all: both stay', async (t) => {
  const h = await open(t);
  await h.ask('one'); await h.ask('two');
  h.sent[0].no(LOOK); await h.draw(); h.sent[1].no(NOT); await h.soon();
  assert.equal(h.take(h.sent[0].id), false);
  await h.draw();
  assert.deepEqual(words(h.editor.innerText), ['one', 'two']);
});
test('one back alone is still itself when the page is drawn once more before its words are', async (t) => {
  const h = await open(t);
  await h.ask('one');
  h.sent[0].no(SAFE); await h.soon(); h.early(); await h.draw();
  assert.deepEqual([h.held.at(-1).id, h.line()], [h.sent[0].id, SAFE]);
});
test('one answered before the emptied box is drawn is still that message: it leaves the box when it went after all, and changed it is another', async (t) => {
  for (const change of [false, true]) {
    const h = await open(t);
    await h.ask('one'); h.sent[0].no(LOOK); await h.draw();
    await h.enter(() => h.sent[1].no(LOOK));
    if (change) { await h.type('one more'); assert.notEqual(h.held.at(-1).id, h.sent[0].id); }
    assert.equal(h.take(h.sent[0].id), !change);
    assert.equal(h.editor.innerText, change ? 'one more' : '');
    await h.close();
  }
});

for (const [name, stays, press] of [
  ['viewerClosed: Enter while the bot works', 'Ada is still answering. Send this after.', true],
  ['cardAndViewer: Enter while a card waits for an answer', 'Ada is waiting for your answer in the conversation. Your message stays here.', true],
  ['words typed and not sent', null, false],
]) test(`${name}, in the picture viewer, and that is closed: the words go to the bot's own box with the picture`, async (t) => {
  const h = await open(t, {about: 'p', wordsOnly: true, stays: () => stays});
  await h.type('what is it');
  if (press) await h.enter();
  assert.deepEqual([h.sent.length, h.quiet()], [0, stays]);
  const now = await h.close();
  assert.deepEqual([now?.held.text, now?.held.pictures.map((p) => p.ref), now?.out.line], ['what is it', ['p'], '']);
});
test('the viewer closed with nothing in its box, and nothing sent from it: nothing for the bot\'s', async (t) => {
  const h = await open(t, {about: 'p', wordsOnly: true});
  assert.equal(await h.close(), null);
});
test('the bot is at work as the message is about to go: the words are in the box again, with the quiet line and no red one', async (t) => {
  let stays = null;
  const h = await open(t, {stays: () => stays});
  await h.type('and this'); await h.enter();
  stays = 'Ada is still answering. Send this after.';
  h.sent[0].no(''); await h.draw();
  assert.deepEqual([h.editor.innerText, h.line(), h.quiet()], ['and this', null, stays]);
});

for (const doubt of [true, false]) test(`a draft ${doubt ? 'whose line says to look first' : 'with no such line'} is sent and refused, again and again: the box ${doubt ? 'says so each time' : 'never says it'}`, async (t) => {
  const h = await open(t);
  if (doubt) { await h.ask('the words'); h.sent[0].no(SAFE); await h.draw(); }
  await h.type('the words, and more');
  assert.equal(h.line(), doubt ? LOOK : null, 'control');
  for (let n = 0; n < 3; n++) {
    await h.enter(); h.sent.at(-1).refused(NOT); await h.draw();
    assert.equal(h.sent.length, n + (doubt ? 2 : 1));
    assert.deepEqual([h.editor.innerText, h.line()], ['the words, and more', doubt ? `${NOT} ${EARLIER}` : NOT]);
  }
});

// The line over the box is of the message that came back to it (Composer.tsx): emptied, what is written after starts clean.
const byHand = async (h, text) => { for (let n = 1; n <= text.length; n++) await h.type(text.slice(0, n)); };
const rubbedOut = async (h) => { for (let n = h.editor.innerText.length - 1; n >= 0; n--) await h.type(h.editor.innerText.slice(0, n)); };
for (const [how, empty] of [['at once', (h) => h.type('')], ['letter by letter', rubbedOut]]) test(`a message that may have gone is emptied out ${how}, and another written: it has no line, and its own answer says what is known of it alone`, async (t) => {
  for (const more of [{}, VIEWER]) {
    const h = await open(t, more);
    await h.ask('crash after take'); h.sent[0].refused(LOOK); await h.draw();
    assert.equal(h.line(), LOOK, 'control');
    await empty(h);
    assert.equal(h.line(), null, 'nothing is said over the empty box');
    await byHand(h, 'a gateway gave up');
    assert.deepEqual([h.line(), h.held.at(-1).line], [null, undefined]);
    await h.enter(); h.sent[1].refused(SAFE); await h.draw();
    assert.equal(h.line(), SAFE);
    await h.enter(); h.sent[2].refused(NOT); await h.draw();
    assert.equal(h.sent[2].key, h.sent[1].key);
    await h.close();
  }
});
test('a message that did not go is emptied out: its line goes with it, and put back it has none', async (t) => {
  const h = await open(t);
  await h.ask('one more'); h.sent[0].refused(NOT); await h.draw();
  await h.type(''); assert.equal(h.line(), null);
  await h.type('one more'); assert.equal(h.line(), null);
});
for (const [what, back] of Object.entries({
  'put back as it was': ['the words'],
  'put back after other words': ['Hi. ', 'Hi. the words'],
  'put back among other words': ['one', 'one\nthe words, and more'],
})) test(`words that may have gone are cut out and ${what}: the box says to look first, never that it is safe, and so it does at each refusal`, async (t) => {
  for (const more of [{}, VIEWER]) {
    const h = await open(t, more);
    await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
    await h.type(''); for (const x of back) await h.type(x);
    assert.deepEqual([h.line(), h.held.at(-1).line], [LOOK, LOOK]);
    assert.notEqual(h.held.at(-1).id, h.sent[0].id);
    for (let n = 1; n < 3; n++) {
      await h.enter(); h.sent[n].refused(NOT); await h.draw();
      assert.equal(h.line(), `${NOT} ${EARLIER}`);
    }
    await h.type(`${back.at(-1)}!`); assert.match(h.line(), /look in the conversation/, 'edited');
    await h.close();
  }
});
test('words that may have gone are cut out, something else is sent first, and then they are put back: the box says to look first', async (t) => {
  const h = await open(t);
  await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
  await h.type(''); await h.ask('wait'); assert.equal(h.line(), null);
  h.sent[1].went(); await h.draw();
  await h.type('the words'); assert.equal(h.line(), LOOK);
  await h.enter(); h.sent[2].went(); await h.draw();
  await h.type('the words'); assert.equal(h.line(), null, 'taken, the doubt is over');
});
test('words that may have gone are taken out and written again letter by letter: that is a new message, with no line', async (t) => {
  const h = await open(t);
  await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
  await h.type(''); await byHand(h, 'the words, once more');
  assert.equal(h.line(), null);
});
test('long words that may have gone are cut out and pasted, so they wait as a file: the box says to look first; other long words have no line', async (t) => {
  globalThis.FileReader = class { readAsDataURL(f) { void f.text().then((x) => { this.result = `data:text/plain;base64,${btoa(x)}`; this.onload(); }); } };
  t.after(() => delete globalThis.FileReader);
  const long = 'the words '.repeat(500);
  for (const [text, line] of [[long, LOOK], ['others '.repeat(700), null]]) {
    const h = await open(t);
    await h.ask(long); h.sent[0].refused(SAFE); await h.draw();
    await h.type(''); h.paste(text);
    for (let n = 0; n < 50 && !h.held.at(-1).files.length; n++) { await new Promise((ok) => setTimeout(ok, 5)); await h.draw(); }
    assert.equal(h.held.at(-1).files.length, 1, 'control: a file waits');
    assert.equal(h.held.at(-1).line, line ?? undefined);
    await h.close();
  }
});
test('words that may have gone, changed to others before they are cut out and put back: the box says to look first', async (t) => {
  const h = await open(t);
  await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
  await h.type('quite another'); assert.equal(h.line(), LOOK, 'control: never emptied');
  await h.type(''); await h.type('quite another'); assert.equal(h.line(), LOOK);
});
test('one that may have gone came back beside words typed since: all is cut out, and that one alone put back: the box says to look first', async (t) => {
  const h = await open(t);
  await h.ask('the words'); await h.type('typed since'); h.sent[0].refused(SAFE); await h.draw();
  assert.equal(h.line(), LOOK, 'control');
  await h.type(''); await h.type('the words');
  assert.equal(h.line(), LOOK);
});
test('two that may have gone are read back into the box together: all is cut out, and one alone put back: the box says to look first', async (t) => {
  const h = await open(t);
  await h.restore({id: 'both', draft: 'the first\nthe second', line: LOOK, pieces: [{at: 1, text: 'the first', items: []}, {at: 2, text: 'the second', items: []}]});
  assert.deepEqual([words(h.editor.innerText), h.line()], [['the first', 'the second'], LOOK], 'control');
  await h.type(''); await h.type('the second');
  assert.equal(h.line(), LOOK);
});
test('a message with a file may have gone: file and words are taken out, and the file, or the same file picked again, comes back: the box says to look first; another file has no line', async (t) => {
  for (const [again, line] of [[NOTE, LOOK], [{...NOTE, id: 'picked again'}, LOOK], [{...NOTE, id: 'other', data: 'b3RoZXI='}, null]]) {
    const h = await open(t, {start: {files: [NOTE]}});
    await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
    await h.type(''); assert.equal(h.line(), LOOK, 'control: its file is there still');
    h.waits().onUndoable({file: again, at: 0}); h.waits().onRemoveFile(0); await h.draw();
    assert.equal(h.line(), null);
    h.undo(); await h.draw();
    assert.equal(h.line(), line);
    await h.close();
  }
});
test('a message comes back to the box its person is in still: what is typed next goes after its words', async (t) => {
  const h = await open(t);
  let front = true;
  const fill = h.editor.replaceChildren;
  h.editor.replaceChildren = function (...x) { front = true; fill.apply(this, x); }; // as a browser: the caret is before what is put in
  document.activeElement = h.editor;
  window.getSelection = () => ({selectAllChildren() {}, collapseToEnd() { front = false; }});
  await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
  await h.type(front ? `, and more${h.editor.innerText}` : `${h.editor.innerText}, and more`);
  assert.deepEqual([h.editor.innerText, h.line()], ['the words, and more', LOOK]);
});
test('the picture viewer: words that may have gone are taken out, others are written and not sent: closed, the bot has the others, with no line', async (t) => {
  const h = await open(t, VIEWER);
  await h.ask('one'); h.sent[0].refused(LOOK); await h.draw();
  await h.type(''); await byHand(h, 'who drew it');
  const now = await h.close();
  assert.deepEqual([now.held.text, now.out.line], ['who drew it', '']);
});
