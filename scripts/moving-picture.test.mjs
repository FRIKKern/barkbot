// A picture that moves is never redrawn smaller (app/src/chat/shrink.ts): drawn, only its first picture would be left. A still one
// still is. The files are built here, chunk by chunk; the browser's drawing is stood in for. Node only: no browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crc32} from 'node:zlib';
import {shrink} from '../app/src/chat/shrink.ts';

const MAX = 3_000_000;
// What fills a file: the letters a search of the whole file would take for movement.
const LETTERS = Buffer.alloc(3_200_000, 'acTLANIMVP8X\x02\x02\x02\x02');
const number = (n, how) => { const b = Buffer.alloc(4); b[how](n); return b; };
const be = (n) => number(n, 'writeUInt32BE'), le = (n) => number(n, 'writeUInt32LE');

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const chunk = (kind, data = Buffer.alloc(0)) => { const body = Buffer.concat([Buffer.from(kind), data]); return Buffer.concat([be(data.length), body, be(crc32(body))]); };
const IHDR = chunk('IHDR', Buffer.concat([be(100), be(80), Buffer.from([8, 6, 0, 0, 0])]));
const acTL = chunk('acTL', Buffer.concat([be(2), be(0)])); // two pictures, for ever
const png = (...chunks) => Buffer.concat([SIGNATURE, IHDR, ...chunks, chunk('IEND')]);

const part = (kind, data = Buffer.alloc(0)) => Buffer.concat([Buffer.from(kind), le(data.length), data, Buffer.alloc(data.length % 2)]); // made even
const VP8X = (flags) => part('VP8X', Buffer.from([flags, 0, 0, 0, 99, 0, 0, 79, 0, 0]));
const riff = (kind, ...parts) => { const body = Buffer.concat([Buffer.from(kind), ...parts]); return Buffer.concat([Buffer.from('RIFF'), le(body.length), body]); };
const webp = (...parts) => riff('WEBP', ...parts);
// VP8X flags: colour profile 0x20, alpha 0x10, EXIF 0x08, XMP 0x04, animation 0x02.
const EXTRAS = 0x20 | 0x10 | 0x08 | 0x04, MOVES = 0x02;

/** The file, how much of it is asked for, and how many times. */
function file(type, bytes) {
  const f = new File([bytes], `a.${type}`, {type: `image/${type}`}), {slice} = f;
  f.asked = f.reads = f.largest = 0;
  const read = (size) => { f.reads++; f.asked += size; f.largest = Math.max(f.largest, size); };
  f.slice = (from = 0, to = f.size) => {
    const piece = slice.call(f, from, to);
    read(Math.max(to - from, piece.size)); // A negative end counts from the end of the file.
    return piece;
  };
  for (const how of ['arrayBuffer', 'bytes', 'stream', 'text']) { const whole = f[how]; f[how] = () => { read(f.size); return whole.call(f); }; }
  return f;
}
const WINDOW = 65_536, WINDOWS = 64; // the most that is read at a time, and the most times
/** Little of `f` was read: in a file with few chunks, a few windows at most. */
const little = (f, most = 4) => {
  assert.ok(f.reads > 0 && f.asked > 0, 'some bytes were read');
  assert.ok(f.largest <= WINDOW, `at most ${WINDOW} bytes per read: largest was ${f.largest}`);
  assert.ok(f.reads <= most && f.asked <= most * WINDOW, `at most ${most} windows are read: ${f.asked} bytes in ${f.reads}`);
};
/** The browser's drawing: gives back which files were drawn. */
function drawing(t) {
  const was = {createImageBitmap: globalThis.createImageBitmap, OffscreenCanvas: globalThis.OffscreenCanvas}, drawn = [];
  t.after(() => Object.assign(globalThis, was));
  globalThis.createImageBitmap = async (f) => { drawn.push(f); return {width: 100, height: 80, close() {}}; };
  globalThis.OffscreenCanvas = class { getContext() { return {drawImage() {}}; } async convertToBlob({type}) { return new Blob(['small'], {type}); } };
  return drawn;
}
/** `f` is drawn, once, and comes back smaller under its own name. */
async function madeSmaller(f, drawn) {
  const before = drawn.length, small = await shrink(f, MAX);
  assert.ok(small, 'made smaller');
  assert.deepEqual([small.name, small.type, await small.text()], [f.name, f.type, 'small']);
  assert.deepEqual(drawn.slice(before), [f], 'drawn once');
}

