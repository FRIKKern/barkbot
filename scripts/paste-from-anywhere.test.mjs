// A paste with the focus in no field goes into Prompt, as a letter typed there and a file dropped there do. The real box (app/src/components/Composer.tsx)
// with a stand-in React (lib/home-page.mjs) and a stand-in page: who has the focus, where the caret is, what is open. No browser: that one's own
// Command+V is in lib/paste-from-anywhere.mjs.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pages} from './lib/home-page.mjs';

/** One thing on the page: `is` holds the selectors it, or what it stands in, answers to. */
class El extends EventTarget {
  isConnected = true; children = []; text = '';
  constructor(...is) { super(); this.is = is; }
  closest(selector) { return selector.split(', ').some((s) => this.is.includes(s)) ? this : null; }
  contains(x) { return x === this; }
  get innerText() { return this.text; }
  set innerText(t) { this.text = t; }
  get lastChild() { return null; }
  replaceChildren() { this.text = ''; }
  focus() { document.activeElement = this; }
}
const PNG = () => new File([Uint8Array.of(137, 80, 78, 71)], 'image.png', {type: 'image/png'});
const TEXTBOX = '[role=textbox]';

/** Prompt with `draft` in it. `open`: a selector that finds something open. `find`: Find is open. */
async function box(t, {draft = '', open = '', find = false} = {}) {
  let ids = 0, caret = null, v;
  const was = {Element: globalThis.Element, HTMLElement: globalThis.HTMLElement, FileReader: globalThis.FileReader};
  Object.assign(globalThis, {Element: El, HTMLElement: El, FileReader: class {
    async readAsDataURL(f) { this.result = `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString('base64')}`; this.onload(); }
  }});
  t.after(() => Object.assign(globalThis, was));
  const p = await pages(t, {
    newId: () => `id-${++ids}`, next: () => ++ids, sentList: () => [], fileSize: (n) => `${n}B`, svgPicture: async () => null, idsOf: () => '', quoted: () => [], dictated: (x) => [x], QUOTE_EVENT: 'barkbot:quote',
    finding: () => find, toFind: () => find,
  });
  const body = new El(), prompt = new El('.prompt', TEXTBOX);
  prompt.text = draft;
  Object.assign(document, {
    body, activeElement: body, hasFocus: () => true, createElement: () => new El(),
    querySelector: (selector) => (open && selector.split(', ').includes(open) ? new El(open) : null),
    createRange: () => ({selectNodeContents(el) { this.el = el; }, setEndBefore() {}, collapse(first) { this.at = first ? 'first' : 'last'; }}),
    // As the browser: words go where the caret is, and nowhere if Prompt has not got the focus.
    execCommand(what, _, words) {
      if (what !== 'insertText' || document.activeElement !== prompt || !caret) return false;
      prompt.text = caret === 'last' ? prompt.text + words : words + prompt.text;
      return true;
    },
  });
  window.matchMedia = () => ({matches: false});
  window.getSelection = () => ({removeAllRanges() { caret = null; }, addRange(r) { caret = r.el === prompt ? r.at : null; }, collapse() {}});
  const page = await p.mount('components/Composer.tsx');
  const props = () => v.all.find((x) => x.props?.className === 'prompt').props;
  const look = (x) => { v = page.draw(x); };
  look({placeholder: '', historyKey: 'ada', beside: (x) => x, onBox() {}, onDraft() {}, onHolds() {}, onSend: async () => null, ...(draft && {start: {draft}})});
  props().ref.current = prompt;
  look();
  const rest = async () => { for (let i = 0; i < 6; i++) { await new Promise((ok) => setTimeout(ok, 1)); await p.soon(); look(); } };
  await rest();
  prompt.text = draft;
  const event = (kind, on, more) => {
    const e = new Event(kind, {bubbles: true, cancelable: true});
    for (const [k, value] of Object.entries({target: on, ...more})) Object.defineProperty(e, k, {value});
    return e;
  };
  return {
    prompt, body,
    draw: look,
    letter(key) {
      const e = event('keydown', document.activeElement, {key});
      window.dispatchEvent(e);
      // The browser inserts an unclaimed letter wherever the keydown left the caret.
      if (!e.defaultPrevented) document.execCommand('insertText', false, key);
    },
    async enter() {
      props().onKeyDown({key: 'Enter', nativeEvent: {}, preventDefault() {}});
      await rest();
    },
    /** The focus goes to `on`; in Prompt the caret is after its words. */
    at(on) { on.focus(); caret = on === prompt ? 'last' : null; },
    /** A paste as the browser hands it over: to Prompt's own handler if it is made there, then to the window. */
    async paste({words = '', files = [], on = document.activeElement, taken = false}) {
      const clipboardData = {files, types: [], getData: (type) => (type === 'text/plain' ? words : '')};
      const e = event('paste', on, {clipboardData});
      if (taken) e.preventDefault();
      if (on === prompt) props().onPaste({clipboardData, currentTarget: prompt, preventDefault: () => e.preventDefault()});
      window.dispatchEvent(e);
      await rest();
      return e.defaultPrevented;
    },
    plainKey() { window.dispatchEvent(event('keydown', document.activeElement, {key: 'V', code: 'KeyV', metaKey: true, shiftKey: true, ctrlKey: false, altKey: false})); },
    get seen() {
      const waits = v.all.find((x) => x.type?.part === 'Attachments')?.props;
      return {words: prompt.text, waiting: [...(waits?.pictures ?? []), ...(waits?.files ?? [])].map((x) => x.name), focus: document.activeElement === prompt};
    },
    get line() { return v.all.find((x) => x.props?.role === 'alert')?.props.children ?? null; },
  };
}
const button = () => new El('button');
const waiting = {disabled: true, waits: 'Your last message has not gone yet. Press Enter again when it has.'};
const ADD_LATER = 'The file was not added. Try again when your last message has gone';

