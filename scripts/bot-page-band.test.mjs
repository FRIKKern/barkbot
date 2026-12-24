// The drawing at the top of the bot's own page (BotPageBand.tsx, bandHills.ts): what lies behind the bot's picture is reckoned
// point by point from the drawing's numbers and the stylesheets' tones, as a browser lays them on each other. The bot has to
// stand out from it 3:1 (WCAG 1.4.11) in every colour, both themes and every width of the page; Share and X read on their own
// ground. No browser: the pictures are for a person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { read } from './lib/data.mjs';
import { colours, heldDown } from '../app/src/components/overlays/data.ts';
import { MARK } from '../app/src/components/mark.ts';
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
// The Main Bot's Labrador with no colour picked has tones of its own; what they leave out is as the others' (LAB: how it is asked for here).
const LAB = 'the Labrador', dusk = tokens(css('bot-page.css'), '.bot-page-band[data-dog]'), morning = tokens(css('light.css'), `${LIGHT} .bot-page-band[data-dog]`);
const DOG = { dark: { ...THEMES.dark, ...dusk }, light: { ...THEMES.light, ...morning } };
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
  const lab = word === LAB, t = (lab ? DOG : THEMES)[theme], ground = rgb(t.bg), part = (name) => parseFloat(t[name]) / (t[name].endsWith('%') ? 100 : 1);
  const own = lab ? rgb(MARK.colour) : !word ? rgb(t.face) : word === 'Black' ? rgb(t.black) : rgb(colours.find(([c]) => c === word)[1]);
  const wide = lab ? (t.tone === 'var(--dog)' ? own : rgb(t.tone)) : theme === 'dark' && word ? rgb(heldDown(colours.find(([c]) => c === word)[1])) : own;
  const tone = (name) => mix(wide, ground, part(name));
  const moon = theme === 'dark' && !lab ? mix([255, 255, 255], wide, parseFloat(/rgb\(255 255 255\) (\d+)%/.exec(t.moon)[1]) / 100) : rgb(t.moon);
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
const words = [undefined, ...colours.map(([c]) => c), LAB];