// 3 MB of chunks with nothing in them, 12 bytes each in a PNG and 8 in a WebP.
const EMPTY = Buffer.alloc(3_000_000, chunk('tEXt')), UNKNOWN = Buffer.alloc(3_000_000, part('note'));
// Metadata may stand out of order (RFC 9649, 2.7). An odd length, and the letters and the flag in its data.
const EXIF = part('EXIF', Buffer.concat([VP8X(MOVES), Buffer.from('odd')]));

// Each beside the same picture with nothing in it that moves.
for (const [what, type, moving, still, most] of [
  ['a WebP that moves', 'webp', webp(VP8X(MOVES), part('ANIM', Buffer.alloc(6)), part('ANMF', LETTERS)), webp(VP8X(0), part('VP8 ', LETTERS))],
  ['a WebP that moves, with alpha, a colour profile, EXIF and XMP', 'webp', webp(VP8X(EXTRAS | MOVES), part('ICCP', LETTERS)), webp(VP8X(EXTRAS), part('ICCP', LETTERS))],
  ['a PNG that moves', 'png', png(acTL, chunk('IDAT', LETTERS)), png(chunk('IDAT', LETTERS))],
  ['a PNG that moves, said after a long colour profile', 'png', png(chunk('iCCP', LETTERS), acTL, chunk('IDAT')), png(chunk('iCCP', LETTERS), chunk('IDAT'))],
  ['a WebP that moves, with its metadata first', 'webp', webp(EXIF, VP8X(MOVES), part('ANMF', LETTERS)), webp(EXIF, VP8X(0), part('VP8 ', LETTERS))],
  ['a WebP that moves, said after very many short chunks', 'webp', webp(UNKNOWN, VP8X(MOVES), part('ANMF', LETTERS)), webp(UNKNOWN, VP8X(0), part('VP8 ', LETTERS)), WINDOWS],
  ['a PNG that moves, said after very many short chunks', 'png', png(EMPTY, acTL, chunk('IDAT', LETTERS)), png(EMPTY, chunk('IDAT', LETTERS)), WINDOWS],
  ['a PNG marked as moving, with one picture in it', 'png', png(chunk('acTL', Buffer.concat([be(1), be(0)])), chunk('IDAT', LETTERS)), png(chunk('IDAT', LETTERS))],
]) test(`${what} is not made smaller; the same one standing still is`, async (t) => {
  const drawn = drawing(t), f = file(type, moving), other = file(type, still);
  assert.ok(f.size > MAX && other.size > MAX);
  await madeSmaller(other, drawn);
  assert.equal(await shrink(f, MAX), null, 'refused, never turned into its first picture');
  assert.deepEqual(drawn, [other], 'and not drawn');
  assert.ok(f.reads > 0, 'known by what is in it');
  little(f, most); little(other, most);
});

