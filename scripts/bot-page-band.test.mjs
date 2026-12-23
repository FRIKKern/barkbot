// The drawing at the top of the bot's own page (BotPageBand.tsx, bandHills.ts): what lies behind the bot's picture is reckoned
// point by point from the drawing's numbers and the stylesheets' tones, as a browser lays them on each other. The bot has to
// stand out from it 3:1 (WCAG 1.4.11) in every colour, both themes and every width of the page; Share and X read on their own
// ground. No browser: the pictures are for a person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './lib/data.mjs';
import { colours, heldDown } from '../app/src/components/overlays/data.ts';
import { HEIGHT, MOON, REACH, RIDGES, bends, line, slope, top } from '../app/src/components/bandHills.ts';

const css = (file) => read(`app/src/styles/${file}`).replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = (text, head) => {
  const from = text.indexOf(`${head} {`);
  assert.ok(from >= 0, `no rule for ${head}`);
  return Object.fromEntries([...text.slice(from, text.indexOf('}', from)).matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));
};
const LIGHT = ":root[data-theme='light']";
const night = tokens(css('bot-page.css'), '.bot-page-band');
const THEMES = {
  dark: { ...tokens(css('base.css'), ':root'), ...night },
  light: { ...tokens(css('base.css'), ':root'), ...tokens(css('light.css'), LIGHT), ...night, ...tokens(css('light.css'), `${LIGHT} .bot-page-band`) },
};
const rgb = (text) => /^rgb\((\d+)[, ]+(\d+)[, ]+(\d+)\)$/.exec(text).slice(1).map(Number);
const mix = (a, b, part) => a.map((v, i) => v * part + b[i] * (1 - part));
const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const along = (stops, at) => { // between a gradient's stops
  const i = stops.findIndex(([o]) => o >= at);
  if (i < 0) return stops.at(-1)[1];
  if (!i) return stops[0][1];
  const [[a, x], [b, y]] = [stops[i - 1], stops[i]], part = (at - a) / (b - a);
  return Array.isArray(x) ? mix(y, x, part) : x + (y - x) * part;
};
/** How high a hill is at x: its curve there. */
const height = (ridge, x) => {
  const [a, b, c, d] = bends(ridge).find(([from, , , to]) => x >= from[0] && x <= to[0]);
  const t = (x - a[0]) / (d[0] - a[0]), u = 1 - t; // the bends are a third in, so x goes evenly with t
  return u ** 3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t ** 3 * d[1];
};

/** The band in a theme for a bot of that colour (none: no look): the colour drawn at a point. */
function band(theme, word) {
  const t = THEMES[theme], ground = rgb(t.bg), part = (name) => parseFloat(t[name]) / (t[name].endsWith('%') ? 100 : 1);
  const own = !word ? rgb(t.face) : word === 'Black' ? rgb(t.black) : rgb(colours.find(([c]) => c === word)[1]);
  const wide = theme === 'dark' && word ? rgb(heldDown(colours.find(([c]) => c === word)[1])) : own;
  const tone = (name) => mix(wide, ground, part(name));
  const moon = theme === 'dark' ? mix([255, 255, 255], wide, parseFloat(/rgb\(255 255 255\) (\d+)%/.exec(t.moon)[1]) / 100) : rgb(t.moon);
  const sky = [[0, tone('sky-1')], [0.32, tone('sky-2')], [0.66, tone('sky-3')]];
  const glow = [[0, part('glow-1')], [0.16, part('glow-2')], [0.45, part('glow-3')], [1, 0]];
  const at = (x, y) => {
    let c = along(sky, y / HEIGHT);
    c = mix(moon, c, along(glow, Math.hypot(x - MOON.x, y - MOON.y) / MOON.glow));
    RIDGES.forEach((ridge, i) => {
      if (y < height(ridge, x)) return;
      c = along([[0, tone(`hill-${i + 1}`)], [1, tone(`foot-${i + 1}`)]], (y - top(ridge)) / (HEIGHT - top(ridge)));
      if (i === 3) return;
      const s = part(`slope-${i + 1}`), { y: middle, r, flat } = slope(i);
      c = mix(moon, c, along([[0, s], [0.4, s * 0.36], [1, 0]], Math.hypot(x - MOON.x, (y - middle) / flat) / r));
    });
    return c;
  };
  return { own, at };
}

