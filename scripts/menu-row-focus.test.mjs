// A menu or list row that takes the focus shows it to the keyboard (WCAG 2.4.7). The overlay host and the rail's
// menu move the focus itself through the rows (role=menuitem or option with a tabIndex): each such row's
// class needs a :focus-visible outline that no rule after it takes away, in a colour that reads 3:1 on the menu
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
    file, selectors: m[1].trim().split(',').map((s) => s.trim()), body: m[2],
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

for (const cls of ['ca-template', 'menu-item', 'option']) {
  test(`.${cls} draws a :focus-visible outline that no later rule takes away`, () => {
    const mine = new RegExp(`^\\.${cls}:focus-visible$`);
    const at = rules.findLastIndex((r) => r.selectors.some((s) => mine.test(s)) && outlineOf(r.body));
    assert.ok(at >= 0, `no rule gives .${cls}:focus-visible an outline (it has outline: none, so keyboard focus is unseen)`);
    const outline = outlineOf(rules[at].body);
    assert.match(outline, /^([2-9]|\d{2,})px solid var\(--ink-\d+\)$/, `.${cls}:focus-visible outline is ${outline}`);
    // A later rule naming the row with :focus or :focus-visible must not drop the outline again.
    const later = rules.slice(at + 1).filter((r) => r.selectors.some((s) => s.includes(`.${cls}:focus`)) && /^(none|0)\b/.test(outlineOf(r.body) ?? ''));
    assert.deepEqual(later.map((r) => `${r.file}: ${r.selectors.join(', ')}`), []);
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

test('the outline reads at least 3:1 on the menu in the dark and the Light theme (WCAG 1.4.11)', () => {
  const rule = rules.findLast((r) => r.selectors.includes('.menu-item:focus-visible') && outlineOf(r.body));
  assert.ok(rule, 'no .menu-item:focus-visible outline');
  const ink = /var\(--([\w-]+)\)/.exec(outlineOf(rule.body))[1];
  for (const theme of ['base.css', 'light.css']) {
    const css = read('styles', theme);
    const bg = token(css, 'bg-raised');
    const ratio = contrast(over(token(css, ink), bg), bg.rgb);
    assert.ok(ratio >= 3, `${theme}: --${ink} on --bg-raised is ${ratio.toFixed(2)}:1`);
  }
});