for (const [what, type, bytes] of [
  ['a WebP of the plain kind, with the flag\'s bit in its picture data', 'webp', webp(part('VP8 ', Buffer.concat([Buffer.from([MOVES]), LETTERS])))],
  ['a WebP of the lossless kind, with the flag\'s bit in its picture data', 'webp', webp(part('VP8L', Buffer.concat([Buffer.from([MOVES]), LETTERS])))],
  ['a PNG with the letters acTL in its text', 'png', png(chunk('tEXt', Buffer.from('Comment\0acTL')), chunk('IDAT', LETTERS))],
  ['a PNG with acTL after its picture data, where it counts for nothing', 'png', png(chunk('IDAT', LETTERS), acTL)],
  ['a JPEG', 'jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), LETTERS])],
]) test(`control: ${what} is made smaller`, async (t) => {
  const drawn = drawing(t), f = file(type, bytes);
  assert.ok(f.size > MAX);
  await madeSmaller(f, drawn);
  little(f);
});

// A mark that is cut short, or not of its right length, is none.
const LONG = chunk('iCCP', LETTERS), MARK = VP8X(MOVES), PHOTO = part('EXIF', LETTERS);
const cut = (bytes, n) => bytes.subarray(0, bytes.length - n);
for (const [what, type, bytes] of [
  ['a WebP that ends right after its flags', 'webp', cut(webp(MARK), 9)],
  ['a WebP that ends one byte before the end of its flags\' chunk', 'webp', cut(webp(MARK), 1)],
  ['a WebP whose flags\' chunk is said to be shorter than it is', 'webp', webp(part('VP8X', cut(MARK.subarray(8), 1)), part('ANMF', LETTERS))],
  ['a WebP whose flags\' chunk is said to be longer than the file', 'webp', webp(Buffer.concat([Buffer.from('VP8X'), le(0xffffffff), MARK.subarray(8)]), part('ANMF', LETTERS))],
  ['a PNG that ends right after the letters acTL', 'png', Buffer.concat([SIGNATURE, IHDR, LONG, cut(acTL, 12)])],
  ['a PNG that ends one byte before the end of its acTL', 'png', Buffer.concat([SIGNATURE, IHDR, LONG, cut(acTL, 1)])],
  ['a PNG whose acTL is shorter than it must be', 'png', png(chunk('acTL', be(2)), chunk('IDAT', LETTERS))],
]) test(`${what} is left to the browser`, async (t) => {
  const f = file(type, bytes);
  await madeSmaller(f, drawing(t));
  little(f);
});

test('a PNG with more before its mark than is ever read is left to the browser, and the reading ends', async (t) => {
  const f = file('png', png(Buffer.alloc(12 * 400_000, chunk('tEXt')), acTL, chunk('IDAT')));
  assert.ok(f.size > (WINDOWS + 1) * WINDOW);
  await madeSmaller(f, drawing(t));
  little(f, WINDOWS);
});

// The mark at every place across the end of the first window. Its still twin shows that nothing fails there: a failed read is a refusal too.
test('a mark that lies across two windows is read whole', async (t) => {
  const drawn = drawing(t);
  for (let at = WINDOW - 24; at <= WINDOW + 2; at++) {
    const text = chunk('tEXt', Buffer.alloc(at - 45, 'x')), exif = part('EXIF', Buffer.alloc((at - 20) & ~1, 'x')); // the mark is even in a WebP
    for (const [type, moving, still] of [
      ['png', png(text, acTL, chunk('IDAT')), png(text, chunk('IDAT', Buffer.alloc(8)))],
      ['webp', webp(exif, VP8X(MOVES)), webp(exif, VP8X(0))],
    ]) {
      assert.equal(moving.indexOf(type === 'png' ? 'acTL' : 'VP8X'), type === 'png' ? at + 4 : at & ~1, 'it stands there');
      await madeSmaller(file(type, still), drawn);
      const before = drawn.length;
      assert.equal(await shrink(file(type, moving), MAX), null, `${type}, at ${at}`);
      assert.equal(drawn.length, before, 'and not drawn');
    }
  }
});

// These are for the browser to draw or not, as before.
for (const [what, type, bytes] of [
  ['a WebP with a chunk with the flag after its own end', 'webp', Buffer.concat([webp(PHOTO), MARK])],
  ['a WebP with the flag after its picture data, where it counts for nothing', 'webp', webp(part('VP8 ', LETTERS), MARK)],
  ['a WebP that ends before its flags', 'webp', webp(VP8X(MOVES)).subarray(0, 20)],
  ['a RIFF file that is not a WebP', 'webp', riff('WAVE', VP8X(MOVES), part('data', LETTERS))],
  ['a PNG that ends inside a chunk\'s head', 'png', Buffer.concat([SIGNATURE, IHDR, acTL.subarray(0, 7)])],
  ['a PNG with a chunk said to be longer than the file', 'png', Buffer.concat([SIGNATURE, IHDR, be(0xffffffff), Buffer.from('tEXt'), acTL, LETTERS])],
  ['a PNG with only zeros after its header, which are not walked through', 'png', Buffer.concat([SIGNATURE, IHDR, Buffer.alloc(3_200_000)])],
]) test(`control: ${what} is left to the browser`, async (t) => {
  const f = file(type, bytes);
  await madeSmaller(f, drawing(t));
  little(f);
});

test('control: a GIF is not made smaller, as before', async (t) => {
  const drawn = drawing(t), f = file('gif', Buffer.concat([Buffer.from('GIF89a'), LETTERS]));
  assert.ok(f.size > MAX);
  assert.equal(await shrink(f, MAX), null);
  assert.deepEqual(drawn, []);
});
