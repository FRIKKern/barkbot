// The window at rest, and what the keyboard shows in the right panel, as measured in the pictures of Grok 1.11.1 (22 December
// 2026, dark, 1042 x 760, 1x): h-rest, h-oracle, t-12 and films/tabs. Read from the source: no browser.
// On the page: scripts/lib/card-look.mjs, message-ring.mjs and keyboard-ring.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations, lightRoot } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';
import { asAlone } from './lib/message-ring.mjs';

const css = (f) => read(`app/src/styles/${f}.css`);
const cards = css('cards'), rail = css('rail'), details = css('details'), light = css('light');

/** What the page's 18 is, some pixels under a box's foot, with these shades: a blur of b is a bell of b / 2. */
const bell = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2); return z < 0 ? (1 - e) / 2 : (1 + e) / 2; };
const shades = (text) => text.split(/,\s*(?![^(]*\))/).map((s) => /^0 (\d+)px (\d+)px rgb\(0 0 0 \/ ([\d.]+)\)$/.exec(s).slice(1).map(Number));
const under = (text, n) => shades(text).reduce((page, [down, blur, part]) => page * (1 - part * bell((down - n - 0.5) / (blur / 2))), 18);

test("a question's card and a file's have the real ones' shade, on a layer of its own that takes no press", () => {
  // [pixels under the foot, the grey there]
  const REAL = { '.qcard-box': [[0, 16], [2, 16], [4, 17], [7, 18]], '.file-box': [[0, 14], [2, 15], [5, 16], [9, 17], [14, 18]] };
  for (const [card, seen] of Object.entries(REAL)) {
    const its = declarations(cards, card), layer = declarations(cards, `${card}::before`);
    assert.equal(its.position, 'relative');
    assert.deepEqual([layer.content, layer.position, layer.inset, layer['border-radius'], layer['box-shadow'], layer['pointer-events']], ["''", 'absolute', '0', 'inherit', 'var(--shade)', 'none'], card);
    for (const [n, grey] of seen) assert.ok(Math.abs(under(its['--shade'], n) - grey) <= 0.8, `${card}, ${n} under it: ${under(its['--shade'], n).toFixed(1)}, the real one ${grey}`);
    // Half as strong in light, of the same offsets and blurs.
    const pale = shades(declarations(light, `${lightRoot} ${card}`)['--shade']);
    assert.deepEqual(pale, shades(its['--shade']).map(([down, blur, part]) => [down, blur, part / 2]), `${card} in light`);
  }
  assert.equal(declarations(cards, '.turn.far .qcard-box::before').content, 'none', 'none on a row the browser cuts at its edge');
  assert.equal(declarations(cards, '.turn.far .file-box::before').content, 'none', 'none on a row the browser cuts at its edge');
  assert.equal(declarations(cards, '.file-card:focus-visible .file-box::before')['box-shadow'], 'none', "none over the keyboard's ring round a file");
  // A closing card cuts what is in it: not its shade, which reaches 2 + 8 under it.
  const [down, blur] = shades(declarations(cards, '.qcard-box')['--shade'])[0];
  assert.ok(parseFloat(declarations(cards, '.qcard-box')['overflow-clip-margin']) >= down + blur);
  assert.match(cards, /@media print \{ \.qcard-box::before, \.file-box::before \{ display: none; \} \}/, 'no shade on paper');
});

test("a file's shade is not seen through the words right under it: a layer of their own look on a whole ground, on a screen only", () => {
  const words = declarations(cards, '.turn-attached + .turn > .bubble');
  assert.deepEqual([words.position, words.isolation], ['relative', 'isolate'], 'over the shade, and the layer stays in the bubble');
  const layer = declarations(/@media screen and \(forced-colors: none\) \{\n([\s\S]*?)\n\}/.exec(cards)?.[1] ?? '', '.turn-attached + .turn > .bubble::before');
  assert.deepEqual([layer.content, layer.position, layer.inset, layer['z-index'], layer['pointer-events']], ["''", 'absolute', '0', '-1', 'none']);
  assert.deepEqual([layer['background-color'], layer['background-image'], layer['box-shadow'], layer['border-radius']], ['var(--ground)', 'inherit', 'inherit', 'inherit']);
  // --ground is the bubble's own colour laid on the page, in both themes, so the layer looks as the bubble does elsewhere.
  const talk = css('transcript');
  for (const who of ['.bubble-assistant', '.bubble-user']) for (const [sheet, at, ink] of [[talk, who, '245 245 245'], [light, `${lightRoot} ${who}`, '17 17 17']]) {
    const own = declarations(sheet, at), ground = own['--ground'] ?? declarations(talk, who)['--ground'];
    const part = Number(/^color-mix\(in srgb, var\(--ink\) (\d+)%, var\(--bg\)\)$/.exec(ground)[1]) / 100;
    assert.equal(own['background-color'], `rgb(${ink} / ${part})`, at);
  }
});

