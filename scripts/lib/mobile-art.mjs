// Where oracle-get-mobile (Grok Bot 1.3.0) draws a picture in Get Grok Bot for mobile: the app's mark
// (svg 336 in its 50 slot, span 333, 24 down the body) and the QR code (svg 339, role img, 200 square
// 12 inside its 224 white frame, div 338). O2 keeps the pictures out: GetMobile.tsx draws a plain
// square at each box (Art), and check.mjs holds those boxes to the capture: left, top and size from
// the body's and the frame's outer edge, to 0.1.
const r1 = (v) => Math.round(v * 10) / 10;
const inside = (els, e, a) => { for (let p = e.parent; p !== undefined; p = els[p].parent) if (p === a.i) return true; return false; };
const offset = (art, holder) => [r1(art.box[0] - holder.box[0]), r1(art.box[1] - holder.box[1]), art.box[2], art.box[3]];

/** The captured boxes: { mark, code }, each [left, top, width, height] or null when the capture has none. */
export function capturedMobileArt(state) {
  const els = state.elements;
  const dialog = els.find((e) => e.role === 'dialog' && e.label === 'Grok Bot on your phone');
  if (!dialog) return { mark: null, code: null };
  const body = els.find((e) => e.parent === dialog.i && e.tag === 'div' && els.some((x) => x.tag === 'h2' && x.parent === e.i));
  const inBody = (e) => !!body && inside(els, e, body);
  // The mark: the body's svg that is no image of its own (the code is role img) and no button's,
  // held in the body's first child (its slot).
  const markSvg = els.find((e) => e.tag === 'svg' && e.role !== 'img' && inBody(e) && !els.some((b) => b.tag === 'button' && inside(els, e, b)));
  const slot = markSvg && els.find((e) => e.parent === body.i && (e === markSvg || inside(els, markSvg, e)));
  const codeSvg = els.find((e) => e.tag === 'svg' && e.role === 'img' && inBody(e));
  const frame = codeSvg && els[codeSvg.parent];
  return {
    mark: slot ? offset(slot, body) : null,
    code: codeSvg && frame ? offset(codeSvg, frame) : null,
  };
}

/** The same, as GetMobile.tsx gives them: `const markArt = [left, top, size]`, `const codeArt = [...]`
 *  (Art's box: a square when no height is given). */
export function sourceMobileArt(src) {
  const one = (name) => {
    const m = src.match(new RegExp(`const ${name}(?::[^=]+)? = \\[([-\\d., ]+)\\]`));
    if (!m) return null;
    const v = m[1].split(',').map((x) => Number(x.trim()));
    return v.length === 3 ? [...v, v[2]] : v;
  };
  return { mark: one('markArt'), code: one('codeArt') };
}
