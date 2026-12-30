// Messages that come back unsent to the box they were written in (Composer.tsx putBack), in the same moment or apart: the
// box holds them all, and is none of them, so the picture viewer's hands all of them on as it closes (outbox.ts viewerLeft),
// and one that turns out to have gone takes no other with it. Node only: the real box and the real outbox, no browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pages} from './lib/home-page.mjs';
import {note, took, unnote} from '../app/src/chat/sent-notes.ts';
import {addSent, sentList} from '../app/src/chat/sent-history.ts';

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
  at = 0; // the caret: before this child, moved as a browser moves it by what is put in
  replaceChildren(...x) { this.children = x; this.at = 0; }
  put(i, x) { this.children.splice(i, 0, x); if (this.at > i) this.at++; }
  append(...x) { this.children.push(...x); }
  prepend(...x) { x.reverse().forEach((y) => this.put(0, y)); }
  focus() {}
}
/** A box and the outbox behind it; `about`: the picture viewer's. The i-th message sent is not taken: `sent[i].no(line)`. */
let n = 0, talks = 0; // notes of what was sent outlive a page, so no two tests share an id or a conversation
async function open(t, more = {}) {
  const talk = `s${++talks}`;
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), now = Date.now;
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {}});
  t.after(() => { Date.now = now; was ? Object.defineProperty(globalThis, 'navigator', was) : delete globalThis.navigator; });
  const p = await pages(t, {newId: () => `new-${++n}`, sentList, addSent, idsOf: (a, b) => [...a, ...b].map((x) => x.id).join()});
  document.createElement = () => new Paragraph();
  const editor = new Editor();
  Paragraph.prototype.after = function (x) { editor.put(editor.children.indexOf(this) + 1, x); };
  window.getSelection = () => ({selectAllChildren() {}, collapseToEnd() { editor.at = editor.children.length; }});
  const page = () => import(`../app/src/chat/outbox.ts?two-back=${Math.random()}`);
  let outbox = await page(), box = await p.mount('components/Composer.tsx');
  const sent = [], held = [], returned = [];
  let left, own;
  const told = new Set();
  const props = () => ({
    placeholder: '', historyKey: 'ada', beside, onDraft: (d) => void (left = d), onHolds: (h) => void held.push(h), onBox: (b) => void (own = b ?? own), ...more,
    lost: (now, drafts) => { const how = outbox.lost('ada', talk, now, drafts); return how && {line: EARLIER, kept: how === 'here'}; },
    onSend: (text, _p, files, at) => new Promise((ok) => {
      const h = {id: at.id, text, pictures: more.about ? [PICTURE] : [], files}, out = outbox.enter('ada', h, 0, !!more.about, at.line);
      at.id = out.id;
      const first = !out.sends?.length && !told.has(out.id);
      for (const at = Date.now(); Date.now() === at;); // no two are sent within one millisecond
      note(out.id, talk, text, files.map((f) => f.data)); // as the page notes it before it goes, and what came of it (useConversation.ts)
      sent.push({text, id: out.id, key: out.key, went: () => { took(out.id); outbox.drop(out); ok(null); }, refused: (why) => sent.at(-1).no(outbox.doubted(out, why, EARLIER, beside), why), no: (line, why = line) => { if (outbox.mayHaveGone(why)) told.add(out.id); else if (first) unnote(out.id); if (at.here()) outbox.box(out, line, !!more.about); else returned.push(text); ok(line); }});
    }),
  });
  let v = box.draw(props());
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
    /** What is known of words and pictures in a box of this bot, `elsewhere`: in another conversation. */
    known: (text, pictures = [], elsewhere = '') => outbox.lost('ada', talk + elsewhere, outbox.hadOf(text, pictures), []),
    sent, held, returned, editor, draw, soon: p.soon, early: box.early, take: (id) => own.take(id),
    /** Something was typed into it as it stands. */
    typed: async () => { prompt().onInput({currentTarget: editor, nativeEvent: {}}); await draw(); },
    type: async (text) => { editor.innerText = text; prompt().onInput({currentTarget: editor, nativeEvent: {}}); await draw(); },
    key: async (key) => { prompt().onKeyDown({key, nativeEvent: {}, preventDefault() {}, currentTarget: editor}); await draw(); },
    /** Enter; `early` comes before the box is drawn again. */
    enter: async (early) => { prompt().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}, currentTarget: editor}); early?.(); await draw(); },
    async ask(text) { await this.type(text); await this.enter(); },
    /** The box goes: what it held, and for the viewer's, what it hands on to the bot's own. */
    close: async () => { (await import('react')).reset(); return more.about ? outbox.viewerLeft('ada', left && {id: left.id ?? '', text: left.draft ?? '', pictures: [], files: [], line: left.line}, PICTURE, beside) : left; },
    /** Another bot is opened and this one again, or (`reload`) the page is loaded anew: a new box, starting with `start`. */
    again: async (start, reload) => {
      (await import('react')).reset();
      if (reload) outbox = await page();
      own = undefined; editor.replaceChildren(); box = await p.mount('components/Composer.tsx');
      v = box.draw({...props(), start}); prompt().ref.current = editor; editor.innerText = start?.draft ?? ''; await draw();
    },
    /** What the next page finds of the messages. */
    reload: async () => { Date.now = () => now() + 120_000; return (await (await page()).left('ada', talk, {maybe: LOOK, beside}, '')).flatMap((l) => words(l.held.text)).sort(); },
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

