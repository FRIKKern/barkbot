// Offline widths for the hero's strings, read straight from the embedded Geist and Geist Mono (no browser):
// cmap, hmtx, HVAR (the weight axis) and GPOS pair kerning with its variations. It is the fallback for strings
// that scripts/hero/measure-text.mjs (Chrome) has not measured yet, and writes scripts/hero/text-widths-offline.json.
//
//   node scripts/hero/measure-offline.mjs           measure every string the hero needs that Chrome has not
//   node scripts/hero/measure-offline.mjs --check   compare this method with every Chrome-measured width
//
// What it does not do: ligatures. Geist joins ff, fi, fl, tt and arrows; a Geist string with one of those is refused
// here, so the hero's new words avoid them. Geist Mono's cells are all 0.6 em.
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { path } from '../lib/data.mjs';

const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
const u16 = (b, o) => b.readUInt16BE(o), i16 = (b, o) => b.readInt16BE(o), u32 = (b, o) => b.readUInt32BE(o);

// A WOFF2 file's tables: the directory, then one Brotli stream holding them in order.
export function woff2(file) {
  const b = readFileSync(file);
  let p = 12;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const c = b[p++]; v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) return v >>> 0; } throw new Error('bad table length'); };
  const numTables = u16(b, p); p += 8;
  const compressed = u32(b, p); p += 28;
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = b[p++];
    let tag;
    if ((flags & 0x3f) === 0x3f) { tag = b.toString('latin1', p, p + 4); p += 4; } else tag = KNOWN[flags & 0x3f];
    const version = flags >> 6, original = base128(), transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    dir.push({ tag, len: transformed ? base128() : original });
  }
  const data = brotliDecompressSync(b.subarray(p, p + compressed)), t = {};
  let o = 0;
  for (const d of dir) { t[d.tag] = data.subarray(o, o + d.len); o += d.len; }
  return t;
}
export function cmapOf(b) {
  let best = null;
  for (let i = 0; i < u16(b, 2); i++) {
    const pid = u16(b, 4 + i * 8), off = u32(b, 8 + i * 8), fmt = u16(b, off);
    if ((pid === 3 || pid === 0) && (fmt === 12 || (fmt === 4 && best?.fmt !== 12))) best = { fmt, off };
  }
  if (!best) throw new Error('no Unicode cmap');
  const map = new Map(), o = best.off;
  if (best.fmt === 4) {
    const seg = u16(b, o + 6) / 2, end = o + 14, start = end + seg * 2 + 2, delta = start + seg * 2, range = delta + seg * 2;
    for (let s = 0; s < seg; s++) {
      const e = u16(b, end + s * 2), st = u16(b, start + s * 2), d = i16(b, delta + s * 2), ro = u16(b, range + s * 2);
      for (let c = st; c <= e && c < 0xffff; c++) {
        let gid;
        if (!ro) gid = (c + d) & 0xffff; else { const gl = u16(b, range + s * 2 + ro + (c - st) * 2); gid = gl ? (gl + d) & 0xffff : 0; }
        if (gid) map.set(c, gid);
      }
    }
  } else {
    for (let k = 0; k < u32(b, o + 12); k++) { const s = u32(b, o + 16 + k * 12), e = u32(b, o + 20 + k * 12), gid = u32(b, o + 24 + k * 12); for (let c = s; c <= e; c++) map.set(c, gid + c - s); }
  }
  return map;
}
// An ItemVariationStore at o: (outer, inner, normalised coordinates) -> the delta, in font units.
function varStore(b, o) {
  const regOff = o + u32(b, o + 2), nData = u16(b, o + 6), axisCount = u16(b, regOff), regionCount = u16(b, regOff + 2), regions = [];
  for (let r = 0; r < regionCount; r++) {
    const ax = [];
    for (let a = 0; a < axisCount; a++) { const q = regOff + 4 + (r * axisCount + a) * 6; ax.push([i16(b, q) / 16384, i16(b, q + 2) / 16384, i16(b, q + 4) / 16384]); }
    regions.push(ax);
  }
  const datas = [];
  for (let d = 0; d < nData; d++) {
    const q = o + u32(b, o + 8 + d * 4), itemCount = u16(b, q), wdc = u16(b, q + 2), long = Boolean(wdc & 0x8000), words = wdc & 0x7fff, rc = u16(b, q + 4), ridx = [];
    for (let r = 0; r < rc; r++) ridx.push(u16(b, q + 6 + r * 2));
    const rowStart = q + 6 + rc * 2, big = long ? 4 : 2, small = long ? 2 : 1, rowSize = words * big + (rc - words) * small;
    datas.push({ itemCount, ridx, row(i) {
      const out = [];
      let p = rowStart + i * rowSize;
      for (let r = 0; r < rc; r++) { if (r < words) { out.push(long ? b.readInt32BE(p) : b.readInt16BE(p)); p += big; } else { out.push(long ? b.readInt16BE(p) : b.readInt8(p)); p += small; } }
      return out;
    } });
  }
  const scalar = (region, coords) => {
    let s = 1;
    region.forEach(([st, pk, en], a) => {
      const c = coords[a] || 0;
      if (pk === 0 || st > pk || pk > en || (st < 0 && en > 0)) return;
      if (c < st || c > en) { s = 0; return; }
      if (c !== pk) s *= c < pk ? (c - st) / (pk - st) : (en - c) / (en - pk);
    });
    return s;
  };
  return (outer, inner, coords) => {
    const d = datas[outer];
    if (!d || inner >= d.itemCount) return 0;
    return d.row(inner).reduce((v, delta, r) => v + delta * scalar(regions[d.ridx[r]], coords), 0);
  };
}
function coverage(b, o) {
  const m = new Map(), n = u16(b, o + 2);
  if (u16(b, o) === 1) for (let i = 0; i < n; i++) m.set(u16(b, o + 4 + i * 2), i);
  else for (let i = 0; i < n; i++) { const s = u16(b, o + 4 + i * 6), e = u16(b, o + 6 + i * 6), ci = u16(b, o + 8 + i * 6); for (let gl = s; gl <= e; gl++) m.set(gl, ci + gl - s); }
  return m;
}
function classDef(b, o) {
  const m = new Map();
  if (u16(b, o) === 1) { const s = u16(b, o + 2), n = u16(b, o + 4); for (let i = 0; i < n; i++) m.set(s + i, u16(b, o + 6 + i * 2)); }
  else for (let i = 0; i < u16(b, o + 2); i++) { const s = u16(b, o + 4 + i * 6), e = u16(b, o + 6 + i * 6), c = u16(b, o + 8 + i * 6); for (let gl = s; gl <= e; gl++) m.set(gl, c); }
  return m;
}
const valueSize = (f) => { let n = 0; for (let i = 0; i < 8; i++) if (f & (1 << i)) n += 2; return n; };
// The lookups of the named features, for Latin's default language, in lookup order.
function lookupsOf(b, wanted) {
  const sl = u16(b, 4), fl = u16(b, 6), ll = u16(b, 8), feats = [], idx = new Set();
  for (let i = 0; i < u16(b, fl); i++) {
    const tag = b.toString('latin1', fl + 2 + i * 6, fl + 6 + i * 6), o = fl + u16(b, fl + 6 + i * 6), lk = [];
    for (let k = 0; k < u16(b, o + 2); k++) lk.push(u16(b, o + 4 + k * 2));
    feats.push({ tag, lk });
  }
  for (let i = 0; i < u16(b, sl); i++) {
    const tag = b.toString('latin1', sl + 2 + i * 6, sl + 6 + i * 6);
    if (tag !== 'latn' && tag !== 'DFLT') continue;
    const so = sl + u16(b, sl + 6 + i * 6), dl = u16(b, so);
    if (!dl) continue;
    for (let k = 0; k < u16(b, so + dl + 4); k++) { const f = feats[u16(b, so + dl + 6 + k * 2)]; if (wanted.includes(f.tag)) f.lk.forEach((x) => idx.add(x)); }
  }
  return [...idx].sort((p, q) => p - q).map((li) => {
    const o = ll + u16(b, ll + 2 + li * 2), subs = [];
    for (let k = 0; k < u16(b, o + 4); k++) subs.push(o + u16(b, o + 6 + k * 2));
    return { type: u16(b, o), subs };
  });
}

