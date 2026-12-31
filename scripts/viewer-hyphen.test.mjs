// A hyphen typed first in the viewer's empty Prompt stays there while the picture fits; zoomed in, the same key zooms out. The real Viewer.tsx and
// Composer.tsx, with no browser (lib/viewer-page.mjs). What a browser does with a key nobody stopped is stood in for by `press`: the sign lands in Prompt.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reset} from './lib/tabs.mjs';
import {person} from './lib/viewer-page.mjs';

const WIDE = 800, HIGH = 600, ROOM = 34; // the stage, and the room it keeps for the name
globalThis.getComputedStyle ??= () => ({getPropertyValue: () => `${ROOM}px`});

/** The viewer open at one picture of this size, with the focus in its Prompt. */
async function opened(f, {size = [64, 64], loaded = true} = {}) {
  reset();
  const me = await person();
  try {
    await me.look(['north']);
    const {t} = me, [w, h] = size, fitted = w * Math.min(1, WIDE / w, (HIGH - ROOM) / h);
    const find = (want) => t.root.out.find((x) => x.in.includes('Viewer') && want(x));
    const stage = () => find((x) => x.props?.className?.startsWith('viewer-stage'));
    const drawn = () => find((x) => x.type === 'img' && x.props.role === 'button');
    const box = find((x) => x.props?.className === 'prompt').node;
    const width = () => drawn().props.style?.width ?? (stage().props.className.includes(' zoomed') ? w : fitted);
    const rect = (wide, high) => ({x: 0, y: 0, width: wide, height: high});
    const img = {
      complete: loaded, naturalWidth: loaded ? w : 0, naturalHeight: loaded ? h : 0, parentElement: stage().node,
      getAttribute: () => drawn().props.src, getBoundingClientRect: () => rect(width(), (width() * h) / w),
    };
    Object.assign(stage().node, {
      clientWidth: WIDE, clientHeight: HIGH, scrollLeft: 0, scrollTop: 0,
      querySelector: (s) => (s === 'img' ? img : null), getBoundingClientRect: () => rect(WIDE, HIGH),
    });
    box.closest = (s) => (s === '.prompt' ? box : null);
    t.doc.activeElement = box;
    await f({
      me, t, fitted,
      /** One key: was it stopped? If not, and Prompt has the focus, its sign is typed there. */
      async press(key) {
        let stopped = false;
        t.fire('keydown', {key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, isComposing: false, get defaultPrevented() { return stopped; }, preventDefault() { stopped = true; }});
        if (!stopped && t.doc.activeElement === box) await me.ask(me.viewer.text + key);
        await me.rest(0);
        return stopped;
      },
      async click() { drawn().props.onClick({detail: 0}); await me.rest(0); },
      /** What a person sees: how wide the picture is, the pill over it, and the words in Prompt. */
      seen: () => ({width: width(), pill: find((x) => x.props?.className === 'viewer-zoom')?.props.children ?? null, words: me.viewer.text}),
    });
  } finally { me.gone(); reset(); }
}

for (const [what, how] of [['a picture that fits', {}], ['a picture that is not loaded', {loaded: false}]]) {
  test(`a hyphen typed first under ${what} stays in Prompt`, () => opened(async ({press, seen}) => {
    assert.deepEqual(seen(), {width: 64, pill: null, words: ''});
    assert.equal(await press('-'), false, 'the key is left to Prompt');
    assert.deepEqual(seen(), {width: 64, pill: null, words: '-'});
  }, how));
}

test('control: + then - goes back to fitted, and Prompt is empty', () => opened(async ({press, seen}) => {
  assert.equal(await press('+'), true);
  assert.deepEqual(seen(), {width: 80, pill: '125%', words: ''});
  assert.equal(await press('-'), true);
  assert.deepEqual(seen(), {width: 64, pill: '100%', words: ''});
}));

test('control: - on a picture pressed to its own size zooms out', () => opened(async ({press, click, seen, fitted}) => {
  assert.equal(fitted, 800);
  await click();
  assert.deepEqual(seen(), {width: 3000, pill: null, words: ''});
  assert.equal(await press('-'), true);
  assert.deepEqual(seen(), {width: 2800, pill: '350%', words: ''});
}, {size: [3000, 2000]}));

test('control: + and 0 zoom from the empty Prompt', () => opened(async ({press, seen}) => {
  assert.equal(await press('0'), true);
  assert.deepEqual(seen(), {width: 64, pill: '100%', words: ''});
  assert.equal(await press('+'), true);
  assert.equal(await press('+'), true);
  assert.deepEqual(seen(), {width: 96, pill: '150%', words: ''});
  assert.equal(await press('0'), true);
  assert.deepEqual(seen(), {width: 64, pill: '100%', words: ''});
}));

test('control: - with the focus outside Prompt is taken', () => opened(async ({t, press, seen}) => {
  t.doc.activeElement = null;
  assert.equal(await press('-'), true);
  assert.deepEqual(seen(), {width: 64, pill: '100%', words: ''});
}));

test('control: - in a Prompt with words is typed there', () => opened(async ({me, press, seen}) => {
  await me.ask('words');
  assert.equal(await press('-'), false);
  assert.deepEqual(seen(), {width: 64, pill: null, words: 'words-'});
}));