// The answer stays in our hands until we have seen what the person put in the empty box.
const THURSDAY = 'Check Thursday';
async function onItsWay(h, meanwhile, why = NOT) {
  try {
    await h.ask(THURSDAY);
    assert.deepEqual(h.sent.map((s) => s.text), [THURSDAY]);
    assert.equal(h.editor.innerText, '');
    await meanwhile(h);
  } finally {
    if (why === null) h.sent[0]?.went();
    else h.sent[0]?.no(why);
  }
  await h.draw();
}
async function recall(h) {
  await h.key('ArrowUp');
  assert.equal(h.editor.innerText, THURSDAY);
  assert.notEqual(h.held.at(-1).id, h.sent[0].id, 'the recalled copy has its own id');
}
for (const [what, more, why] of [
  ['refused', {}, NOT],
  ['the reason is said elsewhere', {}, ''],
  ['the answer is lost', {}, LOOK],
  ['refused in the viewer', VIEWER, NOT],
  ['refused with a picture and a file', {start: {pictures: [PICTURE], files: [NOTE]}}, NOT],
]) test(`Up while the message is on its way, ${what}: it comes back once under its own id`, async (t) => {
  const h = await open(t, more);
  await onItsWay(h, recall, why);
  assert.equal(h.editor.innerText, THURSDAY);
  assert.equal(h.line(), why || null);
  const held = h.held.at(-1);
  assert.equal(held.id, h.sent[0].id);
  assert.deepEqual([held.pictures, held.files], [more.start?.pictures ?? [], more.start?.files ?? []]);
  await h.key('ArrowDown');
  assert.equal(h.editor.innerText, THURSDAY, 'the returned draft is out of the history walk');
});
test('Up while the message is on its way, then it goes: the recalled words stay once', async (t) => {
  const h = await open(t);
  await onItsWay(h, recall, null);
  assert.deepEqual([h.editor.innerText, h.line()], [THURSDAY, null]);
});
for (const [what, change, left] of [
  ['the same words typed by hand', (h) => h.type(THURSDAY), THURSDAY],
  ['Up and Up again', async (h) => { await recall(h); await h.key('ArrowUp'); }, 'Check Monday'],
  ['Up and a file added', async (h) => {
    await recall(h); await h.restore({files: [NOTE]});
    assert.deepEqual(h.held.at(-1).files, [NOTE]);
  }, THURSDAY],
  ...[' at noon', ' ', '\n'].map((end) => [`Up and ${JSON.stringify(end)} added`, async (h) => {
    await recall(h); h.editor.children[0].append(end); await h.typed();
  }, THURSDAY + end]),
]) test(`while the message is on its way, ${what}: both drafts stay on refusal`, async (t) => {
  const h = await open(t);
  addSent('ada', 'Check Monday');
  await onItsWay(h, async () => {
    await change(h);
    assert.equal(h.editor.innerText, left);
  });
  assert.deepEqual(h.editor.children.map((p) => p.text), [THURSDAY, left]);
  assert.notEqual(h.held.at(-1).id, h.sent[0].id);
});