export function loadFont(file) {
  const t = woff2(file), upem = u16(t.head, 18), cmap = cmapOf(t.cmap), nH = u16(t.hhea, 34);
  const advance = (gl) => u16(t.hmtx, Math.min(gl, nH - 1) * 4);
  const fo = u16(t.fvar, 4), fixed = (o) => t.fvar.readInt32BE(o) / 65536, axis = { min: fixed(fo + 4), def: fixed(fo + 8), max: fixed(fo + 12) };
  if (u16(t.fvar, 8) !== 1 || t.fvar.toString('latin1', fo, fo + 4) !== 'wght' || t.avar) throw new Error(`${file}: expected one wght axis and no avar`);
  const norm = (w) => (w === axis.def ? 0 : w < axis.def ? (w - axis.def) / (axis.def - axis.min) : (w - axis.def) / (axis.max - axis.def));
  // HVAR: each glyph's advance over the weight axis.
  const hv = t.HVAR, hstore = varStore(hv, u32(hv, 4)), mo = u32(hv, 8);
  let hmap = (gl) => [0, gl];
  if (mo) {
    const fmt = hv[mo], ef = hv[mo + 1], count = fmt ? u32(hv, mo + 2) : u16(hv, mo + 2), d0 = mo + (fmt ? 6 : 4), size = ((ef & 0x30) >> 4) + 1, bits = (ef & 0x0f) + 1;
    hmap = (gl) => { const i = Math.min(gl, count - 1); let e = 0; for (let k = 0; k < size; k++) e = (e << 8) | hv[d0 + i * size + k]; return [e >>> bits, e & ((1 << bits) - 1)]; };
  }
  // GPOS 'kern': pair adjustments, by glyph (format 1) and by class (format 2); their variations sit in GDEF's store.
  const gd = t.GDEF, gstore = gd && u16(gd, 0) === 1 && u16(gd, 2) >= 3 && u32(gd, 14) ? varStore(gd, u32(gd, 14)) : () => 0;
  const gp = t.GPOS;
  const xAdvance = (o, fmt, base, coords) => {
    let p = o, v = 0;
    if (fmt & 1) p += 2;
    if (fmt & 2) p += 2;
    if (fmt & 4) { v = i16(gp, p); p += 2; }
    if (fmt & 8) p += 2;
    if (fmt & 0x10) p += 2;
    if (fmt & 0x20) p += 2;
    if (fmt & 0x40) { const d = u16(gp, p); if (d && u16(gp, base + d + 4) === 0x8000) v += gstore(u16(gp, base + d), u16(gp, base + d + 2), coords); }
    return v;
  };
  const pair = (o, type) => {
    if (type === 9) return pair(o + u32(gp, o + 4), u16(gp, o + 2));
    if (type !== 2) return null;
    const cov = coverage(gp, o + u16(gp, o + 2)), f1 = u16(gp, o + 4), f2 = u16(gp, o + 6), s1 = valueSize(f1), s2 = valueSize(f2);
    if (u16(gp, o) === 1) return (g1, g2, c) => {
      const ci = cov.get(g1);
      if (ci === undefined) return null;
      const ps = o + u16(gp, o + 10 + ci * 2), size = 2 + s1 + s2;
      for (let k = 0; k < u16(gp, ps); k++) { const q = ps + 2 + k * size; if (u16(gp, q) === g2) return [xAdvance(q + 2, f1, ps, c), xAdvance(q + 2 + s1, f2, ps, c), f2 !== 0]; }
      return null;
    };
    const cd1 = classDef(gp, o + u16(gp, o + 8)), cd2 = classDef(gp, o + u16(gp, o + 10)), n1 = u16(gp, o + 12), n2 = u16(gp, o + 14);
    return (g1, g2, c) => {
      if (!cov.has(g1)) return null;
      const c1 = cd1.get(g1) || 0, c2 = cd2.get(g2) || 0;
      if (c1 >= n1 || c2 >= n2) return null;
      const q = o + 16 + (c1 * n2 + c2) * (s1 + s2);
      return [xAdvance(q, f1, o, c), xAdvance(q + s1, f2, o, c), f2 !== 0];
    };
  };
  const kern = gp ? lookupsOf(gp, ['kern']).map((l) => l.subs.map((s) => pair(s, l.type)).filter(Boolean)) : [];
  return (str, size, wght = 400) => {
    const coords = [norm(wght)], gl = [...str].map((ch) => cmap.get(ch.codePointAt(0)) ?? 0);
    if (gl.includes(0)) throw new Error(`the font has no glyph for a character of "${str}"`);
    const a = gl.map((gid) => { const [outer, inner] = hmap(gid); return advance(gid) + Math.round(hstore(outer, inner, coords)); });
    for (const subtables of kern) {
      for (let i = 0; i + 1 < gl.length;) {
        let hit = null;
        for (const fn of subtables) { hit = fn(gl[i], gl[i + 1], coords); if (hit) break; }
        if (hit) { a[i] += hit[0]; a[i + 1] += hit[1]; i += hit[2] ? 2 : 1; } else i++;
      }
    }
    return (a.reduce((s, v) => s + v, 0) * size) / upem;
  };
}