test("the browser's rule for words under a file passes what rounding does and is red for a shade seen through them", () => {
  const row = (upper, lower, tall = 36) => ({ tall, upper, lower });
  // Read on Linux, dark, the bot's: the run of 26 December 2026.
  const alone = row([32.625, 32.875, 32, 32, 32], [28, 28, 28, 27.5, 27.625]);
  assert.ok(asAlone(alone, row([33, 33, 33, 33, 32.5], [28, 28, 28, 27.5, 27])).same, 'rounding: a little lighter at the top');
  // Reckoned, not read: the same bubble with no layer, the shade of --shade under it. In dark no row is more than 1 off, so the sum is what tells.
  assert.ok(!asAlone(alone, row([31.625, 31.875, 31, 31, 32], [28, 28, 28, 27.5, 27.625])).same, "the bot's, dark");
  assert.ok(!asAlone(row([60, 60, 59.75, 60, 59.5], [58, 58, 58, 58, 58]), row([59, 59, 58.75, 59, 58.5], [58, 58, 58, 58, 58])).same, 'yours, dark');
  assert.ok(!asAlone(row([246, 246, 246, 246, 246], [246, 246, 246, 246, 246]), row([234, 236, 237, 239, 240], [246, 246, 246, 246, 246])).same, "the bot's, light");
  // And for another colour, another height, and nothing read.
  assert.ok(!asAlone(alone, row(alone.upper.map((v) => v + 1.5), alone.lower.map((v) => v + 1.5))).same, 'lighter all over');
  assert.ok(!asAlone(alone, row(alone.upper, alone.lower, 58)).same, 'two lines');
  assert.ok(!asAlone(alone, null).same && !asAlone(null, alone).same, 'nothing read');
});

test('a bot with no look is the real one\'s grey, 119; the picture of its computer keeps the tint it was measured with', () => {
  assert.equal(declarations(css('base'), ':root')['--face'], 'rgb(119 119 119)');
  assert.equal(declarations(details, '.thumb')['--tint'], 'var(--bot, rgb(108 108 108))');
  assert.equal(declarations(details, `${lightRoot} .thumb`)['--tint'], 'var(--bot, var(--face))', 'light is as before');
});

test('the line under the main bot is as wide as a tile and a whole pixel at 1x, and the list starts at one place at 1x and at 2x', () => {
  const [, body] = /^\.rail-rule \{([^}]*)\}/m.exec(rail), at2 = Object.fromEntries([...body.matchAll(/([\w-]+): ([^;]+);/g)].map(([, k, v]) => [k, v]));
  const at1 = /@media \(max-resolution: 1dppx\) \{ \.rail-rule \{ height: ([\d.]+)px; margin-bottom: ([\d.]+)px; \} \}/.exec(rail)?.slice(1).map(Number);
  assert.equal(at2.width, declarations(rail, '.rail-tile').width);
  assert.equal(at2.height, '0.5px', 'as it was where a point has more than one pixel');
  assert.ok(at1, 'a rule for a screen of one pixel to a point');
  assert.equal(at1[0], 1);
  assert.equal(at1[0] + at1[1], parseFloat(at2.height) + parseFloat(at2.margin.split(' ')[2]));
});

test('the face is cut away 2 round the unread dot, down to what the tile lies on', () => {
  // A contrast theme draws a ring of its own for the same mark (forced-colors.mjs): the plain rules are read without it.
  const plain = rail.replace(/@media \(forced-colors: active\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  assert.equal(declarations(plain, '.unread')['box-shadow'], '0 0 0 2px var(--bg-rail)');
  assert.equal(declarations(rail, ".rail-tile[aria-current='page'] > .unread")['box-shadow'], '0 0 0 2px color-mix(in srgb, var(--ink) 8%, var(--bg-rail))');
  assert.equal(declarations(rail, ".rail-tile[aria-current='page']").background, 'var(--wash-08)', "the open tile's own ground is that 8%");
});

test("the keyboard on the bot's name draws the ring every control has, and a press of the mouse does not", () => {
  const ring = declarations(details, '.who-name:focus-visible:not([data-pressed])');
  assert.deepEqual([ring.outline, ring['outline-offset']], ['2px solid var(--focus)', '1px']);
  const field = /function BotName\([\s\S]*?\n\}\n/.exec(read('app/src/components/Details.tsx'))[0];
  assert.match(field, /data-pressed=\{pressed \? '' : undefined\}\s+onPointerDown=\{\(\) => setPressed\(true\)\}/);
  assert.match(field, /if \(document\.activeElement !== e\.currentTarget\) setPressed\(false\)/, 'forgotten when the field is left, not when another window comes in front');
});

test("under the pencil the bot's picture is as dark as the real one's: its 119 is 36 there, on the panel's 18", () => {
  const part = Number(/^\.who-face:hover > :is\(\.face, \.face-looks\),[^{]*\{ opacity: ([\d.]+); \}/m.exec(details)[1]), face = Number(/^rgb\((\d+) /.exec(declarations(css('base'), ':root')['--face'])[1]);
  assert.equal(Math.round(face * part + 18 * (1 - part)), 36);
});
