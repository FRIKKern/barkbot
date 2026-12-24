// The drawing at the top of the bot's own page (BotPageBand.tsx, bandHills.ts): what lies behind the bot's picture is reckoned
// point by point from the drawing's numbers and the stylesheets' tones, as a browser lays them on each other. The bot has to
// stand out from it 3:1 (WCAG 1.4.11) in every picture and colour, both themes and every width of the page; Share and X read on their own
// ground. No browser: the pictures are for a person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { read } from './lib/data.mjs';
import { colours, heldDown } from '../app/src/components/overlays/data.ts';
import { MARK } from '../app/src/components/mark.ts';
import { HEIGHT, PICTURES, REACH, bends, line, pictureOf, slope, top } from '../app/src/components/bandHills.ts';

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
// Amber, which the Main Bot's Labrador is with no colour picked, and Yellow have tones of their own; what those leave out is as the others'
// (LAB: how the Labrador is asked for here; saved, Amber is Yellow and Yellow is Lemon, data.ts).
const LAB = 'the Labrador', ownNight = (tone) => tokens(css('bot-page.css'), `.bot-page-band[data-tone='${tone}']`), ownDay = (tone) => tokens(css('light.css'), `${LIGHT} .bot-page-band[data-tone='${tone}']`);
const dusk = ownNight('amber'), morning = ownDay('amber'), OWN = { [LAB]: 'amber', Yellow: 'amber', Lemon: 'yellow' };
const TONED = Object.fromEntries(['amber', 'yellow'].map((tone) => [tone, { dark: { ...THEMES.dark, ...ownNight(tone) }, light: { ...THEMES.light, ...ownDay(tone) } }]));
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

/** The picture in a theme for a bot of that colour (none: no look): the colour drawn at a point. */
function band(theme, word, { moon: MOON, ridges: RIDGES } = PICTURES[0], plain = false) { // `plain`: without the tones of its own
  const lab = word === LAB, toned = !plain && OWN[word], t = (toned ? TONED[toned] : THEMES)[theme], ground = rgb(t.bg), part = (name) => parseFloat(t[name]) / (t[name].endsWith('%') ? 100 : 1);
  const own = lab ? rgb(MARK.colour) : !word ? rgb(t.face) : word === 'Black' ? rgb(t.black) : rgb(colours.find(([c]) => c === word)[1]);
  const wide = toned && t.tone.startsWith('rgb') ? rgb(t.tone) : toned ? own : theme === 'dark' && word ? rgb(heldDown(colours.find(([c]) => c === word)[1])) : own;
  const named = (name) => (/^var\(--(tone|amber)\)$/.test(t[name]) ? wide : t[name] === 'var(--moon)' ? moon : rgb(t[name]));
  const tone = (name, of = wide) => mix(of, ground, part(name));
  const moon = theme === 'dark' && !toned ? mix([255, 255, 255], wide, parseFloat(/rgb\(255 255 255\) (\d+)%/.exec(t.moon)[1]) / 100) : rgb(t.moon);
  const halo = named('halo'), land = named('land');
  const sky = [[0, tone('sky-1')], [0.32, tone('sky-2')], [0.66, tone('sky-3')]];
  const glow = [[0, part('glow-1')], [0.16, part('glow-2')], [0.45, part('glow-3')], [1, 0]];
  const at = (x, y) => {
    let c = along(sky, y / HEIGHT);
    c = mix(halo, c, along(glow, Math.hypot(x - MOON.x, y - MOON.y) / MOON.glow));
    RIDGES.forEach((ridge, i) => {
      if (y < height(ridge, x)) return;
      c = along([[0, tone(`hill-${i + 1}`, i ? land : wide)], [1, tone(`foot-${i + 1}`, i ? land : wide)]], (y - top(ridge)) / (HEIGHT - top(ridge)));
      if (i === 3) return;
      const s = part(`slope-${i + 1}`), { y: middle, r, flat } = slope(MOON, i);
      c = mix(moon, c, along([[0, s], [0.4, s * 0.36], [1, 0]], Math.hypot(x - MOON.x, (y - middle) / flat) / r));
    });
    return c;
  };
  return { own, at };
}