const LIGATURES = /ff|fi|fl|tt|->|<-/;
let fonts = null;
// One key of text-widths.json ("15/400/words", or "M12/400/words" for Geist Mono) -> its width, to 0.01 px.
export function offlineWidth(key) {
  fonts ??= { sans: loadFont(path('scripts', 'hero', 'Geist-var-latin.woff2')), mono: loadFont(path('scripts', 'hero', 'GeistMono-var-latin.woff2')) };
  const isMono = key[0] === 'M', [size, wt, ...rest] = (isMono ? key.slice(1) : key).split('/'), s = rest.join('/');
  if (!isMono && LIGATURES.test(s)) throw new Error(`"${s}" holds a ligature (ff, fi, fl, tt or an arrow): measure it in Chrome, or choose other words`);
  return Math.round((isMono ? fonts.mono : fonts.sans)(s, +size, +wt) * 100) / 100;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const measured = JSON.parse(readFileSync(path('scripts', 'hero', 'text-widths.json'), 'utf8'));
  if (process.argv.includes('--check')) {
    let worst = 0, at = '', skipped = 0;
    for (const [k, want] of Object.entries(measured)) {
      let got;
      try { got = offlineWidth(k); } catch { skipped++; continue; }
      if (Math.abs(got - want) > worst) { worst = Math.abs(got - want); at = k; }
    }
    console.log(`offline against Chrome: ${Object.keys(measured).length - skipped} strings, worst difference ${worst.toFixed(3)} px (${at})${skipped ? `, ${skipped} skipped (ligatures)` : ''}`);
    process.exit(worst > 0.05 ? 1 : 0);
  }
  const { heroSvgs } = await import('../generate-hero.mjs');
  const { need } = heroSvgs(), out = {};
  for (const k of need.filter((key) => measured[key] === undefined).sort()) out[k] = offlineWidth(k);
  writeFileSync(path('scripts', 'hero', 'text-widths-offline.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`scripts/hero/text-widths-offline.json: ${Object.keys(out).length} strings (Chrome has measured ${need.length - Object.keys(out).length} of the ${need.length} the hero sets)`);
}
