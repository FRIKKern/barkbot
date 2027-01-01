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
import { HEIGHT, PICTURES, REACH, bends, hang, line, pictureOf, slope, top } from '../app/src/components/bandHills.ts';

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
const curves = new Map(), curve = (ridge) => curves.get(ridge) ?? curves.set(ridge, bends(ridge)).get(ridge);
const height = (ridge, x) => {
  const [a, b, c, d] = curve(ridge).find(([from, , , to]) => x >= from[0] && x <= to[0]);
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
  /** On a hill's own line, where it is seen: the moon's light along it (BotPageBand.tsx, a stroke of 1), or null under a nearer hill. */
  const edge = (i, x) => {
    const y = height(RIDGES[i], x), lit = part(`edge-${i + 1}`);
    if (RIDGES.slice(i + 1).some((near) => height(near, x) <= y)) return null;
    return { y, c: mix(moon, at(x, y), along([[0, 0], [0.32, lit * 0.3], [0.5, lit], [0.7, lit * 0.36], [1, 0]], Math.max(0, (x - MOON.x + 380) / 780))) };
  };
  return { own, at, edge };
}

/** Where a drawing hangs on a page that wide: hang's own words, worked out as a browser does. */
const hangs = (picture, page) => {
  const [, least, part, most, side] = /^clamp\(50% - (\d+)px, (\d+)%, min\(50% \+ (\d+)px, 100% - (\d+)px\)\)$/.exec(hang(picture)).map(Number);
  return Math.max(page / 2 - least, Math.min(page * part / 100, page / 2 + most, page - side));
};
// Where the bot's picture and the ring round it lie on the band (bot-page.css: a body of 856 at most with 16 free at each side, the
// picture 9 in and 68 wide, 32 of it over the band's foot, and 3 of the page round it), from where the drawing hangs. Windows of 320,
// 390, 600, 888, 1042, 1440 and 2560, with the rail (88) and without, and some between and beyond.
const PAGES = [320, 360, 390, 430, 512, 600, 720, 800, 888, 954, 1042, 1200, 1352, 1440, 1800, 2100, 2472, 2560, 3840];
const bot = (page) => { const left = Math.max(16, (page - 856) / 2) + 9; return [left - 4, left + 72]; };
const least = (theme, word, reads) => Math.min(...PICTURES.map((p) => {
  const { own, at, edge } = band(theme, word, p);
  return Math.min(...PAGES.flatMap((page) => {
    const [a, b] = bot(page).map((x) => x - hangs(p, page));
    return Array.from({ length: 11 }, (_, i) => a + (b - a) * i / 10).flatMap((x) => [
      ...Array.from({ length: 10 }, (_, i) => reads(own, at(x, HEIGHT - 36 + 4 * i))),
      ...[0, 1, 2].map((i) => edge(i, x)).filter((e) => e && e.y >= HEIGHT - 37).map((e) => reads(own, e.c))]);
  }));
}));
const words = [undefined, ...colours.map(([c]) => c), LAB];