async function tea(t) {
  const h = await open(t);
  addSent('ada', 'One\nTwo');
  try { await h.ask('Tea'); } finally { h.sent[0]?.went(); }
  await h.draw();
  assert.deepEqual(h.sent.map((s) => s.text), ['Tea']);
  assert.equal(h.editor.innerText, '');
  await h.key('ArrowUp');
  assert.equal(h.editor.innerText, 'Tea');
  return h;
}
for (const key of ['ArrowDown', 'ArrowUp']) for (const end of ['\n', ' ']) {
  test(`recalled Tea with a ${end === '\n' ? 'line' : 'space'} added: ${key} leaves it alone`, async (t) => {
    const h = await tea(t);
    h.editor.children[0].append(end);
    await h.typed();
    assert.equal(h.editor.innerText, 'Tea' + end);
    await h.key(key);
    assert.equal(h.editor.innerText, 'Tea' + end);
  });
}
test('recalled Tea untouched, or a letter added and removed: the arrows still walk the history', async (t) => {
  const h = await tea(t);
  await h.key('ArrowUp'); assert.equal(h.editor.innerText, 'One\nTwo');
  await h.key('ArrowDown'); assert.equal(h.editor.innerText, 'Tea');
  await h.key('ArrowDown'); assert.equal(h.editor.innerText, '');
  await h.key('ArrowUp'); assert.equal(h.editor.innerText, 'Tea');
  await h.type('Teas'); assert.equal(h.editor.innerText, 'Teas');
  await h.type('Tea'); assert.equal(h.editor.innerText, 'Tea');
  await h.key('ArrowDown'); assert.equal(h.editor.innerText, '');
});

// The other tab has its own in-memory history and shares only the store with this box.
async function anotherTabSends(t, count, edit = '') {
  const h = await open(t);
  const other = await import('../app/src/chat/sent-history.ts?other=' + talks);
  const store = window.localStorage, key = 'barkbot.sent.ada';
  const before = Array.from({length: count}, (_, i) => String(i + 1));
  assert.equal(store.getItem(key), null);
  try {
    store.setItem(key, JSON.stringify(before));
    assert.deepEqual(sentList('ada'), before);
    assert.equal(h.editor.innerText, '');
    await h.key('ArrowUp'); assert.equal(h.editor.innerText, String(count));
    if (edit) await h.type(edit);
    assert.equal(h.editor.innerText, edit || String(count));
    other.addSent('ada', String(count + 1));
    assert.deepEqual(sentList('ada'), [...before, String(count + 1)].slice(-50));
    assert.equal(h.editor.innerText, edit || String(count));
    await h.key('ArrowUp'); assert.equal(h.editor.innerText, edit || String(count - 1));
    await h.key('ArrowDown'); assert.equal(h.editor.innerText, edit || String(count));
    await h.key('ArrowDown'); assert.equal(h.editor.innerText, edit || String(count + 1));
    if (!edit) {
      await h.key('ArrowDown'); assert.equal(h.editor.innerText, '');
    }
  } finally {
    store.removeItem(key);
  }
}
test('another tab sends 51 while 50 is recalled: Up to 49, Down to 50 and 51', (t) => anotherTabSends(t, 50));
test('another tab sends 51 after 50 is edited to 48: both arrows leave the edit alone', (t) => anotherTabSends(t, 50, '48'));
test('another tab sends 50 while 49 is recalled: Up to 48, Down to 49 and 50', (t) => anotherTabSends(t, 49));

