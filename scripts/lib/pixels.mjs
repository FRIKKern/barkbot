// A screenshot's pixels, for a rule that holds what is drawn (interactions.mjs): the recordings of the real app are
// pictures, so ours is read the same way, whatever draws it (a ground, a gradient, a filter, an overlay).
import { inflateSync } from 'node:zlib';

/** An 8-bit RGB or RGBA PNG (Chrome's screenshots) as { width, height, at(x, y) -> [r, g, b] }. */
export function decode(png) {
  const b = Buffer.isBuffer(png) ? png : Buffer.from(png, 'base64');
  const idat = [];
  let width = 0, height = 0, step = 0;
  for (let i = 8; i < b.length;) {
    const len = b.readUInt32BE(i), type = b.toString('latin1', i + 4, i + 8), data = b.subarray(i + 8, i + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      step = data[8] === 8 && data[12] === 0 ? { 2: 3, 6: 4 }[data[9]] : 0;
      if (!step) throw new Error('a screenshot that is no plain 8-bit RGB or RGBA PNG');
    }
    if (type === 'IDAT') idat.push(data);
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), line = width * step, px = Buffer.alloc(line * height);
  for (let y = 0, p = 0; y < height; y++) {
    const filter = raw[p++], o = y * line;
    for (let x = 0; x < line; x++) {
      const a = x >= step ? px[o + x - step] : 0, up = y ? px[o + x - line] : 0, c = x >= step && y ? px[o + x - line - step] : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      const guess = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][filter];
      px[o + x] = raw[p++] + guess;
    }
  }
  return { width, height, at: (x, y) => [...px.subarray(y * line + x * step, y * line + x * step + 3)] };
}
const all = (img) => Array.from({ length: img.width * img.height }, (_, i) => img.at(i % img.width, Math.floor(i / img.width)));
const most = (list) => { const n = new Map(); for (const c of list) n.set(c.join(), (n.get(c.join()) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number); };
const sum = (c) => c[0] + c[1] + c[2];

/** The ground: the most common colour in the picture. */
export const ground = (img) => most(all(img));
/** The ink of light words on a dark ground: the brightest colour in the picture. */
export const brightest = (img) => all(img).reduce((a, b) => (sum(b) > sum(a) ? b : a));
/** An upright line on a ground: the brightest column's colour, and how many columns have it. */
export function line(img) {
  const columns = Array.from({ length: img.width }, (_, x) => most(Array.from({ length: img.height }, (_, y) => img.at(x, y))));
  const colour = columns.reduce((a, b) => (sum(b) > sum(a) ? b : a));
  return { colour, columns: columns.filter((c) => c.every((v, i) => Math.abs(v - colour[i]) <= 3)).length };
}
/** Where two pictures of one place differ: the box of it [x0, y0, x1, y1] in pixels, and the pixel that differs most, on both sides. For a red line to
 *  say what it saw. */
export function changed(a, b) {
  const box = [Infinity, Infinity, -1, -1]; let most = 0, seen = null;
  for (let y = 0; y < Math.min(a.height, b.height); y++) for (let x = 0; x < Math.min(a.width, b.width); x++) {
    const p = a.at(x, y), q = b.at(x, y), by = Math.max(...p.map((v, k) => Math.abs(v - q[k])));
    if (by <= 2) continue;
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    if (by > most) { most = by; seen = { at: [x, y], was: p, now: q }; }
  }
  return seen && { of: [a.width, a.height], box, most: seen };
}
/** How many pixels two pictures of one place differ in. */
export function differ(a, b) {
  if (a.width !== b.width || a.height !== b.height) return Infinity;
  const other = all(b);
  return all(a).filter((c, i) => c.some((v, k) => Math.abs(v - other[i][k]) > 2)).length;
}