test('the numbers stand where they are read: the bot\'s place on the page, and the drawing\'s own', () => {
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-body \{ width: min\(856px, 100% - 32px\)/);
  assert.match(sheet, /\.bot-page-face \{ width: 68px; height: 62px; margin: -32px 0 0 9px;/);
  assert.match(sheet, new RegExp(`\\.bot-page-band \\{[^}]*height: ${HEIGHT}px`));
  assert.match(sheet, new RegExp(`\\.bot-page-band svg \\{[^}]*left: 50%; margin-left: -${REACH}px`));
  assert.equal(words.length, 14);
  for (const ridge of RIDGES) {
    assert.deepEqual([ridge[0][0], ridge.at(-1)[0]], [-REACH, REACH]);
    assert.ok(ridge.every(([x, y], i) => y > 0 && y < HEIGHT && (!i || x > ridge[i - 1][0])), line(ridge));
  }
});

// The band has a place of its own among the page's layers, and Bots, which a phone has at the page's top left (phone.css), comes
// before it in the page: without the z-index the drawing was painted over Bots, though a press went through it.
test('the band is painted behind all else on the page, also what comes before it', () => {
  const layer = (head) => {
    const bodies = [...css('bot-page.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, h]) => h.split(',').some((s) => s.trim() === head)).map(([, , b]) => b).join(';');
    return { own: /(?:^|[;\s])position: relative/.test(bodies), z: Number(/(?:^|[;\s])z-index: (-?\d+)/.exec(bodies)?.[1] ?? NaN) };
  };
  const band = layer('.bot-page-band'), page = layer('.bot-page-scroll');
  assert.ok(band.own && band.z < 0, `the band's z-index: ${band.z}`);
  // What holds it has layers of its own, or a band under 0 would go behind the page's ground and not be seen.
  assert.ok(page.own && page.z === 0, `the page's: ${page.z}`);
  assert.deepEqual([...css('bot-page.css').matchAll(/z-index: (-\d+)/g)].length, 1, 'nothing else on the page is under 0');
});

test('Bots on a phone reads on the drawing: its sign 4.5:1, its dot and the keyboard\'s ring 3:1, each on a ground of its own', () => {
  const phone = css('phone.css'), button = /\.rail-toggle \{ display: grid;([^}]*)\}/.exec(phone)[1];
  assert.match(button, /background: var\(--bg-raised\);/);
  assert.match(button, /[^-]color: var\(--ink\);/);
  assert.match(/\.bots-dot \{([^}]*)\}/.exec(phone)[1], /background: var\(--unread\);/);
  assert.match(css('bot-page.css'), /\.bot-page \.bots-dot \{ box-shadow: 0 0 0 1\.5px var\(--bg-raised\); \}/);
  assert.match(css('bot-page.css'), /\.bot-page \{ --ground: var\(--bg\);/); // the ring's rim: base.css
  const focus = { dark: THEMES.dark.focus, light: /:root\[data-theme='light'\] \{ --focus: (rgb\([^)]*\))/.exec(css('base.css'))[1] };
  for (const [theme, t] of Object.entries(THEMES)) {
    const raised = rgb(t['bg-raised']);
    for (const [what, front, ground, least] of [['its sign', t.ink, raised, 4.5], ['its dot', t.unread, raised, 3], ['the ring', focus[theme], rgb(t.bg), 3]]) {
      const read = ratio(rgb(front), ground);
      assert.ok(read >= least, `${theme}, ${what}: ${read.toFixed(2)}`);
    }
  }
});

test('the hills reach both sides of a window 8,000 wide, and go on to their ends', () => {
  assert.ok(2 * REACH >= 8000);
  for (const ridge of RIDGES) assert.ok(ridge.every(([x], i) => !i || x - ridge[i - 1][0] <= 1000), line(ridge));
});

test('in the dark the bot itself stands out 3:1 from what is behind it, in all twelve colours, with none and as the Labrador', () => {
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

/** The page's top as React draws it for that bot: what the drawing's own box is given. What the page is made of besides is stood in for. */
async function drawn(t, bot) {
  const app = new URL('../app/', import.meta.url), req = createRequire(new URL('package.json', app)), here = new URL('src/components/', app).href;
  const at = (name) => pathToFileURL(req.resolve(name)).href, asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
  const { transformWithOxc } = await import(at('vite'));
  const code = Object.fromEntries(await Promise.all(['BotPage', 'BotPageBand'].map(async (f) => [`${here}${f}.tsx`, (await transformWithOxc(read(`app/src/components/${f}.tsx`), `${f}.tsx`, { jsx: { runtime: 'automatic', development: false } })).code])));
  const hooks = registerHooks({
    resolve(from, context, next) {
      if (!Object.hasOwn(code, context.parentURL)) return next(from, context);
      if (!from.startsWith('.')) return next(at(from), context);
      if (from === './BotPageBand') return { url: `${here}BotPageBand.tsx`, shortCircuit: true };
      if (/^\.\/(overlays\/data|mark|bandHills)$/.test(from)) return next(`${from}.ts`, context);
      return next(asData('export const Icon = () => null, BotLine = Icon, Face = Icon, Tooltip = Icon, useHover = () => ({ box: null, on: {} })'), context);
    },
    load: (url, context, next) => (Object.hasOwn(code, url) ? { format: 'module', shortCircuit: true, source: code[url] } : next(url, context)),
  });
  t.after(() => hooks.deregister());
  const [{ BotPage }, { createElement }, { renderToStaticMarkup }] = [await import(`${here}BotPage.tsx`), (await import(at('react'))).default, (await import(at('react-dom/server'))).default];
  const html = renderToStaticMarkup(createElement(BotPage, { name: 'A bot', bot: { id: 'a', name: 'A bot', ...bot } }));
  return { page: /<section[^>]*>/.exec(html)[0], band: /<div class="bot-page-band"[^>]*>/.exec(html)[0] };
}
test('the Main Bot\'s drawing is in the Labrador\'s colour while the Labrador has its own; a picked colour or shape, and any other bot, is as it was', async (t) => {
  const lab = await drawn(t, { main: true });
  assert.match(lab.band, / data-dog=""/);
  assert.ok(lab.band.includes(`style="--dog:${MARK.colour}"`), lab.band);
  assert.doesNotMatch(lab.page, /--bot/); // the page itself has no colour of the bot's: only the drawing has
  for (const bot of [{}, { colour: 'Blue' }, { main: true, colour: 'Blue' }, { main: true, shape: 'star' }, { main: true, shape: 'star', colour: 'Blue' }]) {
    const { page, band: box } = await drawn(t, bot);
    assert.equal(box, '<div class="bot-page-band" aria-hidden="true">', JSON.stringify(bot));
    assert.equal(/--bot:/.test(page), !!bot.colour, JSON.stringify(bot));
  }
});

test('the Labrador\'s dusk is orange and not brown, and its morning\'s sun is seen', () => {
  // Every tone the night has of its own the morning has too, or the dusk's would shine through by day.
  assert.ok(Object.keys(dusk).every((k) => k in THEMES.light));
  const sky = [-300, -120, 120].map((x) => band('dark', LAB).at(x, Math.min(height(RIDGES[0], x), 0.66 * HEIGHT) - 1));
  for (const [r, , b] of sky) assert.ok(r >= 125 && (r - b) / r >= 0.75, `low in the sky at dusk: ${[r, b].map(Math.round)}`);
  // The sun is white; just outside it the sky has to be darker, more than it is for a bot of that same colour.
  const beside = (word) => { const { at } = band('light', word); return ratio([255, 255, 255], at(MOON.x - MOON.r - 4, MOON.y - 4)); };
  assert.ok(beside(LAB) >= 1.25 && beside(LAB) > beside('Yellow') + 0.1, `${beside(LAB).toFixed(2)}, and ${beside('Yellow').toFixed(2)} for a bot in that colour`);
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
  assert.match(drawing, /<div className="bot-page-band" aria-hidden="true"/);
  assert.match(drawing, /focusable="false"/);
  assert.doesNotMatch(drawing, /tabIndex|on[A-Z]\w+=|<animate|<title|<text|href/);
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-band \{[^}]*pointer-events: none/);
  assert.doesNotMatch([...sheet.matchAll(/\.bot-page-band[^{]*\{([^}]*)\}/g)].map(([, body]) => body).join(), /animation|transition/);
  assert.match(sheet, /@media \(forced-colors: active\) \{ \.bot-page-band svg \{ display: none; \} \}/);
});