async function refusedAfterUp(t, shift, edit = '') {
  const h = await open(t);
  const store = window.localStorage, key = 'barkbot.sent.ada';
  const before = Array.from({length: 49}, (_, i) => String(i + 1));
  const full = [...before, THURSDAY], after = shift ? [...full.slice(1), '51'] : full;
  assert.equal(store.getItem(key), null);
  try {
    store.setItem(key, JSON.stringify(before));
    await onItsWay(h, async () => {
      assert.deepEqual(sentList('ada'), full);
      await recall(h);
      if (edit) await h.type(edit);
      if (shift) {
        const other = await import('../app/src/chat/sent-history.ts?other=' + talks);
        other.addSent('ada', '51');
      }
      assert.deepEqual(sentList('ada'), after);
      assert.equal(h.editor.innerText, edit || THURSDAY);
      assert.equal(h.line(), null);
    });
    assert.equal(h.line(), NOT);
    assert.equal(h.editor.innerText, edit ? THURSDAY + '\n\n' + edit : THURSDAY);
    assert.deepEqual(sentList('ada'), after);
  } finally {
    store.removeItem(key);
  }
}
test('Up while 50 is on its way, another tab sends 51, then 50 is refused: 50 stands once', (t) => refusedAfterUp(t, true));
test('Up while 50 is on its way, no other send, then 50 is refused: 50 stands once', (t) => refusedAfterUp(t, false));
test('Up and edit while 50 is on its way, another tab sends 51, then 50 is refused: both drafts stand once', (t) => refusedAfterUp(t, true, 'Check Friday'));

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

