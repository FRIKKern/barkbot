// In Light every small menu stands out from what it lies over: a line round it, 1.31:1 or more on each ground it can
// have under it, and a shade. Every component is read for role="menu", so a new menu is red until it is named here and has both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { path, read } from './lib/data.mjs';
import { lightContrast, lightRoot } from './lib/css-contrast.mjs';

const MENUS = readdirSync(path('app', 'src', 'components'), { recursive: true }).filter((f) => f.endsWith('.tsx')).sort().flatMap((f) => {
  const lines = read(`app/src/components/${f}`).split('\n');
  // The box that is drawn: the menu itself, or the `pop` it is the only child of.
  return lines.flatMap((l, i) => (/role="menu"/.test(l) ? [(/\bpop\b|[a-z]+-menu\b/.test(/className=(.*)/.exec(l)?.[1] ?? '') ? l : lines[i - 1])] : []));
}).map((l) => /className=(?:"|\{`)([^"`$]*)/.exec(l)?.[1].split(' ').filter(Boolean) ?? []);
const css = ['base', 'overlays', 'rail', 'views', 'transcript', 'light'].map((f) => read(`app/src/styles/${f}.css`)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
/** The shadow Light draws on a box of these classes: the last of light.css's own rules that name one of them. */
function shadow(classes) {
  let found = '';
  for (const [, head, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!head.includes(lightRoot)) continue;
    const named = [...head.matchAll(/\.([\w-]+)/g)].map((m) => m[1]), value = /box-shadow:\s*([^;]+)/.exec(body)?.[1];
    if (value && named.some((n) => classes.includes(n))) found = value;
  }
  return found.split(/,\s*(?![^(]*\))/).map((s) => s.trim());
}
const GROUNDS = { page: 'var(--bg)', 'bot list': 'var(--bg-rail)', 'menu or message box': 'var(--bg-raised)', 'your own message': 'rgb(231 231 231)' };

test('the menus of the app are the five known ones', () => {
  assert.deepEqual(MENUS.map((c) => c.at(-1)).sort(), ['account-menu', 'ca-templates-menu', 'composer-menu', 'support-menu', 'tile-menu']);
});

test('in Light each has a line of 1.31:1 or more on every ground under it, and a shade', () => {
  for (const classes of MENUS) {
    const layers = shadow(classes), line = layers.map((s) => /^0 0 0 1px (rgb\([^)]*\))$/.exec(s)?.[1]).find(Boolean);
    assert.ok(line, `${classes.at(-1)}: no line round it`);
    for (const [name, ground] of Object.entries(GROUNDS)) { const n = lightContrast(line, ground); assert.ok(n >= 1.31, `${classes.at(-1)} on the ${name}: ${n.toFixed(3)}:1`); }
    assert.ok(layers.some((s) => /^0 \d+px \d+px (?:-?\d+px )?rgb\(0 0 0 \/ 0\.\d+\)$/.test(s)), `${classes.at(-1)}: no shade under it`);
  }
});

test('in Dark, in a window under 792, the account menu and Support have the + menu\'s edge; wider they stand as captured', () => {
  // It lies on the conversation's cards there, of its own ground: 31 on 31.
  const overlays = read('app/src/styles/overlays.css').replace(/\/\*[\s\S]*?\*\//g, ''), small = /@media \(max-width: 791\.98px\) \{([^@]*?\})\s*\}/.exec(overlays)?.[1] ?? '';
  const edge = (text, name) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.split(',').some((s) => s.trim() === name)).map(([, , body]) => /box-shadow:\s*([^;]+)/.exec(body)?.[1].trim()).filter(Boolean).at(-1);
  const plus = edge(overlays.replace(/@media[^{]*\{[^@]*?\}\s*\}/g, ''), '.composer-menu');
  assert.match(plus ?? '', /0 0 0 1px var\(--wash-10\)/);
  for (const name of ['.account-menu', '.support-menu']) {
    assert.equal(edge(small, name), plus, name);
    assert.equal(edge(overlays.replace(small, ''), name), undefined, `${name} at 792 and up`);
  }
});
