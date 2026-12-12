// Where oracle-settings (Grok Bot 1.3.0) draws a picture on General: the promo's art (img 372, a
// picture far larger than its 250 x 127 frame, which cuts it), the four logos on it (img 375, 377,
// 382, 386, each in a 32 slot) and the owner's profile photo (img 398, in its 44 disc). O2 keeps the
// pictures out: Settings.tsx draws a plain square at each box (Art), and check.mjs holds those boxes
// to the capture: left, top, width and height from the frame's, slot's or disc's outer edge, to 0.1.
// It also holds the promo copy's length (p 368, kept as a length only) to Settings.tsx's PROMO_LEN.
import { capturedDescs } from './settings-descs.mjs';

const r1 = (v) => Math.round(v * 10) / 10;
const kids = (els, e) => els.filter((x) => x.parent === e.i);
const inside = (els, e, a) => { for (let p = e.parent; p !== undefined; p = els[p].parent) if (p === a.i) return true; return false; };
const offset = (art, frame) => [r1(art.box[0] - frame.box[0]), r1(art.box[1] - frame.box[1]), art.box[2], art.box[3]];
// The largest img inside a box (a slot can hold a small badge img beside its logo: img 384).
const picture = (els, e) => els.filter((x) => x.tag === 'img' && inside(els, x, e)).sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3])[0];

/** The captured boxes: { promo, logos: box[], photo, promoLen }. A box is null when the capture has none. */
export function capturedSettingsArt(state) {
  const els = state.elements;
  const frame = els.find((e) => e.tag === 'div' && e.box[2] === 250 && e.box[3] === 127 && kids(els, e).some((k) => k.tag === 'img'));
  const promoImg = frame && kids(els, frame).find((k) => k.tag === 'img');
  const row = frame && kids(els, frame).find((k) => k.tag === 'div');
  const logos = row ? kids(els, row).map((slot) => { const img = picture(els, slot); return img ? offset(img, slot) : null; }) : [];
  const button = els.find((e) => e.tag === 'button' && e.label === 'Change profile photo');
  const disc = button && kids(els, button)[0];
  const photo = disc && picture(els, disc);
  return {
    promo: promoImg ? offset(promoImg, frame) : null,
    logos,
    photo: photo ? offset(photo, disc) : null,
    promoLen: capturedDescs(state).get('Unlock the ultimate AI subscription') ?? null,
  };
}

/** The same, as Settings.tsx gives them: `const promoArt = [...]`, `promoLogos = [[...], ...]`, `photoArt = [...]`, `PROMO_LEN = n`. */
export function sourceSettingsArt(src) {
  const nums = (s) => (s ? s.split(',').map((v) => Number(v.trim())) : null);
  const one = (name) => nums(src.match(new RegExp(`const ${name}(?::[^=]+)? = \\[([-\\d., ]+)\\]`))?.[1]);
  const block = src.match(/const promoLogos(?::[^=]+)? = \[([\s\S]*?)\]\n/)?.[1] ?? '';
  return {
    promo: one('promoArt'),
    logos: [...block.matchAll(/\[([-\d., ]+)\]/g)].map((m) => nums(m[1])),
    photo: one('photoArt'),
    promoLen: Number(src.match(/const PROMO_LEN = (\d+)/)?.[1] ?? NaN),
  };
}