// Where the bot's picture and the ring round it lie on the band: x goes from the picture's middle, which the drawing is hung on at
// every width (bot-page.css: the picture 68 wide, 32 of it over the band's foot, 3 of the page round it and the moon's 2).
const behind = Array.from({ length: 20 }, (_, i) => -38 + 4 * i).flatMap((x) => Array.from({ length: 10 }, (_, i) => [x, HEIGHT - 36 + 4 * i]));
/** Where a page that wide begins and ends in the drawing, from the bot's middle: a body of 856 at most with 16 free at each side, the bot 43 in. */
const ends = (page) => { const left = -(Math.max(16, (page - 856) / 2) + 43); return [left, left + page]; };
const least = (theme, word, reads) => Math.min(...PICTURES.map((p) => { const { own, at } = band(theme, word, p); return Math.min(...behind.map(([x, y]) => reads(own, at(x, y)))); }));
const words = [undefined, ...colours.map(([c]) => c), LAB];

test('the numbers stand where they are read: the bot\'s place on the page, and the drawings\' own', () => {
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-body \{ width: min\(856px, 100% - 32px\)/);
  assert.match(sheet, /\.bot-page-face \{ width: 68px; height: 62px; margin: -32px 0 0 9px;/);
  assert.match(sheet, new RegExp(`\\.bot-page-band \\{[^}]*height: ${HEIGHT}px`));
  assert.match(sheet, new RegExp(`\\.bot-page-band svg \\{[^}]*left: calc\\(50% - min\\(428px, 50% - 16px\\) \\+ 43px\\); margin-left: -${REACH}px`));
  assert.equal(words.length, 14);
  for (const { name, moon, ridges } of PICTURES) {
    assert.equal(ridges.length, 4, name);
    for (const ridge of ridges) {
      assert.deepEqual([ridge[0][0], ridge.at(-1)[0]], [-REACH, REACH]);
      assert.ok(ridge.every(([x, y], i) => y > 0 && y < HEIGHT && (!i || x > ridge[i - 1][0])), `${name}: ${line(ridge)}`);
    }
    // The moon is on the farthest hill: part of it is over the line there and part of it behind.
    const over = height(ridges[0], moon.x);
    assert.ok(moon.y - moon.r < over && moon.y + moon.r > over, `${name}: the moon at ${moon.y}, the hill at ${over.toFixed(1)}`);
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

test('the hills reach both sides of a window 8,192 wide, and go on to their ends', () => {
  const [from, to] = ends(8192);
  assert.ok(from >= -REACH && to <= REACH, `${from} to ${to}`);
  for (const { ridges } of PICTURES) for (const ridge of ridges) assert.ok(ridge.every(([x], i) => !i || x - ridge[i - 1][0] <= 1000), line(ridge));
});

test('the moon is clear of the bot, of Share and X, and of Bots, at every width from 320', () => {
  for (const { name, moon } of PICTURES) for (let page = 320; page <= 2600; page++) {
    const [left, right] = ends(page), top = moon.y - moon.r, side = [moon.x - moon.r, moon.x + moon.r];
    assert.ok(side[0] > 38 || moon.y + moon.r < HEIGHT - 36, `${name}: on the bot`);
    assert.ok(side[1] < right, `${name}: outside at ${page}`);
    // Each 36 high from y 12, 12 from the page's side: Bots, and Share (74 wide) with X 8 beside it.
    for (const [what, a, b] of [['Bots', left + 12, left + 48], ['Share and X', right - 130, right - 12]]) assert.ok(top >= 48 || side[1] <= a || side[0] >= b, `${name}, ${page} wide: under ${what}`);
  }
});

test('a bot has the same picture always, by its id alone, and no other bot the Main Bot\'s; the pictures are shared out evenly', () => {
  // Written down: another way of choosing would change what the bots people have already show.
  const ids = ['3f0c7a52-1d1e-4b7a-9c55-0a6be2f4d101', 'b81d5a0e-77c3-4f0e-8a39-5d2f9c6e1402', '0d4e9b66-52aa-4c18-b7f1-e93c1a7d8203', 'e2a7c914-0f3b-4d65-a1c8-47b05f9d6304', '96f1d3b8-c4e2-4a97-8f06-1be8d72a5405'];
  assert.deepEqual(ids.map((id) => pictureOf(id).name), ['saddle', 'dunes', 'mountain', 'saddle', 'slope']);
  assert.ok(ids.every((id) => pictureOf(id.toUpperCase()) === pictureOf(id) && pictureOf(id, true) === PICTURES[0]));
  const count = new Map(PICTURES.map((p) => [p, 0])), all = 5000;
  for (let i = 0; i < all; i++) { const p = pictureOf(`${(i * 2654435761 % 4294967296).toString(16).padStart(8, '0')}-1d1e-4b7a-9c55-${(i * 48271 % 2147483647).toString(16).padStart(12, '0')}`); count.set(p, count.get(p) + 1); }
  assert.equal(count.get(PICTURES[0]), 0);
  for (const [p, n] of [...count].slice(1)) assert.ok(n / all > 0.17 && n / all < 0.23, `${p.name}: ${n} of ${all}`);
});

test('no two pictures are the same hills with the moon elsewhere: the farthest line differs by 8 and more somewhere near the bot, on a phone too', () => {
  for (const [i, a] of PICTURES.entries()) for (const b of PICTURES.slice(i + 1)) {
    const apart = Math.max(...Array.from({ length: 39 }, (_, k) => -55 + 10 * k).map((x) => Math.abs(height(a.ridges[0], x) - height(b.ridges[0], x))));
    assert.ok(apart >= 8, `${a.name} and ${b.name}: ${apart.toFixed(1)}`);
  }
});

test('in the dark the bot itself stands out 3:1 from what is behind it, in every picture, in all twelve colours, with none and as the Labrador', () => {
  for (const word of words) { const read = least('dark', word, ratio); assert.ok(read >= 3, `${word ?? 'no colour'}: ${read.toFixed(2)}`); }
});

test('in the light theme the bot\'s edge does, inside the ring of the page\'s ground, and on that ground too', () => {
  const face = tokens(css('light.css'), `${LIGHT} .bot-page-face`);
  assert.equal(face.own, 'var(--bot, var(--face))');
  const shade = Number(/^color-mix\(in srgb, var\(--own\) (\d+)%, rgb\(0 0 0\)\)$/.exec(face.rim)[1]) / 100;
  for (const word of words) {
    const edge = (own) => mix(own, [0, 0, 0], shade), read = Math.min(ratio(edge(band('light', word).own), [255, 255, 255]), least('light', word, (own, there) => ratio(edge(own), there)));
    assert.ok(read >= 3, `${word ?? 'no colour'}: ${read.toFixed(2)}`);
  }
});

test('in the dark the side of the bot towards the moon is lit, over the ring of the page\'s ground; the lit side is no darker than the bot', () => {
  const sheet = css('bot-page.css'), rule = /\.bot-page-face \{([^}]*)\}/g, face = [...sheet.matchAll(rule)].map(([, b]) => b).find((b) => b.includes('filter:'));
  assert.match(face, /filter: drop-shadow\(2px -1px 0 var\(--lit\)\) drop-shadow\(2px 0 0 var\(--bg\)\)/); // the first is nearest the bot
  assert.ok(PICTURES.every(({ moon }) => moon.x > 0 && moon.y < HEIGHT), 'every moon is up to the right, as the light');
  const part = Number(/--lit: color-mix\(in srgb, rgb\(255 255 255\) (\d+)%, var\(--bot, var\(--face\)\)\)/.exec(face)[1]) / 100;
  for (const word of words.filter((w) => w !== LAB)) { const { own } = band('dark', word); assert.ok(lum(mix([255, 255, 255], own, part)) >= lum(own), word); }
  assert.ok(lum(rgb(/\[data-tone='amber'\] \+ \.bot-page-body \.bot-page-face \{ --lit: (rgb\([^)]*\))/.exec(sheet)[1])) > lum(rgb(MARK.colour)));
});

test('the band melts into the page: along its foot it is the page\'s own ground, in every picture and both themes', () => {
  for (const theme of ['dark', 'light']) for (const word of words) for (const p of PICTURES) for (const x of [-300, 0, 146, 700, 2000]) {
    const there = band(theme, word, p).at(x, HEIGHT), ground = rgb(THEMES[theme].bg);
    assert.ok(there.every((v, i) => Math.abs(v - ground[i]) < 0.5), `${theme}, ${word ?? 'no colour'}, ${p.name}: ${there.map(Math.round)}`);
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
  return { page: /<section[^>]*>/.exec(html)[0], band: /<div class="bot-page-band"[^>]*>/.exec(html)[0], picture: /data-picture="(\w+)"/.exec(html)[1] };
}
test('Amber\'s and Yellow\'s tones go to the bots in those colours, and to no other', async (t) => {
  for (const main of [false, true]) for (const [word] of colours) {
    const { band: box } = await drawn(t, { main, colour: word });
    assert.equal(/data-tone="(\w+)"/.exec(box)?.[1], OWN[word], word);
  }
  assert.deepEqual(rgb(colours.find(([c]) => c === 'Yellow')[1]), rgb(MARK.colour)); // so that Amber is the Labrador's own
});

test('the Main Bot\'s drawing is in the Labrador\'s colour while the Labrador has its own; a picked colour or shape, and any other bot, is as it was', async (t) => {
  // A shape there is no drawing of is as none: the Labrador stands there then too (parts.tsx LooksFace).
  for (const bot of [{ main: true }, { main: true, shape: 'nosuch' }]) {
    const lab = await drawn(t, bot);
    assert.match(lab.band, / data-tone="amber"/);
    assert.ok(lab.band.includes(`style="--amber:${MARK.colour}"`), lab.band);
    assert.doesNotMatch(lab.page, /--bot/); // the page itself has no colour of the bot's: only the drawing has
  }
  for (const bot of [{}, { colour: 'Blue' }, { main: true, colour: 'Blue' }, { main: true, shape: 'star' }, { main: true, shape: 'star', colour: 'Blue' }]) {
    const { page, band: box, picture } = await drawn(t, bot);
    assert.equal(box, '<div class="bot-page-band" aria-hidden="true">', JSON.stringify(bot));
    assert.equal(picture, pictureOf('a', bot.main).name);
    assert.equal(/--bot:/.test(page), !!bot.colour, JSON.stringify(bot));
  }
});

test('Amber\'s dusk is orange and Yellow\'s gold, neither olive nor brown, and by day their sun is seen', () => {
  const { moon, ridges } = PICTURES[0], over = [-80, 250, 700], named = { Yellow: 'Amber', Lemon: 'Yellow' };
  for (const [word, green] of [[LAB, 0.6], ['Yellow', 0.6], ['Lemon', 0.68]]) {
    // What a tone leaves out by day would be the night's of the same rule: each it sets at night is set by day too, by its own rule or by all's.
    assert.ok(Object.keys(ownNight(OWN[word])).every((k) => k in tokens(css('light.css'), `${LIGHT} .bot-page-band`)));
    for (const x of over) {
      const low = (plain) => band('dark', word === LAB ? 'Yellow' : word, PICTURES[0], plain).at(x, Math.min(height(ridges[0], x), 0.66 * HEIGHT) - 1), [r, g, b] = low(false), was = low(true);
      assert.ok(r >= 115 && (r - b) / r >= 0.75 && g / r <= green && was[1] / was[0] > green, `${named[word] ?? word}, low in the sky: ${[r, g, b].map(Math.round)}, and ${was.map(Math.round)} without`);
    }
  }
  // The morning is the bot's own colour, all of it but the sun.
  assert.deepEqual([morning.tone, morning.halo, morning.land], ['var(--amber)', 'var(--amber)', 'var(--amber)']);
  assert.deepEqual([THEMES.light.tone, THEMES.light.land, ownDay('yellow').tone, ownDay('yellow').halo], ['var(--bot, var(--face))', 'var(--tone)', undefined, 'var(--tone)']);
  // Beside the sun the sky is darker than the sun by day, more than without a tone of its own.
  const beside = (word, plain) => { const { at } = band('light', word, PICTURES[0], plain), sun = plain ? [255, 255, 255] : rgb(TONED[OWN[word]].light.moon); return ratio(sun, at(moon.x - moon.r - 4, moon.y - 4)); };
  for (const [word, asked] of [['Yellow', 1.6], ['Lemon', 1.25]]) assert.ok(beside(word) >= asked && beside(word) > beside(word, true) + 0.15, `${named[word]}: ${beside(word).toFixed(2)}, and ${beside(word, true).toFixed(2)} without`);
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
