// The composer read off its own stylesheets, in both themes, on the background each part is drawn on:
// Prompt's placeholder (whom you write to, or that a question can be answered here) is words, so it
// reads at 4.5:1 on the box; a waiting picture's remove button, shown on hover only, shows always on
// a touch screen (no pointer to rest on it), with a press of 24 at least. Node only: starts no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = (name) => readFileSync(new URL(`../app/src/styles/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Each rule as [selector, declarations], in order; `media` keeps the rules inside @media blocks whose
 *  condition holds it, and leaves out the rest. */
function rules(text, media = () => false) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const head = text.slice(i, open).trim();
    if (head.startsWith('@')) {
      let depth = 1, j = open + 1;
      while (depth && j < text.length) depth += text[j] === '{' ? 1 : text[j] === '}' ? -1 : 0, j++;
      if (media(head)) out.push(...rules(text.slice(open + 1, j - 1)));
      i = j;
      continue;
    }
    const close = text.indexOf('}', open);
    const decls = Object.fromEntries(text.slice(open + 1, close).split(';').map((d) => d.split(/:(.*)/s).map((x) => x.trim())).filter(([k, v]) => k && v));
    out.push([head.replace(/\s+/g, ' '), decls]);
    i = close + 1;
  }
  return out;
}

const base = css('base.css'), composer = css('composer.css'), light = css('light.css');
const block = (text, selector) => rules(text).find(([s]) => s === selector)?.[1] ?? {};
const DARK = block(base, ':root');
const LIGHT = { ...DARK, ...block(light, ":root[data-theme='light']") };

/** A declaration's value for a selector as a theme draws it: composer.css, then light.css's
 *  `:root[data-theme='light'] <selector>` over it for Light. `media`: also read those @media blocks. */
function value(selector, prop, theme, media) {
  const all = [...rules(composer, media), ...(theme === LIGHT ? rules(light, media).map(([s, d]) => [s.replace(/^:root\[data-theme='light'\] /, ''), d]) : [])];
  const set = all.filter(([s, d]) => s.split(',').map((x) => x.trim()).includes(selector) && d[prop] !== undefined);
  return set.at(-1)?.[1][prop];
}

/** An rgb() as [r, g, b, a], its var() looked up in the theme's tokens. */
function colour(v, theme) {
  const t = v?.trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(t ?? '');
  if (ref) return colour(theme[ref[1]], theme);
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+))?\s*\)$/.exec(t ?? '');
  assert.ok(m, `a colour: ${v}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}
const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1];
const lum = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const THEMES = [['Dark', DARK], ['Light', LIGHT]];
const touch = (head) => /\(\s*hover\s*:\s*none\s*\)/.test(head);

test('Prompt\'s placeholder reads at 4.5:1 on the box it is drawn in, in Dark and Light', () => {
  for (const [name, theme] of THEMES) {
    // The box's own fill, under the page's (the placeholder is drawn on the composer, not the page).
    const box = over(colour(value('.composer', 'background', theme), theme), colour(theme['--bg'], theme));
    const words = over(colour(value('.prompt:empty::before', 'color', theme), theme), box);
    const r = ratio(words, box);
    assert.ok(r >= 4.5, `${name}: the placeholder reads ${r.toFixed(2)}:1 on the box, under 4.5:1`);
    // Still a placeholder: fainter than the words typed in its place.
    const typed = over(colour(theme['--ink'], theme), box);
    assert.ok(ratio(typed, box) > r + 1, `${name}: typed words (${ratio(typed, box).toFixed(2)}:1) stand out from the placeholder (${r.toFixed(2)}:1)`);
  }
});

test('a waiting picture\'s remove button shows on a touch screen, and only on hover with a pointer', () => {
  // With a pointer it shows on hover or keyboard focus, as the oracle's does.
  assert.equal(value('.attach-pic-remove', 'opacity', DARK), '0');
  assert.equal(value('.attach-pic-remove', 'opacity', LIGHT), '0');
  // With no hover (a phone, a tablet) it is there from the start, in both themes.
  for (const [name, theme] of THEMES) assert.equal(value('.attach-pic-remove', 'opacity', theme, touch), '1', `${name}: shown on touch`);
});

test('on a touch screen the remove button takes a press of 24 at least, and is seen on the picture\'s tile', () => {
  const size = parseFloat(value('.attach-pic-remove', 'width', DARK));
  const pad = value('.attach-pic-remove::after', 'inset', DARK, touch);
  assert.ok(pad !== undefined, 'a press area past the drawn button');
  assert.equal(value('.attach-pic-remove::after', 'position', DARK, touch), 'absolute');
  assert.equal(value('.attach-pic-remove', 'position', DARK), 'absolute', 'the press area is placed on the button');
  const press = size - 2 * parseFloat(pad);
  assert.ok(press >= 24, `the press is ${press} across, under 24`);
  for (const [name, theme] of THEMES) {
    const tile = colour(value('.attach-pic', 'background-color', theme), theme);
    const round = over(colour(value('.attach-pic-remove', 'background-color', theme), theme), tile);
    const cross = over(colour(value('.attach-pic-remove', 'color', theme), theme), round);
    assert.ok(ratio(round, tile) >= 3, `${name}: the round reads ${ratio(round, tile).toFixed(2)}:1 on the tile`);
    assert.ok(ratio(cross, round) >= 3, `${name}: the cross reads ${ratio(cross, round).toFixed(2)}:1 on the round`);
  }
});

test('the message box is 44 tall on a screen of one pixel to a point and of two, whatever its edge is drawn as', () => {
  const at = (media) => Object.assign({}, ...rules(composer, media).filter(([s]) => s === '.composer').map(([, d]) => d));
  const one = at(() => false), two = at((m) => /min-resolution: 2dppx/.test(m));
  assert.equal(one['--edge'], '1px'); // a half is drawn as a whole one there
  assert.equal(two['--edge'], '0.5px');
  assert.equal(one.padding, 'calc(8px - var(--edge))', 'the edge is counted in the 8 round the buttons');
  const button = parseFloat(block(composer, '.round').height);
  for (const { '--edge': edge } of [one, two]) assert.equal(2 * parseFloat(edge) + 2 * (8 - parseFloat(edge)) + button, 44);
});
