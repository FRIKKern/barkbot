// Where oracle-connect-apps (Grok Bot 1.3.0) draws a logo: an img (or svg) in an app's 40 pt tile
// under its Open button, and in each of Your plugins' four 18 pt avatars. O2 keeps the logos out;
// ConnectApps.tsx draws a plain square at the same box (Art), from the boxes in overlays/data.ts.
// check.mjs holds those boxes to the capture: each is left, top, width and height from the tile's
// outer edge, to the capture's 0.1.
const r1 = (v) => Math.round(v * 10) / 10;
const kids = (els, e) => els.filter((x) => x.parent === e.i);
const offset = (art, tile) => [r1(art.box[0] - tile.box[0]), r1(art.box[1] - tile.box[1]), art.box[2], art.box[3]];

/** The captured logo boxes: { apps: Map<name, box>, avatars: box[] }. */
export function capturedArt(state) {
  const els = state.elements;
  const apps = new Map();
  for (const b of els.filter((e) => e.tag === 'button' && /^Open /.test(e.label ?? ''))) {
    const tile = kids(els, b).find((e) => e.tag === 'span' && e.box[2] === 40 && e.box[3] === 40);
    const art = tile && kids(els, tile).find((e) => e.tag === 'img' || e.tag === 'svg');
    if (art) apps.set(b.label.slice(5), offset(art, tile));
  }
  const plugins = els.find((e) => e.tag === 'button' && e.label === 'Your plugins');
  const rings = plugins ? els.filter((e) => e.tag === 'span' && e.box[2] === 20 && e.box[3] === 20 && within(els, e, plugins)) : [];
  const avatars = rings.map((ring) => {
    const tile = kids(els, ring).find((e) => e.box[2] === 18 && e.box[3] === 18);
    const art = tile && kids(els, tile).find((e) => e.tag === 'img' || e.tag === 'svg');
    return art ? offset(art, tile) : null;
  });
  return { apps, avatars };
}
function within(els, e, a) {
  for (let p = e.parent; p !== undefined; p = els[p].parent) if (p === a.i) return true;
  return false;
}

/** The boxes in overlays/data.ts: each app's `art: [left, top, size]` (a square) and each plugin avatar's `art: [left, top, width, height]`. */
export function sourceArt(src) {
  const num = (s) => s.split(',').map(Number);
  const apps = new Map([...src.matchAll(/\{name: '([^']+)'[^}\n]*?\bart: \[([-\d., ]+)\]/g)].map((m) => {
    const [l, t, s] = num(m[2]);
    return [m[1], [l, t, s, s]];
  }));
  const block = src.match(/export const pluginAvatars[^=]*= \[([\s\S]*?)\n\]/)?.[1] ?? '';
  const avatars = [...block.matchAll(/\bart: \[([-\d., ]+)\]/g)].map((m) => num(m[1]));
  return { apps, avatars };
}
