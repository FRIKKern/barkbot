// A menu or list row that takes the focus shows it to the keyboard (WCAG 2.4.7). The overlay host and the rail's
// menu move the focus itself through the rows (role=menuitem or option with a tabIndex): each such row's
// class takes base.css's one :focus-visible ring, inside the row, in a colour that reads 3:1 on the menu
// (--bg-raised) in the dark and the Light theme. Read from the source: no browser.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../app/src/', import.meta.url));
const read = (...p) => readFileSync(join(APP, ...p), 'utf8');

// The stylesheets in the order styles.css imports them, as one list of innermost rules.
const sheets = [...read('styles.css').matchAll(/@import '\.\/styles\/([\w-]+\.css)'/g)].map((m) => m[1]);
const rules = sheets.flatMap((file) =>
  [...read('styles', file).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    file, raw: m[1].trim(), selectors: m[1].trim().split(',').map((s) => s.trim()), body: m[2],
  })));

// Rows the focus moves onto: role menuitem or option with tabIndex (a row with none is marked by
// aria-activedescendant while the focus stays in a field: Go to bot, Settings search).
function focusedRowClasses() {
  const out = new Set();
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []));
  for (const file of walk(join(APP, 'components'))) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/role="(?:menuitem|option)"/g)) {
      // The element's opening tag: from its `<` to the first `>` (not an arrow's) that ends a line.
      const start = src.lastIndexOf('<', m.index);
      const end = /[^=]>\s*\n/g;
      end.lastIndex = m.index;
      const tag = src.slice(start, end.exec(src)?.index ?? src.length);
      if (!/tabIndex=/.test(tag)) continue;
      const cls = /className="([\w-]+)/.exec(tag)?.[1];
      assert.ok(cls, `${file}: a focused row with no plain className: ${tag.slice(0, 80)}`);
      out.add(cls);
    }
  }
  return [...out].sort();
}

const outlineOf = (body) => /(?:^|;)\s*outline\s*:\s*([^;]+)/.exec(body)?.[1].trim();

test('the rows the focus moves through are the ones this test checks', () => {
  assert.deepEqual(focusedRowClasses(), ['ca-template', 'menu-item', 'option']);
});

// The ring is base.css's one rule for every control. It names the rows by role and starts with :root, so it is
// more specific than the rows' own rule (.menu-item:focus-visible), whose colour it replaces and whose offset stays.
// A selector's specificity, as [ids, classes, elements]: :is(), :not() and :has() count their heaviest part, :where() none.
function specificity(selector) {
  let left = selector; const sum = [0, 0, 0];
  const add = (v) => v.forEach((n, i) => { sum[i] += n; });
  const heavier = (a, b) => a.find((n, i) => n !== b[i]) > b[a.findIndex((n, i) => n !== b[i])] ? a : b;
  for (let m; (m = /:(is|not|has|where)\(/.exec(left));) {
    let depth = 1, end = m.index + m[0].length;
    const parts = [''];
    for (; depth; end++) { const c = left[end]; depth += c === '(' ? 1 : c === ')' ? -1 : 0; if (c === ',' && depth === 1) parts.push(''); else if (depth) parts[parts.length - 1] += c; }
    if (m[1] !== 'where') add(parts.map(specificity).reduce(heavier));
    left = left.slice(0, m.index) + left.slice(end);
  }
  left = left.replace(/::[\w-]+/g, () => { sum[2]++; return ''; }).replace(/\[[^\]]*\]|:[\w-]+(\([^)]*\))?|\.[\w-]+/g, () => { sum[1]++; return ''; }).replace(/#[\w-]+/g, () => { sum[0]++; return ''; });
  sum[2] += (left.match(/[a-z][\w-]*/gi) ?? []).length;
  return sum;
}
test('specificity is counted as the browser does', () => {
  for (const [s, v] of [['.a:focus-visible', [0, 2, 0]], [':root :is(button, .a.b):not(input, [x]):focus', [0, 5, 0]], ['ul > li a::after', [0, 0, 4]], [':where(.a) #b', [1, 0, 0]]]) assert.deepEqual(specificity(s), v, s);
});
const ring = rules.find((r) => r.file === 'base.css' && r.raw.startsWith(':root :is(button') && r.raw.endsWith(':focus-visible'));

test('one rule rings every menu and list row, in --focus', () => {
  assert.ok(ring, 'base.css has no shared :focus-visible rule');
  for (const role of ['menuitem', 'option']) assert.ok(ring.raw.includes(`[role='${role}']`), `the shared ring leaves out role=${role}`);
  assert.equal(outlineOf(ring.body), '2px solid var(--focus)');
});

for (const cls of ['ca-template', 'menu-item', 'option']) {
  test(`.${cls} keeps its ring inside the row, and no rule outranks the shared one`, () => {
    const own = rules.filter((r) => r.selectors.includes(`.${cls}:focus-visible`));
    const offset = own.map((r) => /outline-offset\s*:\s*(-?[\d.]+)px/.exec(r.body)?.[1]).filter(Boolean).at(-1);
    assert.ok(Number(offset) <= -2, `.${cls}:focus-visible draws its ring ${offset} px out: the menu's padding cuts it`);
    const wins = (s) => { const a = specificity(s), b = specificity(ring.raw), i = a.findIndex((n, k) => n !== b[k]); return i < 0 || a[i] > b[i]; };
    const above = rules.filter((r) => r !== ring && outlineOf(r.body) && r.selectors.some((s) => s.includes(`.${cls}`) && s.includes(':focus') && (/!important/.test(r.body) || wins(s))));
    assert.deepEqual(above.map((r) => `${r.file}: ${r.raw}`), []);
  });
}

// sRGB relative luminance and contrast (WCAG 2.x), the ink composited on the menu's fill.
const channel = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
function token(css, name) {
  const m = new RegExp(`--${name}:\\s*rgb\\((\\d+) (\\d+) (\\d+)(?: / ([\\d.]+))?\\)`).exec(css);
  assert.ok(m, `--${name} is not an rgb() token`);
  return { rgb: [+m[1], +m[2], +m[3]], alpha: m[4] === undefined ? 1 : +m[4] };
}
const over = (fg, bg) => fg.rgb.map((c, i) => c * fg.alpha + bg.rgb[i] * (1 - fg.alpha));

test('the ring reads at least 3:1 on the menu in the dark and the Light theme (WCAG 1.4.11)', () => {
  const base = read('styles', 'base.css'), light = /:root\[data-theme='light'\] \{ (--focus:[^}]*)\}/.exec(base)?.[1];
  assert.ok(light, 'base.css has no --focus for Light');
  for (const [theme, css, focus] of [['dark', base, base], ['light', read('styles', 'light.css'), light]]) {
    const bg = token(css, 'bg-raised');
    const ratio = contrast(over(token(focus, 'focus'), bg), bg.rgb);
    assert.ok(ratio >= 3, `${theme}: --focus on --bg-raised is ${ratio.toFixed(2)}:1`);
  }
});
