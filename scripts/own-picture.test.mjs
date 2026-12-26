// The person's own picture: what may be kept (app/src/chat/me-rules.ts), how a chosen file is made small (own-picture.ts, with a
// stand-in for the browser's img and canvas), and that the last choice is the one that stands. No browser, no Barkpark.
// Made-up pictures only. That a real browser turns a photo, draws an SVG and refuses what is none: lib/settings-own-picture.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NAME_MAX, NO_ME, PICTURE_MAX, mayKeep, meSaver, meWords, readMe } from '../app/src/chat/me-rules.ts';
import { NOT_A_PICTURE, TOO_LARGE, best, middle, ownPicture } from '../app/src/chat/own-picture.ts';

const HEAD = 'data:image/jpeg;base64,/9j/';
const picture = (length) => HEAD + 'A'.repeat(length - HEAD.length);
const FITS = PICTURE_MAX - ((PICTURE_MAX - (HEAD.length - 4)) % 4); // the longest whole base64

test('a picture is a small JPEG and nothing else', () => {
  for (const ok of ['', `${HEAD}2Q==`, `${HEAD}ab+/`, picture(FITS)]) assert.ok(mayKeep('picture', ok), ok.slice(0, 40));
  for (const odd of [
    picture(FITS + 4), HEAD.slice(0, -4), `${HEAD}abc`, `${HEAD}2Q==\n`, `${HEAD}2Q="`, `${HEAD}2Q==2Q==`, ` ${HEAD}2Q==`,
    'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,PHN2Zz4=', 'data:image/png;base64,iVBORw==', 'https://made.up/a.jpg', 'javascript:0', 7, null, undefined, {},
  ]) assert.equal(mayKeep('picture', odd), false, String(odd).slice(0, 40));
});

test('the longest name and the largest picture fit together under one key of 16,384 bytes', () => {
  for (const letter of ['x', 'س', '李']) assert.ok(Buffer.byteLength(JSON.stringify({ name: letter.repeat(NAME_MAX), picture: picture(FITS) })) < 16_384);
  assert.ok(FITS + NAME_MAX * 6 + 100 < 16_384, 'and with every letter written as \\u0000');
});

test('what the store holds is read field by field: a picture that is none takes no name with it', () => {
  assert.deepEqual(readMe({ name: 'Ada Test', picture: `${HEAD}2Q==` }), { name: 'Ada Test', picture: `${HEAD}2Q==` });
  assert.deepEqual(readMe({ name: 'Ada Test', picture: 'https://made.up/a.jpg' }), { name: 'Ada Test', picture: '' });
  assert.deepEqual(readMe({ picture: 7 }), NO_ME);
});

test('the line of a failed save holds nothing of the picture', () => {
  assert.equal(meWords('picture', picture(100), 'no answer'), 'Your picture may not be saved: no answer');
  assert.equal(meWords('picture', '', 'no answer'), 'Your picture may not be removed: no answer');
});

test('the best that fits is kept: a large side first, then a coarser one, then a smaller; when none fits, none', () => {
  const asked = [];
  const made = best((side, quality) => { asked.push([side, quality]); return 'x'.repeat(side > 96 ? PICTURE_MAX + 1 : quality > 0.8 ? PICTURE_MAX + 1 : PICTURE_MAX); });
  assert.deepEqual([made?.length, asked], [PICTURE_MAX, [[132, 0.9], [132, 0.75], [132, 0.5], [96, 0.9], [96, 0.75]]]);
  assert.equal(best(() => 'x'.repeat(PICTURE_MAX + 1)), null);
});

test('the middle square is what is seen, of a wide picture, a tall one and a very thin one', () => {
  assert.deepEqual(middle(400, 200, 100), [-50, 0, 200, 100]);
  assert.deepEqual(middle(200, 400, 100), [0, -50, 100, 200]);
  assert.deepEqual(middle(50, 50, 100), [0, 0, 100, 100]);
  assert.deepEqual(middle(10_000, 10, 100), [-49_950, 0, 100_000, 100]);
});

/** The browser, made up: a picture of `w` by `h` that opens or not, and what was drawn. */
function browser(t, { w = 264, h = 132, opens = true, seen = true, throws = false } = {}) {
  const did = { drawn: [], under: [], let: 0 };
  class Img {
    naturalWidth = w; naturalHeight = h;
    set src(_) { queueMicrotask(() => (opens ? this.onload() : this.onerror())); }
  }
  const ctx = {
    globalCompositeOperation: 'source-over',
    drawImage(_, ...at) { if (throws) throw new Error('made up'); did.drawn.push(at); },
    getImageData: () => ({ data: Uint8ClampedArray.of(9, 9, 9, seen ? 1 : 0) }),
    fillRect(...at) { did.under.push([this.globalCompositeOperation, this.fillStyle, ...at]); },
  };
  const page = { Image: Img, document: { createElement: () => ({ getContext: () => ctx, toDataURL: (type, q) => (did.asked = [type, q], `${HEAD}2Q==`) }) } };
  for (const [name, value] of Object.entries(page)) {
    globalThis[name] = value;
    t.after(() => delete globalThis[name]);
  }
  t.mock.method(URL, 'createObjectURL', () => 'blob:made-up');
  t.mock.method(URL, 'revokeObjectURL', () => void did.let++);
  return did;
}
const file = new Blob(['made up']);

