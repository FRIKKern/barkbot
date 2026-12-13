// A Copy's focus after the clipboard answers (chat/copy-text.ts, components/overlays/copied.ts).
// The copy command's fallback hands the focus back to what held it just before, in the same task;
// nothing moves the focus after the await, so a person who has moved on keeps their place.
// Node only: a small stand-in for the page's focus, no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { copyText } from '../app/src/chat/copy-text.ts';

// The page's focus: activeElement, focus() moves it (not onto a removed element), remove() of the
// focused element drops it to the body, as a browser does. `onBlur` runs when an element loses it.
function page() {
  class El {
    constructor(name) { this.name = name; this.connected = true; this.attrs = {}; this.style = {}; this.focusCalls = 0; }
    get isConnected() { return this.connected; }
    setAttribute(k, v) { this.attrs[k] = v; }
    focus() {
      this.focusCalls++;
      if (!this.connected || doc.activeElement === this) return;
      const was = doc.activeElement;
      doc.activeElement = this;
      was?.onBlur?.();
    }
    select() { this.focus(); }
    remove() {
      this.connected = false;
      if (doc.activeElement === this) doc.activeElement = doc.body;
    }
  }
  const body = new El('body');
  const doc = {
    body,
    activeElement: body,
    copied: [],
    refuse: false,
    createElement: (tag) => new El(tag),
    execCommand(cmd) {
      if (cmd !== 'copy') return false;
      this.copied.push({ text: this.activeElement.value, from: this.activeElement.name });
      return !this.refuse;
    },
  };
  body.append = () => {};
  globalThis.document = doc;
  globalThis.HTMLElement = El;
  return { doc, el: (name) => new El(name) };
}

// navigator.clipboard as the test sets it: none, or a writeText the test settles.
function clipboard(value) {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: value } });
}
function slowClipboard() {
  let settle;
  clipboard({ writeText: () => new Promise((ok, no) => { settle = { ok, no }; }) });
  return () => settle;
}

test('no clipboard API: the copy command copies, and the focus is back on Copy before the answer', async () => {
  const { doc, el } = page();
  const copy = el('Copy');
  copy.focus();
  clipboard(undefined);
  const answer = copyText('npm run host');
  // The fallback ran in the same task as the press: no await came between, so nothing else could move the focus.
  assert.equal(doc.activeElement, copy);
  assert.equal(await answer, true);
  assert.deepEqual(doc.copied, [{ text: 'npm run host', from: 'textarea' }]);
  assert.equal(doc.activeElement, copy);
});

test('a copy command that refuses still hands the focus back, and answers false', async () => {
  const { doc, el } = page();
  const share = el('Share');
  share.focus();
  clipboard(undefined);
  doc.refuse = true;
  assert.equal(await copyText('text', '<p>text</p>'), false);
  assert.equal(doc.activeElement, share, 'Share keeps the focus (before: it fell to the page)');
});

test('(e) the clipboard refuses late, after the person moved to Prompt: the fallback copies and Prompt keeps the focus', async () => {
  const { doc, el } = page();
  const copy = el('Copy');
  const prompt = el('Prompt');
  copy.focus();
  const settle = slowClipboard();
  const answer = copyText('npm run host');
  prompt.focus(); // Tab, or a click into the composer, while the clipboard is asking
  settle().no(new DOMException('Document is not focused.', 'NotAllowedError'));
  assert.equal(await answer, true);
  assert.deepEqual(doc.copied, [{ text: 'npm run host', from: 'textarea' }]);
  assert.equal(doc.activeElement, prompt);
  assert.equal(copy.focusCalls, 1, 'Copy was focused once, by the press, never again');
});

test('(e) the clipboard says yes late, after the person moved on: nothing moves the focus', async () => {
  const { doc, el } = page();
  const copy = el('Copy');
  const field = el('Bot name');
  copy.focus();
  const settle = slowClipboard();
  const answer = copyText('reply');
  field.focus();
  settle().ok();
  assert.equal(await answer, true);
  assert.equal(doc.activeElement, field);
  assert.deepEqual(doc.copied, []);
});

test('(c) a blur handler that removes what had the focus: the fallback does not focus the removed element', async () => {
  const { doc, el } = page();
  const item = el('Copy link to this bot');
  item.onBlur = () => item.remove(); // a menu that closes when its row loses the focus
  item.focus();
  clipboard(undefined);
  assert.equal(await copyText('https://example.test/?bot=b'), true);
  assert.equal(item.focusCalls, 1, 'focused by the press only; the removed row is not focused again');
  assert.equal(doc.activeElement, doc.body);
});

test('(e) useCopy moves no focus after its await: the fallback hands it back, so a late answer cannot take it', () => {
  // useCopy (a React hook) is read as source: a .focus( in it is a focus move after `await copyText`.
  const src = readFileSync(new URL('../app/src/components/overlays/copied.ts', import.meta.url), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.match(code, /await copyText\(/);
  assert.doesNotMatch(code, /\.focus\(/, 'useCopy must not move the focus after the clipboard answers');
  assert.match(code, /from '..\/..\/chat\/copy-text'/);
});