// Where the bot's picture and the ring round it lie on the band, from the middle of the page (bot-page.css: a body of 856 at
// most with 16 free at each side, the picture 9 in and 68 wide, 32 of it over the band's foot, and 3 of the page round it).
const places = [320, 360, 390, 430, 600, 720, 800, 888, 954, 1352, 2472].map((page) => { const left = -Math.min(856, page - 32) / 2 + 9; return [left - 4, left + 72]; });
const behind = places.flatMap(([a, b]) => Array.from({ length: Math.ceil((b - a) / 4) + 1 }, (_, i) => Math.min(b, a + 4 * i))).flatMap((x) => Array.from({ length: 10 }, (_, i) => [x, HEIGHT - 36 + 4 * i]));
const words = [undefined, ...colours.map(([c]) => c)];

test('the numbers stand where they are read: the bot\'s place on the page, and the drawing\'s own', () => {
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-body \{ width: min\(856px, 100% - 32px\)/);
  assert.match(sheet, /\.bot-page-face \{ width: 68px; height: 62px; margin: -32px 0 0 9px;/);
  assert.match(sheet, new RegExp(`\\.bot-page-band \\{[^}]*height: ${HEIGHT}px`));
  assert.match(sheet, new RegExp(`\\.bot-page-band svg \\{[^}]*left: 50%; margin-left: -${REACH}px`));
  assert.equal(words.length, 13);
  for (const ridge of RIDGES) {
    assert.deepEqual([ridge[0][0], ridge.at(-1)[0]], [-REACH, REACH]);
    assert.ok(ridge.every(([x, y], i) => y > 0 && y < HEIGHT && (!i || x > ridge[i - 1][0])), line(ridge));
  }
});

test('in the dark the bot itself stands out 3:1 from what is behind it, in all twelve colours and with none', () => {
  for (const word of words) {
    const { own, at } = band('dark', word), least = Math.min(...behind.map(([x, y]) => ratio(own, at(x, y))));
    assert.ok(least >= 3, `${word ?? 'no colour'}: ${least.toFixed(2)}`);
  }
});

test('in the light theme the bot\'s edge does, inside the ring of the page\'s ground, and on that ground too', () => {
  const face = tokens(css('light.css'), `${LIGHT} .bot-page-face`);
  assert.equal(face.own, 'var(--bot, var(--face))');
  const shade = Number(/^color-mix\(in srgb, var\(--own\) (\d+)%, rgb\(0 0 0\)\)$/.exec(face.rim)[1]) / 100;
  for (const word of words) {
    const { own, at } = band('light', word), edge = mix(own, [0, 0, 0], shade);
    const least = Math.min(ratio(edge, [255, 255, 255]), ...behind.map(([x, y]) => ratio(edge, at(x, y))));
    assert.ok(least >= 3, `${word ?? 'no colour'}: ${least.toFixed(2)}`);
  }
});

test('a colour too light for a wide ground in the dark is held down, and the others are left as they are', () => {
  for (const [word, fill] of colours) {
    const held = rgb(heldDown(fill)), own = word === 'Black' ? [255, 255, 255] : rgb(fill);
    assert.ok(lum(held) <= 0.21, `${word}: ${lum(held)}`);
    if (lum(own) <= 0.21) assert.deepEqual(held, own, word);
    else assert.ok(lum(held) > 0.19, `${word} is held down too far`);
  }
});

test('Share and X have a ground of their own, and read 4.5:1 on it, also under the pointer', () => {
  const rule = /\.bot-page-share, \.bot-page-close \{([^}]*)\}/.exec(css('bot-page.css'))[1];
  assert.match(rule, /background: var\(--bg-raised\);/);
  assert.match(rule, /color: var\(--ink\)/);
  for (const t of Object.values(THEMES)) {
    const ink = rgb(t.ink), raised = rgb(t['bg-raised']), lit = mix(ink, raised, 0.06);
    for (const ground of [raised, lit]) assert.ok(ratio(mix(ink, ground, 0.9), ground) >= 4.5);
  }
});

test('nobody hears it, reaches it or presses it, nothing in it moves, and forced colours do not draw it', () => {
  const drawing = read('app/src/components/BotPageBand.tsx');
  assert.match(drawing, /<div className="bot-page-band" aria-hidden="true">/);
  assert.match(drawing, /focusable="false"/);
  assert.doesNotMatch(drawing, /tabIndex|on[A-Z]\w+=|<animate|<title|<text|href/);
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-band \{[^}]*pointer-events: none/);
  assert.doesNotMatch([...sheet.matchAll(/\.bot-page-band[^{]*\{([^}]*)\}/g)].map(([, body]) => body).join(), /animation|transition/);
  assert.match(sheet, /@media \(forced-colors: active\) \{ \.bot-page-band svg \{ display: none; \} \}/);
});