// The line over the box is of the message that came back to it (Composer.tsx): emptied, it is said no more. Said again when a message
// that may have gone stands there, or its words or files do, however they came there (outbox.ts lost).
const lost = async (h, text) => { await h.ask(text); h.sent.at(-1).refused(SAFE); await h.draw(); assert.match(h.line(), /may have been sent/, 'control'); };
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
    // The next page finds it by itself, so it is not kept with the draft as a line of its own.
    assert.deepEqual([h.line(), h.held.at(-1).line], [EARLIER, undefined]);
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
  await h.type('the words'); assert.equal(h.line(), EARLIER);
  await h.enter(); h.sent[2].went(); await h.draw();
  await h.type('the words'); assert.equal(h.line(), null, 'taken, the doubt is over');
});
test('words that may have gone are taken out and written again by hand: the line comes with the last letter, not before, and stays while more is written', async (t) => {
  const h = await open(t);
  await lost(h, 'the words'); await h.type('');
  for (const x of ['t', 'the', 'the w', 'the word']) { await h.type(x); assert.equal(h.line(), null, x); }
  await h.type('the words'); assert.equal(h.line(), EARLIER);
  await h.type('the words, once more'); assert.equal(h.line(), EARLIER);
});
test('a short message may have gone: the box says so when it holds just that, by hand, by Up and pasted, and not when other words hold it; its next lost answer is never called safe', async (t) => {
  const h = await open(t);
  await lost(h, '2'); await h.type('');
  await h.type('2 more'); assert.equal(h.line(), null);
  await h.type('2'); assert.equal(h.line(), EARLIER);
  await h.type('2 more'); assert.equal(h.line(), null, 'and it goes with the next letter');
  await h.type(''); await h.key('ArrowUp'); assert.deepEqual([h.editor.innerText, h.line()], ['2', EARLIER]);
  await h.enter(); h.sent[1].refused(SAFE); await h.draw();
  assert.notEqual(h.sent[1].key, h.sent[0].key);
  assert.equal(h.line(), LOOK);
});
test('long words that may have gone are cut out and pasted, so they wait as a file: the box says to look first; other long words have no line', async (t) => {
  globalThis.FileReader = class { readAsDataURL(f) { void f.text().then((x) => { this.result = `data:text/plain;base64,${btoa(x)}`; this.onload(); }); } };
  t.after(() => delete globalThis.FileReader);
  const long = 'the words '.repeat(500);
  for (const [text, line] of [[long, EARLIER], ['others '.repeat(700), null]]) {
    const h = await open(t);
    await h.ask(long); h.sent[0].refused(SAFE); await h.draw();
    await h.type(''); h.paste(text);
    for (let n = 0; n < 50 && !h.held.at(-1).files.length; n++) { await new Promise((ok) => setTimeout(ok, 5)); await h.draw(); }
    assert.equal(h.held.at(-1).files.length, 1, 'control: a file waits');
    assert.equal(h.held.at(-1).line, line ?? undefined);
    await h.close();
  }
});
test('a long paste waits as a file: its words are stripped once, as they are read, and not at each key', async (t) => {
  globalThis.FileReader = class { readAsDataURL(f) { void f.text().then((x) => { this.result = `data:text/plain;base64,${btoa(x)}`; this.onload(); }); } };
  const replace = String.prototype.replace, PASTE = 'others '.repeat(700);
  let whole = 0, stripped = 0; // strippings of text with the paste in it as it was, and as it is kept
  String.prototype.replace = function (...a) { if (String(a[0]) === '/\\s+/g') { if (this.includes('others others')) whole++; else if (this.includes('othersothers')) stripped++; } return replace.apply(this, a); };
  t.after(() => { String.prototype.replace = replace; delete globalThis.FileReader; });
  const h = await open(t);
  await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
  await h.type(''); h.paste(PASTE);
  for (let n = 0; n < 50 && !h.held.at(-1).files.length; n++) { await new Promise((ok) => setTimeout(ok, 5)); await h.draw(); }
  assert.equal(h.held.at(-1).files.length, 1, 'control: a file waits');
  assert.equal(whole, 1, 'once, as it is read');
  stripped = 0;
  for (const x of ['a', 'a b', 'a b c']) await h.type(x);
  assert.equal(whole, 1, 'and not again');
  assert.ok(stripped >= 3, 'control: each key asks of what the box holds, the paste with it');
});
test('long words that may have gone are pasted, and Enter comes before they are read as a file: they go, and their next lost answer is not called safe', async (t) => {
  globalThis.FileReader = class { readAsDataURL(f) { void f.text().then((x) => { this.result = `data:text/plain;base64,${btoa(x)}`; this.onload(); }); } };
  t.after(() => delete globalThis.FileReader);
  const long = 'the words '.repeat(500);
  for (const [text, line] of [[long, LOOK], ['others '.repeat(700), SAFE]]) {
    const h = await open(t);
    await h.ask(long); h.sent[0].refused(SAFE); await h.draw();
    await h.type(''); h.paste(text);
    await h.enter(() => assert.equal(h.sent.length, 1, 'control: it waits for the file'));
    for (let n = 0; n < 50 && h.sent.length < 2; n++) { await new Promise((ok) => setTimeout(ok, 5)); await h.draw(); }
    h.sent[1].refused(SAFE); await h.draw();
    assert.equal(h.line(), line);
    await h.close();
  }
});
test('words that may have gone, changed to others before they are cut out and put back: the box says to look first', async (t) => {
  const h = await open(t);
  await h.ask('the words'); h.sent[0].refused(SAFE); await h.draw();
  await h.type('quite another'); assert.equal(h.line(), LOOK, 'control: never emptied');
  await h.type(''); await h.type('quite another'); assert.equal(h.line(), EARLIER);
});
test('one that may have gone came back beside words typed since: all is cut out, and that one alone put back: the box says to look first', async (t) => {
  const h = await open(t);
  await h.ask('the words'); await h.type('typed since'); h.sent[0].refused(SAFE); await h.draw();
  assert.equal(h.line(), LOOK, 'control');
  await h.type(''); await h.type('the words');
  assert.equal(h.line(), EARLIER);
});
for (const reload of [false, true]) test(`${reload ? 'a reload' : 'another bot and back'}: a draft of words that may have gone and more, or of two such messages, is cut out, and Up brings one of them alone: the box says to look first`, async (t) => {
  for (const two of [false, true]) {
    const h = await open(t);
    await h.ask('the words'); if (two) await h.ask('the others');
    for (const s of h.sent) { s.no(SAFE); await h.draw(); }
    if (!two) await h.type('the words, and more');
    const left = await h.close();
    assert.deepEqual([words(left.draft), left.line], [two ? ['the others', 'the words'] : ['the words, and more'], LOOK], 'control');
    await h.again(left, reload);
    await h.type(''); assert.equal(h.line(), null);
    await h.key('ArrowUp'); assert.deepEqual([h.editor.innerText, h.line()], [two ? 'the others' : 'the words', EARLIER]);
    if (two) { await h.key('ArrowUp'); assert.deepEqual([h.editor.innerText, h.line()], ['the words', EARLIER]); }
    await h.close();
  }
});
test('a reload, and a message that may have gone is read back with its file: the file is taken out, then the words, and Undo brings the file: the box says to look first', async (t) => {
  const h = await open(t, {start: {files: [NOTE]}});
  await lost(h, 'the words');
  const left = await h.close();
  await h.again(undefined, true);
  await h.restore({...left, files: [{...NOTE}], pieces: [{at: 1, text: 'the words', items: ['note']}]}); assert.equal(h.line(), SAFE, 'control');
  h.waits().onUndoable({file: NOTE, at: 0}); h.waits().onRemoveFile(0); await h.draw(); await h.type('');
  assert.equal(h.line(), null);
  h.undo(); await h.draw();
  assert.equal(h.line(), EARLIER);
});
test('words with a file may have gone, are changed, and another bot is opened: back, all is taken out, and Up brings the words alone: the box says to look first', async (t) => {
  const h = await open(t, {start: {files: [NOTE]}});
  await lost(h, 'the words'); await h.type('quite another');
  await h.again(await h.close());
  h.waits().onRemoveFile(0); await h.draw(); await h.type('');
  await h.key('ArrowUp'); assert.deepEqual([h.editor.innerText, h.line()], ['the words', EARLIER]);
});
test('words that may have gone are put back over longer ones, or by Up past a longer one that was taken: the box says to look first', async (t) => {
  for (const sent of [false, true]) {
    const h = await open(t);
    await lost(h, 'the words'); await h.type(''); await byHand(h, 'something longer than those'); assert.equal(h.line(), null);
    if (sent) { await h.enter(); h.sent[1].went(); await h.draw(); await h.key('ArrowUp'); assert.equal(h.line(), null); await h.key('ArrowUp'); assert.equal(h.editor.innerText, 'the words'); }
    else await h.type('the words');
    assert.equal(h.line(), EARLIER);
    await h.close();
  }
});
test('one letter of words that may have gone is mended, all is rubbed out letter by letter, and Undo brings the mended words: the box says to look first', async (t) => {
  const h = await open(t);
  await lost(h, 'when is teh meeting'); await h.type('when is the meeting'); await rubbedOut(h); assert.equal(h.line(), null);
  await h.type('when is the meeting'); assert.equal(h.line(), EARLIER);
});
test('words that may have gone are cut short, cut out and put back: the box says to look first', async (t) => {
  const h = await open(t);
  await lost(h, 'when is the long meeting'); await h.type('when is the'); await h.type('');
  await h.type('when is the'); assert.equal(h.line(), EARLIER);
});
test('a message that may have gone is rubbed out word by word: the word left last is no message, and other words that hold it have no line', async (t) => {
  const h = await open(t);
  await lost(h, 'scandinavian buns, can you'); for (const x of ['scandinavian buns, can', 'scandinavian buns', 'scandinavian', '']) await h.type(x);
  await h.type('A recipe for scandinavian bread'); assert.equal(h.line(), null);
  await h.enter(); h.sent[1].refused(SAFE); await h.draw(); assert.equal(h.line(), SAFE);
});
test('words that may have gone, in another conversation of the bot: nothing is said', async (t) => {
  const h = await open(t);
  await lost(h, 'the words'); assert.deepEqual([h.known('the words'), h.known('the words', [], 'other')], ['sent', null]);
});
test('a picture of the conversation was asked about, and that may have gone: the same picture in a box is known by its id there, another is not', async (t) => {
  const h = await open(t, VIEWER);
  await lost(h, 'what is it');
  assert.deepEqual([{...PICTURE, id: 'here'}, {...PICTURE, id: 'here', ref: 'q'}].map((x) => h.known('', [x])), ['here', null]);
});
test('one that may have gone turns out to have gone, and leaves the box: its words, written as another message, have no line', async (t) => {
  const h = await open(t);
  await lost(h, 'the words'); took(h.sent[0].id); assert.equal(h.take(h.sent[0].id), true); await h.draw();
  await h.type('the words'); assert.equal(h.line(), null);
});
for (const reload of [false, true]) test(`a message that may have gone is brought by Up, and Down goes on to one that was taken${reload ? ', after a reload' : ''}: the line stands over the first only, and the other goes without it`, async (t) => {
  const h = await open(t);
  await lost(h, 'good morning all'); await h.type('');
  await h.ask('what is the plan for today'); h.sent[1].went(); await h.draw();
  await h.key('ArrowUp'); await h.key('ArrowUp'); assert.deepEqual([h.editor.innerText, h.line()], ['good morning all', EARLIER]);
  if (reload) { await h.again(await h.close(), true); assert.equal(h.line(), EARLIER, 'read back'); await h.type(''); await h.key('ArrowUp'); await h.key('ArrowUp'); }
  await h.key('ArrowDown'); assert.deepEqual([h.editor.innerText, h.line()], ['what is the plan for today', null]);
  await h.enter(); h.sent[2].refused(SAFE); await h.draw(); assert.equal(h.line(), SAFE);
});
test('a message that may have gone, brought by Up, stands in the box as the page is loaded anew: the line is there, and goes when other words stand there', async (t) => {
  const h = await open(t);
  await lost(h, 'good morning all'); await h.type(''); await h.key('ArrowUp');
  await h.again(await h.close(), true); assert.equal(h.line(), EARLIER);
  await h.type('good mornings are rare'); assert.equal(h.line(), null);
});
test('words that may have gone are written once more, partly rubbed out, and gone on with as other words: the line goes', async (t) => {
  const h = await open(t);
  await lost(h, 'thank you'); await h.type('');
  await byHand(h, 'thank you'); assert.equal(h.line(), EARLIER);
  for (const x of ['thank y', 'tha', 'that is fine by me']) { await h.type(x); assert.equal(h.line(), null, x); }
});
const A = 'please look at the big red house', MENDED = 'please check that small blue barn';
for (const [what, between] of Object.entries({
  'Up brings the first words, and they go again': async (h) => { await h.key('ArrowUp'); assert.deepEqual([h.editor.innerText, h.line()], [A, EARLIER]); await h.enter(); h.sent[1].went(); await h.draw(); },
  'Up brings the first words, and they are emptied out': async (h) => { await h.key('ArrowUp'); await h.type(''); },
  'other words that quote the first stand there': async (h) => { await h.type(`you got "${A}"?`); assert.equal(h.line(), EARLIER); await h.type(''); },
  'the page is not left': async () => {},
})) test(`a mended draft with the line is cut out, ${what}, and the draft is put back: the box says to look first, is kept so, and says so when it is refused; taken, it is over`, async (t) => {
  const h = await open(t);
  await h.ask(A); h.sent[0].refused(LOOK); await h.draw(); await h.type(MENDED); assert.equal(h.line(), LOOK);
  await h.type(''); await between(h);
  await h.type(MENDED); assert.deepEqual([h.line(), h.held.at(-1).line], [EARLIER, EARLIER]);
  await h.enter(); h.sent.at(-1).refused(NOT); await h.draw(); assert.equal(h.line(), `${NOT} ${EARLIER}`);
  await h.type(''); await h.type(MENDED); assert.equal(h.line(), EARLIER);
  await h.enter(); h.sent.at(-1).went(); await h.draw();
  await h.type(MENDED); assert.equal(h.line(), null);
});
test('why one was not sent, and beside it words that may have gone: changed, the reason stays with its own and the other line goes', async (t) => {
  const h = await open(t);
  await lost(h, 'good morning all'); await h.type('');
  await h.ask('one more'); h.sent[1].refused(NOT); await h.draw(); assert.equal(h.line(), NOT);
  await h.type('one more, good morning all'); assert.equal(h.line(), `${NOT} ${EARLIER}`);
  await h.type('one more, good night'); assert.equal(h.line(), NOT);
  await h.type(''); assert.equal(h.line(), null);
});
test('a message that may have gone more than a day ago: nothing is said of its words', async (t) => {
  const h = await open(t), now = Date.now;
  await lost(h, 'good morning all'); await h.type('');
  Date.now = () => now() + 24 * 3600_000 - 60_000; assert.equal(h.known('good morning all'), 'sent', 'control');
  Date.now = () => now() + 24 * 3600_000 + 1000; assert.equal(h.known('good morning all'), null);
});
test('words on their way are written once more: nothing is said of them before their answer is lost', async (t) => {
  const h = await open(t);
  await h.ask('the words'); await h.type('the words'); assert.equal(h.line(), null);
  h.sent[0].refused(SAFE); await h.draw(); assert.equal(h.line(), LOOK);
});
test('a message with a file may have gone: file and words are taken out, and the file, or the same file picked again, comes back: the box says to look first; another file has no line', async (t) => {
  for (const [again, line] of [[NOTE, EARLIER], [{...NOTE, id: 'picked again'}, EARLIER], [{...NOTE, id: 'other', data: 'b3RoZXI='}, null]]) {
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
for (const first of [0, 1]) for (const typed of [false, true]) test(`two messages come back to the box its person is in still, the ${first ? 'last' : 'first'} first${typed ? ', and more is typed in between' : ''}: the caret is ${typed ? 'where it was' : 'after both'}`, async (t) => {
  const h = await open(t);
  document.activeElement = h.editor;
  await h.ask('the first'); await h.ask('the second');
  h.sent[first].no(LOOK); await h.draw(); assert.equal(h.editor.at, 1);
  if (typed) { h.editor.children[0].append('!'); await h.typed(); h.editor.at = 0; }
  h.sent[1 - first].no(LOOK); await h.draw();
  assert.deepEqual(h.editor.children.map((c) => c.text.replace('!', '')), ['the first', 'the second']);
  assert.equal(h.editor.at, typed ? 0 : 2);
});
test('words are written after two messages were sent, and then both come back: the caret stays where it was', async (t) => {
  const h = await open(t);
  document.activeElement = h.editor;
  await h.ask('the first'); await h.ask('the second'); await h.type('and the third'); h.editor.at = 0;
  for (const s of h.sent) { s.no(LOOK); await h.draw(); }
  assert.deepEqual([h.editor.children.map((c) => c.text), h.editor.at], [['the first', 'the second', 'and the third'], 0]);
});
test('the picture viewer: words that may have gone are taken out, others are written and not sent: closed, the bot has the others, with no line', async (t) => {
  const h = await open(t, VIEWER);
  await h.ask('one'); h.sent[0].refused(LOOK); await h.draw();
  await h.type(''); await byHand(h, 'who drew it');
  const now = await h.close();
  assert.deepEqual([now.held.text, now.out.line], ['who drew it', '']);
});
// The line over what now stands beside what came back (outbox.ts asOne): every reason, once, whatever came first.
const SLOW = 'This message was not sent: its conversation did not open in time.', OTHER = 'Some of this was written in another tab.';
test('two that were not sent, for two reasons: both are said; for the same one: once', async (t) => {
  for (const [first, second, line] of [[NOT, SLOW, `${NOT} ${SLOW}`], [NOT, NOT, NOT], [`${SLOW} Send it again.`, LOOK, `${SLOW} ${LOOK}`]]) {
    const h = await open(t);
    await h.ask('one'); await h.ask('two');
    h.sent[0].no(first); await h.draw(); assert.equal(h.line(), first);
    h.sent[1].no(second); await h.draw(); assert.equal(h.line(), line);
    await h.close();
  }
});
test('one that was not sent, and words of another tab that come beside it: why it was not sent stays', async (t) => {
  const h = await open(t);
  await h.ask('one'); h.sent[0].no(NOT); await h.draw(); assert.equal(h.line(), NOT);
  await h.restore({id: 'their', draft: 'two', line: OTHER, pieces: [{text: 'two', items: []}]});
  assert.deepEqual([words(h.editor.innerText), h.line()], [['one', 'two'], `${NOT} ${OTHER}`]);
});
test('not sent, and those very words may have gone before: it is not said to send them again and to look first', async (t) => {
  const h = await open(t), text = 'can you please call Ada';
  await h.ask(text); h.sent[0].no(LOOK); await h.draw();
  await h.again({id: 'later', draft: text, line: `${SLOW} Send it again.`});
  assert.equal(h.line(), `${SLOW} ${EARLIER}`);
});
test('words typed before the kept draft is drawn: together they are a new message, so it is not said that sending it again is safe', async (t) => {
  for (const [line, want] of [[SAFE, LOOK], [`${SAFE} ${OTHER}`, `This message had no answer from Barkpark, so it may have been sent. ${OTHER} Look in the conversation before sending it again.`]]) {
    const h = await open(t);
    await h.type('typed'); await h.restore({id: 'kept', draft: 'kept', line, pieces: [{text: 'kept', items: []}]});
    assert.deepEqual([words(h.editor.innerText), h.line()], [['kept', 'typed'], want]);
    await h.close();
  }
});