test('the numbers stand where they are read: the bot\'s place on the page, and the drawings\' own', () => {
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-body \{ width: min\(856px, 100% - 32px\)/);
  assert.match(sheet, /\.bot-page-face \{ width: 68px; height: 62px; margin: -32px 0 0 9px;/);
  assert.match(sheet, new RegExp(`\\.bot-page-band \\{[^}]*height: ${HEIGHT}px`));
  assert.match(sheet, new RegExp(`\\.bot-page-band svg \\{[^}]*margin-left: -${REACH}px`));
  assert.match(read('app/src/components/BotPageBand.tsx'), /<svg data-picture=\{name\} style=\{\{left: hang\(picture\)\}\}/);
  assert.equal(words.length, 14);
  for (const { name, moon, ridges } of PICTURES) {
    assert.equal(ridges.length, 4, name);
    for (const ridge of ridges) {
      assert.deepEqual([ridge[0][0], ridge.at(-1)[0]], [-REACH, REACH]);
      assert.ok(ridge.every(([x, y], i) => y > 0 && y < HEIGHT && (!i || x > ridge[i - 1][0])), `${name}: ${line(ridge)}`);
    }
    // The mountain's is behind its slope, not on it: the line cuts through the middle of it.
    if (name === 'mountain') assert.ok(Math.abs(height(ridges[0], moon.x) - moon.y) <= moon.r / 4, `the mountain's line at ${height(ridges[0], moon.x).toFixed(1)}, its moon's middle at ${moon.y}`);
    // The moon is seen: 8 of it at least stands over the farthest hill, and all of it is under the page's top.
    const over = Math.min(...[-0.5, 0, 0.5].map((k) => height(ridges[0], moon.x + k * moon.r)));
    assert.ok(moon.y - moon.r >= 8 && over - (moon.y - moon.r) >= 8, `${name}: the moon's top at ${moon.y - moon.r}, the hill at ${over.toFixed(1)}`);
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
  for (const p of PICTURES) for (let page = 320; page <= 8192; page += 8) {
    const at = hangs(p, page);
    assert.ok(at <= REACH && page - at <= REACH, `${p.name}, ${page} wide: hung at ${at}`);
  }
  for (const { ridges } of PICTURES) for (const ridge of ridges) assert.ok(ridge.every(([x], i) => !i || x - ridge[i - 1][0] <= 1000), line(ridge));
});

test('the moon is in view and clear of the bot, of Share and X, and of Bots, at every width from 320', () => {
  for (const p of PICTURES) for (let page = 320; page <= 2600; page++) {
    const { name, moon } = p, x = hangs(p, page) + moon.x, side = [x - moon.r, x + moon.r], [a, b] = bot(page);
    // What is seen of it ends at the farthest hill, whose line is over the bot's top where the two could meet.
    const foot = Math.min(moon.y + moon.r, Math.max(...[-1, -0.5, 0, 0.5, 1].map((k) => height(p.ridges[0], moon.x + k * moon.r))));
    assert.ok(side[1] < a || side[0] > b || foot < HEIGHT - 36, `${name}, ${page} wide: on the bot`);
    assert.ok(side[0] > 0 && side[1] < page, `${name}: outside at ${page}`);
    // Each 36 high from y 12, 12 from the page's side: Bots, and Share (74 wide) with X 8 beside it.
    for (const [what, from, to] of [['Bots', 12, 48], ['Share and X', page - 130, page - 12]]) assert.ok(moon.y - moon.r >= 48 || side[1] <= from || side[0] >= to, `${name}, ${page} wide: under ${what}`);
  }
});

test('a bot has the same picture always, by its id alone, and no other bot the Main Bot\'s; the pictures are shared out evenly', () => {
  // Written down: another way of choosing would change what the bots people have already show.
  const ids = ['3f0c7a52-1d1e-4b7a-9c55-0a6be2f4d101', 'b81d5a0e-77c3-4f0e-8a39-5d2f9c6e1402', '0d4e9b66-52aa-4c18-b7f1-e93c1a7d8203', 'e2a7c914-0f3b-4d65-a1c8-47b05f9d6304', '96f1d3b8-c4e2-4a97-8f06-1be8d72a5405'];
  assert.deepEqual(ids.map((id) => pictureOf(id).name), ['moonrise', 'range', 'mountain', 'moonrise', 'headland']);
  assert.ok(ids.every((id) => pictureOf(id.toUpperCase()) === pictureOf(id) && pictureOf(id, true) === PICTURES[0]));
  const count = new Map(PICTURES.map((p) => [p, 0])), all = 5000;
  for (let i = 0; i < all; i++) { const p = pictureOf(`${(i * 2654435761 % 4294967296).toString(16).padStart(8, '0')}-1d1e-4b7a-9c55-${(i * 48271 % 2147483647).toString(16).padStart(12, '0')}`); count.set(p, count.get(p) + 1); }
  assert.equal(count.get(PICTURES[0]), 0);
  for (const [p, n] of [...count].slice(1)) assert.ok(n / all > 0.17 && n / all < 0.23, `${p.name}: ${n} of ${all}`);
});

test('the pictures are places of their own: between any two the moon stands elsewhere and the farthest land is another shape, on a phone too', () => {
  for (const page of [390, 954, 1352]) for (const [i, a] of PICTURES.entries()) for (const b of PICTURES.slice(i + 1)) {
    const far = (p, x) => height(p.ridges[0], x - hangs(p, page)), sun = (p) => [hangs(p, page) + p.moon.x, p.moon.y, 2 * p.moon.r];
    const [m, n] = [sun(a), sun(b)], moved = Math.hypot(...m.map((v, k) => v - n[k])), apart = Array.from({ length: page / 10 }, (_, k) => Math.abs(far(a, 10 * k) - far(b, 10 * k)));
    const most = Math.max(...apart), mean = apart.reduce((t, v) => t + v, 0) / apart.length, said = `${a.name} and ${b.name}, ${page} wide: the moon ${moved.toFixed()} apart, the land ${most.toFixed()} at most and ${mean.toFixed()} all over`;
    assert.ok(moved >= 24 && most >= 14 && mean >= 4, said);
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

test('round the bot there is the page\'s own ground, 2 to each side, and no light edge', () => {
  const ring = 'drop-shadow(2px 0 0 var(--bg)) drop-shadow(-2px 0 0 var(--bg)) drop-shadow(0 2px 0 var(--bg)) drop-shadow(0 -2px 0 var(--bg))';
  const filters = (sheet) => [...css(sheet).matchAll(/\.bot-page-face \{([^}]*)\}/g)].flatMap(([, b]) => /filter: ([^;]+);/.exec(b)?.[1] ?? []);
  assert.deepEqual(filters('bot-page.css'), [ring]);
  assert.equal(filters('light.css').length, 1);
  assert.ok(filters('light.css')[0].endsWith(ring), filters('light.css')[0]);
});

test('the land has its own weight: at night darker than the sky at the horizon, by day heavier than all of the sky', () => {
  // Amber's farthest hill is lighter than the others': its dusk lies on the hills too.
  for (const [theme, most] of [[THEMES.dark, 30], [TONED.yellow.dark, 30], [TONED.amber.dark, 55]]) assert.ok(parseFloat(theme['hill-1']) <= most && parseFloat(theme['sky-3']) >= 75);
  for (const theme of [THEMES.light, TONED.amber.light, TONED.yellow.light]) {
    const p = (name) => parseFloat(theme[name]);
    assert.ok(p('hill-1') >= p('sky-1') + 15 && p('hill-1') >= p('sky-3') + 40 && p('hill-2') >= 60 && p('hill-3') >= 40 && p('foot-3') >= 20 && p('hill-4') >= 20, 'too light');
  }
});

test('the band melts into the page: along its foot it is the page\'s own ground, in every picture and both themes', () => {
  for (const theme of ['dark', 'light']) for (const word of words) for (const p of PICTURES) for (const x of [-2000, -300, 0, 146, 700, 2000]) {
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
  const html = renderToStaticMarkup(createElement(BotPage, { name: bot.name ?? 'A bot', bot: { id: 'a', name: 'A bot', ...bot } }));
  return { html, page: /<section[^>]*>/.exec(html)[0], band: /<div class="bot-page-band"[^>]*>/.exec(html)[0], picture: /data-picture="(\w+)"/.exec(html)[1] };
}

test('the bot page lets the end of a long name wrap, even without spaces', async (t) => {
  const name = 'WestHarbourMaintenanceScheduleNorth';
  const { html } = await drawn(t, { name });
  assert.equal(/<h1 class="bot-page-name"[^>]*>([^<]*)<\/h1>/.exec(html)?.[1], name);
  const rule = /\.bot-page-name\s*\{([^}]*)\}/.exec(css('bot-page.css'))[1];
  assert.doesNotMatch(rule, /white-space:\s*nowrap|text-overflow:\s*ellipsis/, 'the heading hides the end of the bot name');
  assert.match(rule, /overflow-wrap:\s*anywhere/);
});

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

test('each picture is drawn as it is reckoned here: the moon and its light where the picture has them, and the near hills in the land\'s own tone', async (t) => {
  for (const [i, picture] of PICTURES.entries()) {
    const { moon, ridges, name } = picture, id = Array.from({ length: 200 }, (_, k) => `${k}`).find((k) => pictureOf(k) === picture);
    const { html, picture: got } = await drawn(t, i ? { id } : { main: true });
    assert.equal(got, name);
    const tag = (head) => { const all = html.match(new RegExp(`<${head}[^>]*>`, 'g')); assert.equal(all?.length, 1, `${name}: ${head}`); return (what) => new RegExp(` ${what}="([^"]*)"`).exec(all[0])?.[1]; };
    const [disc, face, glow] = [tag('circle'), tag('radialGradient id="bot-page-moon"'), tag('radialGradient id="bot-page-glow"')];
    for (const [what, its, r] of [['the moon', disc, moon.r], ['its face', face, moon.r], ['its light', glow, moon.glow]]) assert.deepEqual([its('cx'), its('cy'), its('r')].map(Number), [moon.x, moon.y, r], `${name}: ${what}`);
    assert.equal(disc('fill'), 'url(#bot-page-moon)');
    for (const k of ridges.keys()) {
      const stops = new RegExp(`<linearGradient id="bot-page-hill-${k + 1}"[^>]*>(.*?)</linearGradient>`).exec(html)[1];
      assert.deepEqual([...stops.matchAll(/stop-color:color-mix\(in srgb, var\(--(\w+)\) var\(--([\w-]+)\), var\(--bg\)\)/g)].map(([, tone, part]) => [tone, part]), ['hill', 'foot'].map((x) => [k ? 'land' : 'tone', `${x}-${k + 1}`]), `${name}, hill ${k + 1}`);
    }
  }
});

test('at night the near hills of Amber are red, and Yellow\'s a warm red-brown: a land of its own, redder and darker than the sky\'s tone', () => {
  for (const [tone, land] of [['amber', 'rgb(176 62 36)'], ['yellow', 'rgb(150 70 16)']]) {
    const its = ownNight(tone), [sky, near] = [its.tone, its.land].map(rgb);
    assert.equal(its.land, land); // chosen by eye: a change of it is looked at first
    assert.ok(near[1] / near[0] <= sky[1] / sky[0] - 0.1 && lum(near) < lum(sky), `${tone}: ${near} beside ${sky}`);
  }
  assert.equal(THEMES.dark.land, 'var(--tone)'); // all the others'
});

test('Amber\'s dusk is orange and Yellow\'s gold, neither olive nor brown, and by day their sun is seen', () => {
  const { moon, ridges } = PICTURES[0], over = [-300, -120, 140], named = { Yellow: 'Amber', Lemon: 'Yellow' };
  for (const [word, green] of [[LAB, 0.6], ['Yellow', 0.6], ['Lemon', 0.68]]) {
    // What a tone leaves out by day would be the night's of the same rule: each it sets at night is set by day too, by its own rule or by all's.
    assert.ok(Object.keys(ownNight(OWN[word])).every((k) => k in tokens(css('light.css'), `${LIGHT} .bot-page-band`)));
    for (const x of over) {
      const low = (plain) => band('dark', word === LAB ? 'Yellow' : word, PICTURES[0], plain).at(x, Math.min(height(ridges[0], x), 0.66 * HEIGHT) - 1), [r, g, b] = low(false), was = low(true);
      assert.ok(r >= 115 && (r - b) / r >= 0.75 && g / r <= green && was[1] / was[0] > green, `${named[word] ?? word}, low in the sky: ${[r, g, b].map(Math.round)}, and ${was.map(Math.round)} without`);
    }
  }
  // The morning is the bot's own colour, all of it but the sun and its light.
  assert.deepEqual([morning.tone, morning.land], ['var(--amber)', 'var(--amber)']);
  assert.deepEqual([THEMES.light.tone, THEMES.light.land, ownDay('yellow').tone, ownDay('yellow').land], ['var(--bot, var(--face))', 'var(--tone)', undefined, undefined]);
  assert.equal(THEMES.light.sun, 'var(--moon)'); // for all the others, and at night for all
  assert.ok([THEMES.dark, TONED.amber.dark, TONED.yellow.dark].every((t) => t.sun === 'var(--moon)'));
  assert.match(read('app/src/components/BotPageBand.tsx'), /<radialGradient id=\{own\('moon'\)\}[^>]*>(\s*<stop offset=\{?[^>]*light\([\d.]+, 'sun'\)\} \/>){3}/);
  for (const [word, asked, light] of [['Yellow', 2, 0.1], ['Lemon', 1.6, 0.05]]) for (const p of PICTURES) {
    const { moon: { x, y, r }, name } = p, { at } = band('light', word, p), sun = rgb(TONED[OWN[word]].light.sun), said = `${named[word]}, ${name}`;
    // The sun is darker than its light, so that it is seen, and its light is brightest beside it: outwards the sky is ever fuller.
    const out = Array.from({ length: 12 }, (_, i) => lum(at(x, y - r - 1 - (y - r - 1) * i / 11))), side = Array.from({ length: 12 }, (_, i) => at(x - r - 1 - 20 * i, y - r / 2)).map(lum);
    const beside = ratio(sun, at(x - r - 1, y - r / 2));
    assert.ok(beside >= asked, `${said}: the sun reads ${beside.toFixed(2)} on its light`);
    for (const line of [out, side]) assert.ok(line.every((v, i) => !i || v <= line[i - 1] + 0.002), `${said}: darker near the sun than farther out: ${line.map((v) => v.toFixed(2))}`);
    assert.ok(side[0] >= side.at(-1) + light, `${said}: no light round the sun: ${side.map((v) => v.toFixed(2))}`);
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
  assert.match(drawing, /<div className="bot-page-band" aria-hidden="true"/);
  assert.match(drawing, /focusable="false"/);
  assert.doesNotMatch(drawing, /tabIndex|on[A-Z]\w+=|<animate|<title|<text|href/);
  const sheet = css('bot-page.css');
  assert.match(sheet, /\.bot-page-band \{[^}]*pointer-events: none/);
  assert.doesNotMatch([...sheet.matchAll(/\.bot-page-band[^{]*\{([^}]*)\}/g)].map(([, body]) => body).join(), /animation|transition/);
  assert.match(sheet, /@media \(forced-colors: active\) \{ \.bot-page-band svg \{ display: none; \} \}/);
});