test('while the last message waits, a paste on the page appends words and Enter sends nothing', async (t) => {
  const me = await box(t, {draft: 'mine, '}), sent = [];
  me.draw({...waiting, onSend: async (words) => { sent.push(words); return null; }});
  me.at(me.body);
  assert.equal(await me.paste({words: 'theirs'}), true, 'the paste is taken while waiting');
  assert.deepEqual(me.seen, {words: 'mine, theirs', waiting: [], focus: true});
  await me.enter();
  assert.equal(me.line, waiting.waits);
  me.draw({disabled: false, waits: undefined});
  assert.deepEqual(sent, []);
  assert.equal(me.seen.words, 'mine, theirs');
  await me.enter();
  assert.deepEqual(sent, ['mine, theirs']);
});

test('while the last message waits, a picture pasted on a button says when to try again', async (t) => {
  const me = await box(t, {draft: 'mine'});
  me.draw(waiting);
  me.at(button());
  await me.paste({files: [PNG()]});
  assert.equal(me.line, ADD_LATER);
  assert.deepEqual(me.seen, {words: 'mine', waiting: [], focus: true});
});

test('while the last message waits, a letter typed on a button goes last in Prompt', async (t) => {
  const me = await box(t, {draft: 'min'});
  me.draw(waiting);
  me.at(button());
  me.letter('e');
  assert.deepEqual(me.seen, {words: 'mine', waiting: [], focus: true});
});

test('while the last message waits, long words copied with a picture stay words', async (t) => {
  const me = await box(t), words = 'x'.repeat(5000);
  me.draw(waiting);
  me.at(me.body);
  assert.equal(await me.paste({words, files: [PNG()]}), true, 'the long paste is taken');
  assert.deepEqual(me.seen, {words, waiting: [], focus: true});
  assert.equal(me.line, null);
});

for (const [why, props] of [
  ['disabled without a wait', {disabled: true}],
  ['put aside while waiting', {...waiting, aside: true}],
  ['the picture viewer', {...waiting, wordsOnly: true}],
  ['without a sender', {...waiting, onSend: undefined}],
]) test(`control: ${why} takes no paste or letter from the page`, async (t) => {
  const me = await box(t, {draft: 'mine'});
  me.draw(props);
  me.at(me.body);
  assert.equal(await me.paste({words: 'theirs'}), false);
  assert.equal(await me.paste({files: [PNG()]}), false);
  me.letter('e');
  assert.deepEqual(me.seen, {words: 'mine', waiting: [], focus: false});
  assert.equal(me.line, null);
});

test('words pasted with the focus on a button in the conversation stand last in Prompt, which has the focus', async (t) => {
  const me = await box(t, {draft: 'mine, '});
  me.at(button());
  assert.equal(await me.paste({words: 'theirs\r\ntoo'}), true, 'the paste is taken');
  assert.deepEqual(me.seen, {words: 'mine, theirs\ntoo', waiting: [], focus: true});
});

for (const [what, words] of [['a picture', ''], ['a picture with its address beside it', 'https://example.com/a.png']]) {
  test(`${what} pasted with the focus on the page waits once in Prompt`, async (t) => {
    const me = await box(t, {draft: 'mine'});
    await me.paste({words, files: [PNG()]});
    assert.deepEqual(me.seen, {words: 'mine', waiting: ['image.png'], focus: true});
  });
}

test('words over the limit wait as a file, as from Prompt', async (t) => {
  const me = await box(t);
  me.at(button());
  await me.paste({words: 'x'.repeat(5000)});
  assert.deepEqual(me.seen, {words: '', waiting: ['Pasted text.txt'], focus: true});
  assert.match(me.line ?? '', /The pasted text waits as a file/);
});

test('words over the limit pasted with Shift+Command+V go in as words, as from Prompt', async (t) => {
  const me = await box(t);
  me.at(button());
  me.plainKey();
  await me.paste({words: 'x'.repeat(5000)});
  assert.deepEqual(me.seen, {words: 'x'.repeat(5000), waiting: [], focus: true});
});

for (const [what, how, does] of [
  ['with the focus in another field', {}, (me) => { me.at(new El('input')); return {}; }],
  ['with the focus in another field and the marked words outside it', {}, (me) => { me.at(new El('input')); return {on: me.body}; }],
  ['with a dialog open', {open: '[role=dialog]:not(.preview)'}, () => ({})],
  ['with a menu open', {open: '[role=menu]'}, () => ({})],
  ['with the focus on a button in the picture viewer', {}, (me) => { me.at(new El('[role=dialog]')); return {}; }],
  ['with Find open', {find: true}, () => ({})],
  ['under something that lies over Prompt', {}, (me) => { me.prompt.is.push('[inert]'); return {}; }],
  ['that is taken already', {}, () => ({taken: true})],
]) {
  test(`control: a paste ${what} does not touch Prompt`, async (t) => {
    const me = await box(t, {draft: 'mine', ...how}), more = does(me), had = document.activeElement;
    const taken = await me.paste({words: 'theirs', files: [], ...more});
    await me.paste({files: [PNG()], ...more});
    assert.deepEqual(me.seen, {words: 'mine', waiting: [], focus: false});
    assert.equal(document.activeElement, had, 'the focus stays');
    assert.equal(taken, !!more.taken, 'the browser may still do its own');
  });
}

test('control: a paste in Prompt goes in once', async (t) => {
  const me = await box(t, {draft: 'mine, '});
  me.at(me.prompt);
  await me.paste({words: 'theirs'});
  await me.paste({files: [PNG()]});
  assert.deepEqual(me.seen, {words: 'mine, theirs', waiting: ['image.png'], focus: true});
});