test('a picture is drawn by its middle, white goes under what is see-through, and the file is let go of', async (t) => {
  const did = browser(t);
  assert.deepEqual(await ownPicture(file), { picture: `${HEAD}2Q==` });
  assert.deepEqual(did, { drawn: [[-66, 0, 264, 132]], under: [['destination-over', '#fff', 0, 0, 132, 132]], let: 1, asked: ['image/jpeg', 0.9] });
});

for (const [what, how, why] of [
  ['a file that does not open as a picture', { opens: false }, NOT_A_PICTURE],
  ['one with no size', { w: 0 }, NOT_A_PICTURE],
  ['one with nothing to see in it', { seen: false }, NOT_A_PICTURE],
  ['one the browser will not draw', { throws: true }, NOT_A_PICTURE],
  ['one of more than 120 million points', { w: 12_001, h: 10_000 }, TOO_LARGE],
]) test(`${what} is refused in words, and let go of`, async (t) => {
  const did = browser(t, how);
  assert.deepEqual([await ownPicture(file), did.let], [{ why }, 1]);
});

test('a file over 50 MB is refused before it is opened', async (t) => {
  const did = browser(t);
  assert.deepEqual([await ownPicture({ size: 50 * 1024 * 1024 + 1 }), did.let, did.drawn], [{ why: TOO_LARGE }, 0, []]);
});

test('nothing here writes to a log', () => {
  for (const f of ['own-picture.ts', 'svg-picture.ts', 'me-rules.ts', 'useMe.ts']) assert.doesNotMatch(readFileSync(new URL(`../app/src/chat/${f}`, import.meta.url), 'utf8'), /console\./, f);
});

/** A window whose saves, reads and drawings are answered by the test. */
function window_(more = {}) {
  const w = { saves: [], reads: [], files: [], now: { ...NO_ME, picture: 'old', lines: {}, said: '', ...more } };
  const held = (list, more) => new Promise((ok, no) => list.push({ ...more, ok, no: (m) => no(new Error(m)) }));
  w.saver = meSaver(w.now, { save: (field, value) => held(w.saves, { field, value }), read: () => held(w.reads), show: (now) => (w.now = now), tell() {} });
  w.choose = () => void w.saver.choose(() => held(w.files));
  return w;
}
const settle = () => new Promise((r) => setImmediate(r));

test('a chosen picture is shown when it is ready, saved, and said', async () => {
  const w = window_();
  w.choose();
  assert.equal(w.now.picture, 'old', 'the one before stands till then');
  w.files[0].ok({ picture: 'new' }); await settle();
  assert.deepEqual([w.now.picture, w.saves.map((s) => [s.field, s.value])], ['new', [['picture', 'new']]]);
  w.saves[0].ok(); await settle();
  assert.equal(w.now.said, 'Your picture is saved');
});

test('of two files the last chosen stands, though the first is ready last', async () => {
  const w = window_();
  w.choose(); w.choose();
  w.files[1].ok({ picture: 'second' }); await settle();
  w.files[0].ok({ picture: 'first' }); await settle();
  assert.deepEqual([w.now.picture, w.saves.map((s) => s.value)], ['second', ['second']]);
});

test('Remove while a file is made ready: it is removed, and the file does not come back', async () => {
  const w = window_();
  w.choose(); void w.saver.remove();
  w.files[0].ok({ picture: 'late' }); await settle();
  assert.deepEqual([w.now.picture, w.saves.map((s) => s.value)], ['', ['']]);
});

test('a refused file says why, saves nothing, keeps the picture and is no failed save; the next choice takes the line away', async () => {
  const w = window_();
  w.choose(); w.files[0].ok({ why: 'made up' }); await settle();
  assert.deepEqual([w.now.picture, w.now.refused, w.now.lines, w.saves.length], ['old', 'made up', {}, 0]);
  w.choose();
  assert.equal(w.now.refused, undefined);
  w.files[1].ok({ why: 'made up' }); await settle();
  w.saver.forget();
  assert.equal(w.now.refused, undefined, 'Settings was left');
});

test('a refused file leaves Try again to a picture that was not saved', async () => {
  const w = window_();
  w.choose(); w.files[0].ok({ picture: 'new' }); await settle(); w.saves[0].no('no answer'); await settle();
  w.choose(); w.files[1].ok({ why: 'made up' }); await settle();
  assert.deepEqual([w.now.picture, w.now.lines.picture?.again, w.now.refused], ['new', true, 'made up']);
  void w.saver.again('picture');
  assert.deepEqual(w.saves.map((s) => s.value), ['new', 'new']);
});

test('a picture and a name on their way together do not hold each other up, and another window takes neither away', async () => {
  const w = window_();
  void w.saver.save('name', 'Ada Test');
  w.choose(); w.files[0].ok({ picture: 'new' }); await settle();
  void w.saver.hear(); w.reads[0].ok({ name: 'Theirs', picture: 'theirs' }); await settle();
  assert.deepEqual([w.now.name, w.now.picture], ['Ada Test', 'new']);
  w.saves[1].no('no answer'); await settle();
  assert.deepEqual([w.now.lines.name, w.now.lines.picture?.text], [undefined, 'Your picture may not be saved: no answer']);
});
