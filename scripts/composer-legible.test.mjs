// The composer read off its own stylesheets, in both themes, on the background each part is drawn on:
// Prompt's placeholder (whom you write to, or that a question can be answered here) is words, so it
// reads at 4.5:1 on the box; a waiting picture's remove button, shown on hover only, shows always on
// a touch screen (no pointer to rest on it), with a press of 24 at least, there and with a pointer.
// Settings' rows (settings.css) by the same reading: what a phone's 207 for a row does to words and controls.
// Node only: starts no browser.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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

test("a bot's name too long for the empty box ends in three dots on its one line", () => {
  const says = (prop) => value('.prompt:empty::before', prop, DARK);
  assert.deepEqual(['content', 'display', 'overflow', 'white-space', 'text-overflow'].map(says), ['attr(data-placeholder)', 'block', 'hidden', 'nowrap', 'ellipsis']);
});

test('the red line over the box and the one with Undo have the page\'s own ground behind them, so that no message is read through them, and are as wide as before', () => {
  const red = block(composer, '.convo > .composer-wrap .composer-refused');
  assert.deepEqual([red.background, red.padding, red.margin], ['var(--bg)', undefined, undefined]);
  // What Undo's has more of at its sides is taken back outside, and its height is the same.
  const was = block(composer, '.composer-undo'), undo = block(composer, '.convo > .composer-wrap .composer-undo');
  assert.equal(undo.background, 'var(--bg)');
  assert.deepEqual([was.margin, was.padding, undo.margin, undo.padding, undo['max-width']], ['0 -5px', '5px', '0 -10px', '5px 10px', 'calc(var(--column) + 10px)']);
});

test('behind the lines over the box the page\'s own colour goes over the whole width and down to the box, and the message fades out above them', () => {
  const all = '.composer-lines', lines = '.convo > .composer-wrap > .composer-lines', up = '.convo > .jump-dock + .composer-wrap > .composer-lines';
  const ground = block(composer, `${lines}:has(> :not(:empty))::before`), at = block(composer, all);
  // The lines stand 28 in from the conversation's sides: the ground takes those back.
  assert.deepEqual([at.left, at.right, ground.inset], ['28px', '28px', 'calc(-1 * var(--fade)) -20px calc(-1 * var(--foot, var(--up))) -28px']);
  assert.match(ground.background, /^linear-gradient\(transparent, .*, var\(--bg\) var\(--fade\)\)$/, 'from nothing to the whole of the page\'s colour, where the lines begin');
  const parts = [...ground.background.matchAll(/var\(--bg\) (\d+)%, transparent\) calc\(([\d.]+) \* var\(--fade\)\)/g)].map(([, much, where]) => [+where, +much]);
  assert.deepEqual(parts, [[0.25, 11], [0.5, 38], [0.75, 74]]);
  // Under the words, and nothing to press: the lines let the pointer through, and it has none of its own.
  assert.deepEqual([ground['z-index'], block(composer, lines).isolation, at['pointer-events'], ground['pointer-events']], ['-1', 'isolate', 'none', undefined]);
  // At the end the last words stand close above the lines, so nothing fades there; scrolled up it does.
  assert.deepEqual([block(composer, lines)['--fade'], block(composer, up)['--fade']], ['0px', '20px']);
});

test('the ground behind the lines leaves the conversation scroll bar clear', () => {
  const lines = block(composer, '.composer-lines'), bar = block(css('transcript.css'), '.convo-bar');
  const ground = block(composer, '.convo > .composer-wrap > .composer-lines:has(> :not(:empty))::before');
  const px = (v) => { assert.match(v, /^-?\d+px$/); return parseInt(v, 10); };
  const right = ground.inset.match(/^calc\(.*?\) (-?\d+px) calc\(/)[1];
  const clear = px(lines.right) + px(right), needed = px(bar.right) + px(bar.width);
  assert.ok(px(bar.width) > 0 && clear >= needed, `ground leaves ${clear}px, bar needs ${needed}px`);
});

test('the fade over the lines stays off Find\'s match and off a message reached by key, which stand 4 above them', () => {
  const foot = +/export const FOOT = (\d+)/.exec(readFileSync(new URL('../app/src/components/oneMessage.ts', import.meta.url), 'utf8'))[1];
  const find = block(composer, '.convo:has(> .find-bar) > .jump-dock + .composer-wrap > .composer-lines'), REACHED = '.convo > .transcript:has(:focus-visible, [data-reached], [data-landed]) ~ .jump-dock + .composer-wrap > .composer-lines', reached = block(composer, REACHED);
  for (const it of [find, reached]) assert.ok(parseFloat(it['--fade']) <= foot, `${it['--fade']} of ${foot}`);
  assert.equal(reached['--foot'], '0px', 'what has the focus under the lines is seen');
  // The mouse gives a message the focus too: nothing about the lines asks for the focus alone.
  assert.deepEqual(rules(composer).map(([s]) => s).filter((s) => s.includes('.transcript') && s !== REACHED), []);
});

test("the words on a file's card read at 4.5:1 also where its shimmer is brightest", () => {
  for (const [name, theme] of THEMES) {
    const card = over(colour(theme['--wash-10'], theme), colour(value('.attach-file-box', 'background-color', theme), theme));
    for (const ink of ['--ink', '--ink-66']) { const r = ratio(over(colour(theme[ink], theme), card), card); assert.ok(r >= 4.5, `${name}: ${ink} reads ${r.toFixed(2)}:1`); }
  }
});

test("on a touch screen the pencil on the bot's picture always shows, on a round of its own, and the picture is never darkened; with a pointer nothing changes", () => {
  const all = (media) => rules(css('details.css'), media), of = (list, s) => Object.assign({}, ...list.filter(([x]) => x.split(/,\s*(?![^(]*\))/).includes(s)).map(([, d]) => d)), mouse = all(), finger = all(touch);
  assert.equal(of(mouse, '.who-pencil .icon').opacity, '0'); assert.equal(of(mouse, '.who-pencil').background, undefined);
  assert.equal(of(mouse, '.who-face:hover > :is(.face, .face-looks)').opacity, '0.18', 'the pointer darkens it still');
  assert.equal(of(finger, '.who-pencil .icon').opacity, '1');
  const p = of(finger, '.who-pencil'), [left, top, width] = [p.left, p.top, p.width].map(parseFloat);
  assert.ok(left + width <= 64 && top + width <= 64 && left > 32 && top > 32, `at the lower corner, inside the press of 64: ${left}, ${top}`);
  assert.equal(finger.at(-1) && of(finger, '.who-face:is(:hover, [data-editing]) > :is(.face, .face-looks)').opacity, '1');
  const at = (s) => finger.findIndex(([x]) => x.startsWith(s)); assert.ok(at('.who-face:is(:hover, [data-editing]) >') > at('.who-face:hover >'), 'as heavy as what darkens it, and after it');
  for (const [name, theme] of THEMES) { const round = colour(p.background, theme), r = ratio(over(colour(p.color, theme), round), round); assert.ok(r >= 3, `${name}: the pencil reads ${r.toFixed(2)}:1`); }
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

test('with a pointer too the remove button takes a press of 24 at least, and leaves the next picture its own', () => {
  const pad = -parseFloat(value('.attach-pic-remove::after', 'inset', DARK) ?? '0'), gap = parseFloat(value('.composer-attachments', 'gap', DARK));
  assert.ok(parseFloat(value('.attach-pic-remove', 'width', DARK)) === 20 && 20 + 2 * pad >= 24, `20 drawn, the press is ${20 + 2 * pad} across`);
  assert.ok(pad - parseFloat(value('.attach-pic-remove', 'right', DARK)) < gap / 2, `it goes ${pad} past the button, and the next picture is ${gap} away`);
});

test('a waiting file: in a narrow window its card grows with its name, up to the whole row, and is half the row in a wide one as captured', () => {
  const card = (width) => Object.assign({}, ...rules(composer, (m) => width <= parseFloat(/max-width: ([\d.]+)px/.exec(m)?.[1] ?? '0')).filter(([s]) => s === '.attach-file').map(([, d]) => d));
  const half = 'calc((100% - 8px) / 2)';
  for (const width of [390, 720]) assert.deepEqual([card(width).width, card(width)['min-width'], card(width)['max-width']], ['fit-content', half, '100%'], `${width} wide`);
  assert.deepEqual([card(1040).width, card(1040)['max-width']], [half, undefined], 'oracle-file-waiting');
});

// ── Settings ──
const settings = css('settings.css'), source = (name) => readFileSync(new URL(`../app/src/components/overlays/${name}`, import.meta.url), 'utf8');
/** What settings.css says of a selector, its last word on each thing; `phone`: under 600 wide. */
const says = (selector, phone) => Object.assign({}, ...rules(settings, (m) => phone && /max-width: (599\.98|700)px/.test(m)).filter(([s]) => s.split(',').map((x) => x.trim()).includes(selector)).map(([, d]) => d));

test('Settings on a phone: the lists of Execution on this computer and Approvals stand under their words, not beside them', () => {
  assert.equal(says('.set-drow.stack', true)['flex-direction'], 'column');
  assert.equal(says('.set-drow.stack', false)['flex-direction'], undefined, 'and beside them on a wider window, as captured');
  for (const label of ['Execution on this computer', 'Approvals']) assert.match(source('SettingsPages.tsx'), new RegExp(`<DescRow label="${label}"[^\\n]* stack>`), `${label} is such a row`);
});

test('Settings on a phone: the buttons of the Computer, Permissions and Updates pages stand under their words too', () => {
  for (const row of ['.set-drow.stack', '.set-prow.stack']) assert.deepEqual([says(row, true)['flex-direction'], says(row, false)['flex-direction']], ['column', undefined], row);
  const pages = source('SettingsPages.tsx');
  for (const label of ["Update Bot's computer", "Reset Bot's Computer", 'App permissions']) assert.match(pages, new RegExp(`<(Desc|Plain)Row label="${label}"[^\\n]* stack>`), `${label} is such a row`);
  assert.match(pages, /<div className="set-drow stack">\s*<div>\s*<div className="set-label">[^]*?Version <bdi>/, 'Version, beside Check for updates, is such a row');
  assert.match(source('SettingsParts.tsx'), /`set-prow\$\{stack \? ' stack' : ''\}`/);
});

test('Settings on a phone: a long computer name takes two lines and moves the line under it down', () => {
  for (const part of ['.set-device-name', '.set-device-name > span:first-child']) {
    const { height, 'min-height': least } = says(part, true);
    assert.deepEqual([part, height, least], [part, undefined, '18px']);
  }
  const name = says('.set-device-name > span:first-child');
  assert.deepEqual([name['line-height'], name['overflow-wrap']], ['18px', 'anywhere'], 'one line is 18 as captured, and a name with no space breaks');
});

test('Settings: the words of a list stay on one line in its button, and on a phone longer ones go under their label', () => {
  assert.equal(says('.set-select > span')['white-space'], 'nowrap');
  const row = says('.set-row:has(.set-select):not(.stack)', true), [across, beside] = (row.gap ?? '').split(' ').map(parseFloat);
  assert.deepEqual([row['flex-wrap'], row.height, row['min-height']], ['wrap', 'auto', '48px'], 'one line is 48 as captured');
  assert.ok(across > 0 && beside >= 8, `${row.gap}`);
  assert.equal(says('.set-row', true).gap, '12px', 'a switch keeps its 12 from the words');
});

test('Settings: the picture beside Get started never shows a part of a tile, however narrow the window leaves it', () => {
  // The picture's tiles, each 32 with 7 between (Settings.tsx promoLogos), in a picture `wide` wide.
  const count = /const promoLogos = \[\n([^]*?)\n\]\n/.exec(source('Settings.tsx'))[1].split('\n').length;
  const at = (selector, wide) => Object.assign({}, ...rules(settings, (m) => /^@container promo/.test(m) && wide <= parseFloat(/max-width: ([\d.]+)px/.exec(m)[1])).filter(([s]) => s === selector).map(([, d]) => d));
  assert.equal(at('.set-promo-art', 250).container, 'promo / inline-size');
  assert.deepEqual([at('.set-promo-logos', 250).left, at('.set-promo-logos', 250)['justify-content'], at('.set-promo-logos', 250).transform], ['51px', undefined, undefined], 'as captured where there is room');
  // 73.5 at 320 and 86 at 390, as measured in the pictures.
  for (const wide of [73.5, 86, 120, 156, 157, 180, 199, 200, 250]) {
    const row = at('.set-promo-logos', wide), hidden = at('.set-promo-logos > :is(:first-child, :last-child)', wide).display === 'none';
    const n = hidden ? count - 2 : count, long = (n * 32 + (n - 1) * parseFloat(row.gap)) * +(/scale\(([\d.]+)\)/.exec(row.transform ?? '')?.[1] ?? 1);
    const left = row['justify-content'] === 'center' ? (wide - long) / 2 : parseFloat(row.left);
    assert.ok(n >= 2 && left >= 0 && left + long <= wide, `${wide} wide: ${n} tiles from ${left} to ${left + long}`);
  }
});

test("the panel's sleeping computer: with movement off every z stands whole inside the picture, and with it on nothing is changed", () => {
  const still = (m) => /prefers-reduced-motion: reduce/.test(m), z = (media) => Object.assign({}, ...rules(css('details.css'), media).filter(([s]) => s === '.sleeper-z').map(([, d]) => d));
  assert.equal(z().top, '-7px', 'as recorded');
  const thumb = block(css('details.css'), '.thumb'), box = block(css('details.css'), '.sleeper'), top = (parseFloat(thumb.height) - parseFloat(box.height)) / 2 + parseFloat(z(still).top);
  // Held anywhere on its way: it rises 12 at most and grows from 0.6 to 1 about its middle, 5.5 down; the letter itself begins 3 down in its line of 11.
  for (let i = 0; i <= 10; i++) { const u = i / 10, high = top - 12 * u + 5.5 - 2.5 * (0.6 + 0.4 * u); assert.ok(high >= 0, `${u} of the way: its top is ${high.toFixed(1)} from the picture's`); }
});

test('Settings, Bots in the rail: a name stands 10 from its picture, as a row\'s words from their icon', () => {
  assert.equal(says(".set-label:has(> [class*='face'])").gap, '10px');
});

test('Settings: in a short window the last section scrolls into reach without squeezing the buttons below 24px', () => {
  const nav = says('.set-nav', true), tab = says('.set-tab', true);
  assert.equal(nav['overflow-y'], 'auto', 'the section list must scroll inside the clipped dialog');
  assert.ok(parseFloat(tab['min-height']) >= 24, 'each section keeps a full pointer target');
});

test('Settings: the sections give way to the matches, but never where the search field is not drawn', () => {
  const tab = '.set-nav[data-searching] .set-tab';
  assert.equal(says(tab).display, 'none');
  assert.equal(says(tab, true).display, 'flex');
  for (const part of ['.set-search', '.set-hits']) assert.equal(says(part, true).display, 'none', part);
});

test('Settings on a phone: a computer\'s line that takes two lines moves what is under it down', () => {
  for (const [part, tall] of [['.set-device-state', '19.5px'], ['.set-device-state > span', '18px'], ['.set-device', '57.5px'], ['.set-device > div', '57.5px']]) {
    const { height, 'min-height': least } = says(part, true);
    assert.deepEqual([part, height, least], [part, undefined, tall], 'one line stands as captured, and it may grow');
  }
});

test('Settings: a row\'s words keep clear of its switch or list', () => {
  for (const row of ['.set-row', '.set-drow', '.set-prow']) assert.ok(parseFloat(says(row, true).gap) >= 12, `${row}: ${says(row, true).gap ?? 'no gap'}`);
});

test('Settings: Copy email address takes a press of 24 at least round the 20 drawn, and none of the address', () => {
  const button = says('.set-copy'), press = says('.set-copy::after'), pad = -parseFloat(press.inset ?? '0');
  assert.deepEqual([button.width, button.height, button.position, press.position], ['20px', '20px', 'relative', 'absolute']);
  assert.ok(20 + 2 * pad >= 24, `the press is ${20 + 2 * pad} across`);
  assert.ok(pad <= parseFloat(says('.set-email').gap), 'the address stands further away than the press goes');
});

test('small words and switches take a press of 24 at least, and look as before', () => {
  for (const [file, selector, press, high] of [
    ['views.css', '.ca-viewall', '.ca-viewall::after', 20], ['views.css', '.avatar-reset', '.avatar-reset::after', 22], ['views.css', '.ca-elsewhere', '.ca-elsewhere::after', null],
    ['settings.css', '.set-switch', '.set-switch::after', 20], ['voice.css', '.slider-track', '.slider-track::before', 20],
    ['transcript.css', '.chat-retry', '.chat-retry:not(.kept-again)::after', null], ['composer.css', '.composer-undo button', '.composer-undo button::after', null],
  ]) {
    const one = (s) => Object.assign({}, ...rules(css(file)).filter(([h]) => h.split(', ').includes(s)).map(([, d]) => d)), drawn = one(selector), round = one(press);
    if (high) assert.equal(drawn.height, `${high}px`, `${selector} is drawn as before`);
    assert.deepEqual([drawn.position, round.position, round.content], ['relative', 'absolute', "''"], selector);
    const tall = (high ?? 18) - 2 * parseFloat(round.inset);
    assert.ok(tall >= 24, `${selector}: a press of ${tall}`);
  }
  // Undo's line cuts what goes outside it: the press stays in the room it has there.
  assert.ok(parseFloat(block(composer, '.composer-undo').padding) >= -parseFloat(block(composer, '.composer-undo button::after').inset));
});

test('Mark up leaves a 32px icon clear of the pens in a 300px window', () => {
  const sheet = css('viewer.css');
  // 60 above the stage, the box and its gaps below, then the 61 for the strip.
  const room = 300 - parseFloat(block(sheet, '.viewer-media').padding) - 53 - 22;
  const all = rules(sheet, (head) => {
    const limit = head.match(/^@container marking \(max-height: ([\d.]+)px\)$/);
    return !!limit && room <= Number(limit[1]);
  });
  const style = (selector) => Object.assign({}, ...all.filter(([s]) => s === selector).map(([, d]) => d));
  const tools = style('.markup-tools'), thumb = style('.viewer-thumb');
  const stage = room - parseFloat(style('.viewer-strip')['margin-top']) - parseFloat(thumb.height);
  const fit = style('.viewer-stage:not(.zoomed):not(.scaled):has(> img)');
  const rows = fit['grid-template-rows'] ?? fit['grid-template'];
  const [above, below] = [...rows.matchAll(/minmax\(([\d.]+)(?:px)?, 1fr\)/g)].map((m) => Number(m[1]));
  const top = 60 + Math.max(above, Math.min((stage - 32) / 2, stage - 32 - below));
  const bottom = parseFloat(tools.top) + parseFloat(style('.markup-word').height) + 2 * (parseFloat(tools['padding-block'] ?? tools.padding) + 1);
  assert.ok(bottom <= top, `the pens reach ${bottom}, the icon starts at ${top}`);
  assert.equal(style('.viewer-media:has(> .markup-canvas)').container, 'marking / size');
  assert.equal(stage, 104, 'the picture keeps its fitted size');
});

test("the line under Mark up's bar stays 16 inside the window whatever its length", () => {
  const said = block(css('viewer.css'), '.markup-said');
  assert.deepEqual([said.left, said.transform, said.width, said['max-width'], said['overflow-wrap']], ['50%', 'translateX(-50%)', 'max-content', 'calc(100% - 32px)', 'anywhere']); // without max-content it would be half the window wide
  assert.equal(said['white-space'], undefined, 'it may take another line');
});

test("a window is no higher than the screen that is seen: a phone's toolbars take of 100vh", () => {
  for (const [file, selector] of [['overlays.css', '.dialog'], ['overlays.css', '.shortcuts'], ['views.css', '.view'], ['mobile.css', '.mobile']]) assert.equal(block(css(file), selector)['max-height'], 'calc(100dvh - 32px)', selector);
  assert.match(block(css('voice.css'), '.voice-picker')['--foot'], /100dvh/);
});

test('a phone with 144px above the keyboard has room for Prompt and Send', () => {
  // The scroll box can shrink to its padding, even with min-height: 0. The composer needs one row and its bottom inset.
  const [top, , bottom] = block(css('transcript.css'), '.transcript').padding.split(' ').map(parseFloat);
  const box = parseFloat(block(composer, '.composer')['min-height']);
  const inset = parseFloat(block(composer, '.composer-wrap').padding.split(' ')[2]);
  const least = (height) => {
    const small = rules(css('phone.css'), (m) => height <= parseFloat(/max-height: ([\d.]+)px/.exec(m)?.[1]));
    const foot = small.find(([s]) => s === '.convo > .transcript')?.[1]['padding-bottom'];
    return top + (foot === undefined ? bottom : parseFloat(foot)) + box + inset;
  };
  assert.ok(least(144) <= 144, `Prompt and Send need ${least(144)}px with only 144px above the keyboard`);
  assert.equal(least(700), 188, 'the tall phone keeps both transcript insets');
});

test('a phone, which has no Command+F, opens Find from the panel: beside the gear, where Library has Search; so does a tablet held upright, and nothing wider', () => {
  const at = (w) => inWidth('phone.css', '.close.convo-find', w);
  const touch = rules(css('phone.css'), (m) => /hover: none/.test(m)).filter(([s]) => s === '.close.convo-find').at(-1)[1];
  assert.deepEqual([touch.display, touch.left, touch.right], ['grid', at(390).left, 'auto']);
  assert.match(css('phone.css'), /@media \(max-width: 791\.98px\) and \(hover: none\) \{ \.close\.convo-find/, 'only where the panel lies over the conversation, and with nothing to hover with');
  assert.deepEqual([320, 390, 599].map((w) => [at(w).display, at(w).left, at(w).right]), Array(3).fill(['grid', block(css('library.css'), '.close.lib-search').left, 'auto']));
  assert.ok(rules(css('phone.css')).some(([s, d]) => s.split(', ').includes('.close.convo-find') && d.display === 'none'), 'from 600 up it is not drawn');
  // Between 600 and 792 the panel has what the rail (88) and the conversation (424) leave, and never less than the gear, Find and Close need.
  const panel = (w) => { const set = rules(css('phone.css'), (m) => /-width/.test(m) && w >= parseFloat(/min-width: ([\d.]+)px/.exec(m)?.[1] ?? '0') && w <= parseFloat(/max-width: ([\d.]+)px/.exec(m)?.[1] ?? 'Infinity')).filter(([s, d]) => s === '.app' && d['--panel']).at(-1)?.[1]['--panel']; return set ? parseFloat(set) : w - 88 - 424; };
  for (const w of [600, 620, 651, 659, 660, 720, 791]) assert.ok(panel(w) - 12 - 36 >= parseFloat(touch.left) + 36 + 8, `${w}: the panel is ${panel(w)} wide, and Find lies under Close`);
  const tsx = readFileSync(new URL('../app/src/components/Details.tsx', import.meta.url), 'utf8');
  assert.match(tsx, /className="close convo-find"\s+aria-label="Find in conversation"\s+onClick=\{\(\) => \{\s+onClose\?\.\(\)\s+window\.dispatchEvent\(new Event\(FIND_EVENT\)\)/, 'the sheet goes first');
});

test("in a window 600 to 792 wide, with a finger or a mouse, the panel's Hide stands clear of Suggested and Create a routine is whole; at 720 and wider, and on a phone, all is as it was", () => {
  const at = (w, part) => Object.assign({}, ...rules(css('phone.css'), (m) => /-width/.test(m) && !/hover|pointer|reduce/.test(m) && w >= parseFloat(/min-width: ([\d.]+)px/.exec(m)?.[1] ?? '0') && w <= parseFloat(/max-width: ([\d.]+)px/.exec(m)?.[1] ?? 'Infinity')).filter(([s]) => s === part).map(([, d]) => d));
  const HIDE = '.section-title > .section-hide', ROW = '.section:has(.section-hide) .row', LABEL = '.section:has(.section-hide) .row-label';
  const SUGGESTED = 68, WORD = 27, CREATE_A = 54, WHOLE = 106; // as drawn in our font: 13/18, and 12/16 for Hide
  for (const w of [600, 620, 659, 660, 671, 700, 719, 720, 750, 791]) {
    const panel = parseFloat(at(w, '.app')['--panel'] ?? w - 88 - 424), card = panel - 2 * 16, row = at(w, ROW), [, right, , left] = (row.padding ?? '0 12 0 12').split(' ').map(parseFloat);
    assert.ok(card - parseFloat(at(w, HIDE).right ?? '6') - 6 - WORD - (12 + SUGGESTED) >= 8, `${w}: Hide is clear of Suggested`); // 6: Hide's own padding; 12: the title's
    const room = card - 1 - 2 * 4 - left - 16 - 10 - right, folds = at(w, LABEL)['white-space'] === 'normal' && row.height === 'auto';
    assert.ok(room >= (folds ? CREATE_A : WHOLE), `${w}: Create a routine has ${room}`);
    if (folds) assert.equal(row['min-height'], '36px', 'no lower than before');
  }
  for (const w of [390, 599, 720, 791, 792, 1042]) for (const part of [HIDE, ROW, LABEL]) assert.deepEqual(at(w, part), {}, `${w}: ${part}`);
  assert.deepEqual([600, 659, 660, 720].map((w) => at(w, '.app')['--panel']), ['148px', '148px', undefined, undefined]);
});

test('on a touch screen every field a person writes in has letters of 16 or more, in a line and a row as high as before; with a mouse nothing changes', () => {
  const files = [...readFileSync(new URL('../app/src/styles.css', import.meta.url), 'utf8').matchAll(/@import '\.\/styles\/([\w-]+\.css)'/g)].map(([, f]) => f); // in the order they weigh
  const of = (selector, media) => Object.assign({}, ...files.flatMap((f) => rules(css(f), media).filter(([s]) => s.split(', ').includes(selector)).map(([, d]) => d)));
  const touch = (m) => /pointer: coarse/.test(m), mouse = () => false;
  for (const field of ['.find-field', '.lib-search-field', '.new-bot-name', '.bot-page-line', '.switcher-field', '.set-search input', '.ca-search input']) {
    const t = of(field, touch), m = of(field, mouse);
    assert.equal(t['font-size'], '16px', field);
    assert.deepEqual([t.height, t['line-height'], t.padding], [m.height, m['line-height'], m.padding], field);
    assert.notEqual(m['font-size'], '16px', `${field} with a mouse`);
  }
  assert.deepEqual([of('.prompt', touch), of('.prompt', mouse)].map((d) => [d['font-size'], d['line-height']]), [['max(16px, var(--text) - 1px)', 'calc(var(--text) + 5px)'], ['calc(var(--text) - 1px)', 'calc(var(--text) + 5px)']]);
  assert.ok(parseFloat(of('.who-name', mouse)['font-size']) >= 16);
});

test("the picture viewer's box stands over a phone's home bar, and the picture's room is less by as much", () => {
  const its = (selector) => block(css('viewer.css'), selector), bar = 'env(safe-area-inset-bottom, 0px)';
  assert.equal(its('.viewer-composer').bottom, `calc(8px + ${bar})`);
  assert.equal(its('.viewer')['--under'], `calc(var(--box) + 22px + ${bar})`);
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

test('Settings: the words for a screen reader alone scroll with the page\'s list, so the window round it has nothing to scroll', () => {
  // Out of the flow, they belong to the nearest holder with a place of its own: .set-page is one, outside the list. Without .set-body as one
  // they stood below the window's foot there, and landing on them (a screen reader, a search in the page) moved Close and the sections away.
  assert.match(source('MicTest.tsx'), /className="sr-only set-mic-said" role="status"/, 'the Microphone Test\'s answer is such words');
  assert.equal(says('.set-page').position, 'relative');
  assert.match(source('Settings.tsx'), /<div className="view-scroll">\s*<div ref=\{body\} className="set-body">/, 'the list is right round .set-body');
  assert.equal(says('.set-body', true).position, 'relative');
});

test('Settings on a phone: a plain row\'s label that takes two lines moves the line under it down', () => {
  const { height, 'min-height': least } = says('.set-plabel', true);
  assert.deepEqual([height, least], [undefined, '18px'], 'one line is 18 as captured, and it may grow');
});

test('A sent file on a phone takes the room its message\'s actions leave, and they stand at its edge; wider, it is as captured', () => {
  const cards = css('cards.css'), transcript = css('transcript.css');
  const at = (text, selector, prop, phone) => rules(text, (m) => phone && /max-width: 599\.98px/.test(m)).filter(([s, d]) => s === selector && d[prop] !== undefined).at(-1)?.[1][prop];
  for (const [phone, wide] of [[false, 'clamp(220px, 50%, 354px)'], [true, 'clamp(220px, 100% - 64px, 280px)']]) {
    assert.equal(at(cards, '.file-card', 'width', phone), wide);
    assert.equal(at(transcript, '.turn-user .file-stack > .msg-actions', 'right', phone), wide, 'your own: at the card\'s left edge');
    assert.equal(at(transcript, '.turn-assistant .file-stack > .msg-actions', 'left', phone), wide, 'the bot\'s: at its right edge');
  }
  const action = rules(transcript).find(([s, d]) => s === '.msg-action' && d.width)?.[1].width;
  assert.ok(2 * parseFloat(action) + 2 + 6 <= 64, `two actions of ${action}, 2 apart and 6 from the card, have their room`);
});

// ── Rows of words beside a button or a switch, in a small window ──
/** What a stylesheet says of a selector in a window this wide: every rule outside @media, and those whose max-width reaches it. */
const inWidth = (file, selector, width) => Object.assign({}, ...rules(css(file), (m) => /max-width/.test(m) && width <= parseFloat(/max-width: ([\d.]+)px/.exec(m)[1])).filter(([s]) => s.split(/,(?![^(]*\))/).map((x) => x.trim()).includes(selector)).map(([, d]) => d));

test("the panel's Bot's computer: the picture keeps its 64 by 40, and in a narrow panel the words take a line more, and are read whole", () => {
  const at = (part, w) => inWidth('details.css', part, w);
  assert.deepEqual([at('.thumb', 700).width, at('.thumb', 700).height, at('.computer > .thumb', 700).flex], ['64px', '40px', 'none'], 'never pressed together');
  for (const w of [600, 700, 720, 791]) {
    assert.deepEqual([at('.computer', w)['flex-wrap'], at('.computer', w).height, at('.computer', w)['min-height']], ['wrap', 'auto', '52px'], `${w}: the row grows`);
    assert.deepEqual([at('.computer-text', w)['white-space'], at('.computer-text', w).width], ['normal', 'min-content'], `${w}: the words wrap, and the picture goes under them before one is cut`);
  }
  assert.deepEqual([at('.computer', 1040).height, at('.computer', 1040).padding, at('.computer-text', 1040).flex, at('.computer-text', 1040)['white-space']], ['52px', '0 8px', '1 0 auto', 'nowrap'], 'as captured');
});

test("a sent file's name has the empty room at its card's end under 720; from there up it is as captured", () => {
  const slot = (w) => inWidth('cards.css', '.file-actions', w);
  for (const w of [320, 390, 700]) assert.equal(slot(w).display, 'none', `${w}`);
  for (const w of [720, 1040]) assert.deepEqual([slot(w).display, slot(w).width], [undefined, '36px'], `${w}`);
  // The narrowest card is 220: 16 at each end, the page 40, and 10. "garden notes.txt" is 111 in our font.
  assert.ok(220 - 32 - 40 - 10 >= 111);
});

test('Find in file leaves the first match clear, even at the right edge of line one', () => {
  for (const w of [1040, 390, 389, 320]) {
    const at = (part) => inWidth('cards.css', part, w);
    const bar = at('.reader-find'), text = at('.reader-text');
    const bottom = parseFloat(bar.top) + parseFloat(bar.height);
    const top = parseFloat(at('.reader-top').height) + parseFloat(at('.reader-find + .reader-text')['margin-top'] ?? 0);
    const first = top + parseFloat(text.padding);
    assert.ok(first >= bottom, `${w}: line one starts at ${first}px under Find ending at ${bottom}px`);
    assert.ok(top >= bottom, `${w}: a scrolled line also clears Find`);
    assert.equal(parseFloat(text['margin-top'] ?? 0), 0, `${w}: no gap with Find closed`);
  }
});

test('the file reader under 390: the name has a row with Close alone, and Copy and Download stand under it as large as before', () => {
  const at = (part, w) => inWidth('cards.css', part, w), px = (v) => parseFloat(v);
  for (const w of [320, 360, 389]) {
    assert.deepEqual([at('.reader-top', w)['flex-wrap'], at('.reader-title', w).flex, at('.reader-actions', w).display], ['wrap', '1 0 calc(100% - 44px)', 'contents'], `${w}`);
    assert.ok(w - 12 - 20 - 44 >= 111, `${w}: room for "garden notes.txt"`);
    assert.deepEqual([at('.reader-top .viewer-round', w).order, at('.reader-top .reader-button', w).order], ['1', '2'], 'Close ends the first row');
    assert.ok(px(at('.reader-top', w).height) >= 38 + 8 + 36, `${w}: room for both rows`);
    assert.ok(px(at('.reader-find', w).top) >= px(at('.reader-top', w).height), `${w}: Find in file is under them`);
    assert.deepEqual([at('.reader-button', w).height, at('.reader-button', w).padding], ['36px', '0 14px']);
  }
  assert.deepEqual([at('.reader-top', 390).height, at('.reader-top', 390)['flex-wrap'], at('.reader-actions', 390).display, at('.reader-find', 390).top], ['60px', undefined, 'flex', '68px'], 'at 390 as before');
});

test('Connect apps: what an app of This Mac does is read whole, on more lines where the two columns are narrow, and on one as captured', () => {
  const says = (w) => [inWidth('views.css', '.ca-open-mac .ca-name > .ca-desc', w)['white-space'], inWidth('views.css', '.ca-app', w).height, inWidth('views.css', '.ca-open', w).height];
  for (const w of [320, 390, 700, 701, 760, 842, 900]) assert.deepEqual(says(w), ['normal', 'auto', 'auto'], `${w}`);
  assert.deepEqual(says(1040), [undefined, '64px', '40px']);
  // Over 900 the longest, "Look up the people you ask about", has its 196 on one line, in half of the page beside its picture and Connect.
  assert.ok((901 - 32 - 2 - 64 + 24 - 8) / 2 - 24 - 50 - 12 - 96.9 >= 196);
});

test('Connect apps: one app to a row where two leave no room for a name, and the longest name is whole or on two lines', () => {
  const cols = (w) => /repeat\(2,/.test(inWidth('views.css', '.ca-grid', w)['grid-template-columns']) ? 2 : 1;
  assert.deepEqual([320, 390, 600, 700, 720, 1040].map(cols), [1, 1, 1, 1, 2, 2]);
  // Picture 40, 10, the name, 12, Connect 96.9, and 12 at each end; the list goes 12 past the page's side on both.
  const room = (w) => { const side = parseFloat(inWidth('views.css', '.ca-body', w)['padding-inline'] ?? '32'), page = Math.min(900, w - 32) - 2 - 2 * side + 24; return (cols(w) === 2 ? (page - 8) / 2 : page) - 24 - 50 - 12 - 96.9; };
  const LONGEST = 104, WORD = 67; // Google Calendar; Reminders, the longest that has no space (13/18 at 500, in our font)
  for (const w of [390, 480, 600, 700, 701, 720]) assert.ok(room(w) >= LONGEST, `${w}: ${room(w).toFixed(1)} for the name`);
  for (const w of [320, 359, 360]) {
    assert.ok(room(w) >= WORD, `${w}: ${room(w).toFixed(1)} for a word`);
    for (const name of ['.ca-name > span > span', '.ca-open-mac .ca-name > span:not(.ca-desc)']) assert.equal(inWidth('views.css', name, w)['white-space'], 'normal', `${w}: ${name}`);
  }
});

test('Connect apps on a phone: the search has the row to itself and its words are whole; Your plugins is never laid over the title', () => {
  const at = (selector, w) => inWidth('views.css', selector, w);
  assert.deepEqual([at('.ca-search', 390).flex, at('.ca-search-row', 390)['flex-wrap'], at('.ca-search-row', 390).height], ['1 0 100%', 'wrap', 'auto']);
  assert.deepEqual([at('.ca-search', 720).flex, at('.ca-search-row', 720).height, at('.ca-search', 390).height, at('.ca-templates', 390).height], ['1', '32px', '32px', '32px'], 'as captured from 600 up');
  // "Search across apps and skills" is 200.5 in our font; 41 goes to the edges, the glass and what is round them.
  for (const w of [320, 360, 390]) { const side = parseFloat(at('.ca-body', w)['padding-inline'] ?? '32'); assert.ok(w - 34 - 2 * side - 41 >= 200.5, `${w}: ${w - 75 - 2 * side}`); }
  // On a touch screen the letters are 16, and the words 229; the glass and what parts it from them are 20.
  const glass = (w) => rules(css('phone.css'), (m) => /pointer: coarse/.test(m) && w <= parseFloat(/max-width: ([\d.]+)px/.exec(m)?.[1] ?? 'Infinity')).find(([s]) => s === '.ca-search > .icon')?.[1].display !== 'none';
  for (const w of [320, 335, 344, 360, 390]) { const room = w - 34 - 2 * parseFloat(at('.ca-body', w)['padding-inline']) - (glass(w) ? 41 : 21); assert.ok(room >= 229, `${w}, touch: ${room}`); }
  assert.ok(glass(360), 'where there is room the glass stays');
  assert.deepEqual([at('.ca-plugins-wrap', 390).position, at('.ca-title', 390)['flex-wrap'], at('.ca-title', 390).height], ['static', 'wrap', 'auto']);
  assert.equal(at('.ca-plugins-wrap', 720).position, 'absolute');
  assert.equal(at('.ca-templates-menu', 320)['max-width'], '100%', 'the list of templates stays in the window');
});

test('Connect apps on a phone: the first app is met above the middle, the filters whole and in their order, and Close is never under a scrolled row', () => {
  const at = (selector, w) => inWidth('views.css', selector, w), px = (v) => parseFloat(v);
  // The filters' widths in our font, More last; they wrap, and none is cut or scrolled sideways.
  const FILTERS = [35, 48, 148, 95, 120, 118, 118, 71];
  const top = (w) => {
    const page = w - 34 - 2 * px(at('.ca-body', w)['padding-inline'] ?? '32'), cats = at('.ca-cats', w), title = at('.ca-title', w), gap = px(cats.gap);
    assert.deepEqual([cats['flex-wrap'], cats['overflow-x'], at('.ca-cat', w).height], ['wrap', undefined, '28px']);
    let lines = 1, x = -gap;
    for (const f of FILTERS) if ((x += gap + f) > page) lines++, x = f;
    const head = at('.connect-apps .ca-head', w).display === 'none' ? 0 : 48 + 4, [over, side, under] = (title.padding ?? '0 0 0 0').split(' ').map(px);
    const twoLines = (side ? w - 34 - 16 - side : page) < 115 + 8 + 165; // "Connect apps", and Your plugins beside it
    return head + over + 24 + (twoLines ? 2 + 24 : 0) + under + px(at('.ca-tools', w)['margin-top']) + 32 + 8 + 32 + px(at('.ca-tools', w).gap)
      + lines * 28 + (lines - 1) * gap + px(at('.ca-sections', w)['margin-top'] ?? at('.ca-sections', w).margin) + 34 + px(at('.ca-grid', w)['margin-top']);
  };
  assert.ok(top(390) <= 298, `390: ${top(390)}, and it was 290 before the line under More got more air under it than over it`);
  assert.ok(top(390) <= 666 / 2, `390: the first app is ${top(390)} down of 666`);
  assert.ok(top(320) <= 358, `320: ${top(320)}`);
  assert.equal(at('.connect-apps .ca-head', 390).display, 'none');
  const title = at('.ca-title', 390);
  assert.deepEqual([title.position, title.top, title['--ground'], title.background], ['sticky', '0', 'var(--bg-raised)', 'var(--bg-raised)'], 'the title covers what scrolls under it');
  assert.ok(px(title.padding.split(' ')[1]) >= 46 && at('.connect-apps .ca-close', 390)['z-index'] > title['z-index'], 'and Close has its corner');
  const list = at('.ca-templates-menu', 390)['z-index'];
  assert.ok(+list > 0 && +title['z-index'] > +list, 'the open list of Bot templates lies over the apps, and goes under the title as it scrolls');
  // From 600 up as captured.
  assert.deepEqual([at('.ca-head', 720).height, at('.ca-body', 720).padding, at('.ca-title', 720).position, at('.ca-tools', 720).gap, at('.ca-cats', 720).gap], ['48px', '4px 32px 32px', 'relative', '12px', '8px']);
});

test('Connect apps: after a scroll the answer to View all fits above the list, clear of Close', () => {
  const tsx = source('ConnectApps.tsx'), sheet = css('views.css');
  const head = block(sheet, '.ca-head'), close = block(sheet, '.ca-close');
  const note = block(sheet, '.ca-note-view');
  const wide = rules(sheet, (m) => m === '@media (min-width: 600px)');
  const pinned = wide.find(([s]) => s === '.ca-note-view[data-scrolled]')?.[1];
  assert.ok(pinned, 'the desktop reply needs a place outside the scrolling list');
  assert.match(tsx, /className="view-scroll" onScroll=\{\(e\) => setScrolled\(e\.currentTarget\.scrollTop > 0\)\}/);
  assert.match(tsx, /className="ca-note ca-note-view" data-scrolled=\{scrolled \|\| undefined\}/);
  assert.equal(pinned.position, 'fixed');
  assert.match(block(sheet, '.view').transform, /translate/, 'the dialog anchors the fixed reply');
  assert.ok(parseFloat(pinned.top) >= 0 && parseFloat(pinned.top) + parseFloat(note['line-height']) <= parseFloat(head.height));
  assert.ok(parseFloat(pinned.right) >= parseFloat(close.right) + parseFloat(close.width));
});

test('Connect apps on a phone: Your plugins, More and View all answer under what was pressed, in room that is there, and are read aloud once', () => {
  const tsx = source('ConnectApps.tsx'), at = (selector, w) => inWidth('views.css', selector, w);
  assert.match(tsx, /const Near = [^\n]*aria-hidden="true" className="ca-note ca-note-near">\{`\$\{name\} is not in BarkBot yet`\}/);
  assert.match(tsx, /\{near\('Your plugins'\)\}\s*<\/div>\s*<div className="ca-tools">/, 'in the title row');
  assert.match(tsx, /<\/button>\s*\{near\('More'\)\}\s*<\/div>/, 'under the filters');
  assert.match(tsx, /onClick=\{notYet\('View all'\)\}>View all<\/button>\}\s*\{s\.viewAll && near\('View all'\)\}\s*<\/div>/, 'under the section\'s head');
  assert.deepEqual([600, 720, 1040].map((w) => at('.ca-note-near', w).display), ['none', 'none', 'none']);
  for (const w of [320, 390, 599]) {
    assert.equal(at('.ca-note-near', w).display, 'block');
    assert.equal(at('.ca-note-view', w)['clip-path'], 'inset(50%)', 'the title row\'s own is not seen as well');
    for (const holder of ['.ca-title', '.ca-cats', '.ca-sec-head']) assert.match(at(holder, w).position ?? '', /relative|sticky/, holder);
    assert.equal(at('.ca-note', w).position, 'absolute', 'nothing moves for it');
    // Air over and under a line of 13. Your plugins goes 2 into the title's foot; a section's title has 7 over it.
    const foot = parseFloat(at('.ca-title', w).padding.split(' ')[2]) - 2, up = parseFloat(at('.ca-note-near', w).bottom);
    assert.ok(up >= 2 && foot - up - 13 >= 3, `Your plugins: ${foot - up - 13} over the line, ${up} under it`);
    const down = parseFloat(/100% \+ (\d+)px/.exec(at('.ca-cats > .ca-note-near', w).top)[1]), room = parseFloat(at('.ca-sections', w)['margin-top']) + 7;
    assert.ok(down >= 4 && room - down - 13 >= 2 * down, `More: ${down} over the line, ${room - down - 13} under it: it belongs to the filters, not to the title under it`);
  }
});

test('No window or menu of a fixed width goes outside a phone: 8 at least at each side at 320 and 390', () => {
  const FILES = readdirSync(new URL('../app/src/styles/', import.meta.url)).filter((f) => f.endsWith('.css'));
  const BY_CODE = ['.composer-menu', '.support-menu']; // Menus.tsx and submenu.ts place them where there is room
  const seen = [], faults = [];
  for (const file of FILES) for (const [selector, d] of rules(css(file))) {
    if (!(/^[\d.]+px$/.test(d.width ?? '') && parseFloat(d.width) >= 200) || !(/fixed|absolute/.test(d.position ?? '') || d.left || d.right)) continue;
    seen.push(selector);
    if (BY_CODE.includes(selector)) continue;
    for (const w of [320, 390]) {
      const now = inWidth(file, selector, w);
      if (/^(calc\(100(vw|%) - \d+px\)|100%)$/.test(now['max-width'] ?? '') || now.width === 'auto') continue;
      const wide = parseFloat(now.width), stands = new Function(`return ${(now.left ?? now.right).replace(/min\(/g, 'Math.min(').replace(/([\d.]+)(vw|%)/g, `($1 * ${w} / 100)`).replace(/px/g, '')}`)();
      const side = /translate(X?)\(-50%/.test(now.transform ?? '') ? stands - wide / 2 : stands;
      if (side < 8 || side + wide > w - 8) faults.push(`${selector} at ${w}: ${side} at one side, ${w - side - wide} at the other`);
    }
  }
  for (const s of ['.mobile', '.dialog', '.shortcuts', '.view', '.voice-picker', '.account-menu', '.avatar-editor', '.set-whatsnew-list', '.ca-templates-menu']) assert.ok(seen.includes(s), `${s} was looked at`);
  assert.deepEqual(faults, []);
  assert.equal(inWidth('voice.css', '.voice-picker', 1040).right, 'min(24px, 50vw - 150px)', '24 from 348 up, as captured');
});

test('Keyboard shortcuts on a phone: words on two lines have their key by the first, and the rows are parted', () => {
  // The rows part and the keys stand by the first line where words take two; as before from 472.
  assert.deepEqual([320, 471].map((w) => [inWidth('overlays.css', '.shortcuts-row', w)['padding-block'], inWidth('overlays.css', '.shortcuts-row', w)['align-items']]), [['5px', 'baseline'], ['5px', 'baseline']]);
  assert.equal(inWidth('overlays.css', '.shortcuts-row', 472)['padding-block'], undefined);
});

test('The find bars on a phone 320 wide stay inside it: the field gives way, never a button or the count', () => {
  // They are as wide as what is in them, 334.
  for (const s of ['.find-bar', '.reader-find']) assert.equal(inWidth('convo.css', s, 320)['max-width'], 'calc(100% - 40px)', s);
  assert.deepEqual([inWidth('convo.css', '.find-field', 320)['min-width'], inWidth('convo.css', '.find-step', 320).flex, inWidth('convo.css', '.find-count', 320).flex], ['0', 'none', 'none']);
});

test('Settings on a phone: the Theme list opens inside the page, also where its button stands at the left under its label', () => {
  // The list is 180 and hangs from its button's right edge: from the row's where the button may stand at the left.
  const row = inWidth('settings.css', '.set-row:has(> div > .set-select-wrap)', 320), list = inWidth('settings.css', '.set-list', 320);
  assert.deepEqual([row.position, inWidth('settings.css', '.set-select-wrap', 320).position, list.right], ['relative', 'static', '14px']);
  assert.deepEqual([inWidth('settings.css', '.set-select-wrap', 720).position, inWidth('settings.css', '.set-list', 720).right], ['relative', '0']);
});

test('every row with a switch: the words keep clear of it, take the lines they need, and the row grows', () => {
  // The rows a switch stands in, read off the components, so a new one is asked for here.
  const from = (file) => readFileSync(new URL(`../app/src/components/${file}`, import.meta.url), 'utf8');
  assert.match(from('BotAlerts.tsx'), /<li className="pick">\s*<span className="pick-label">[^]*?className="set-switch"/);
  assert.match(from('overlays/RailBots.tsx'), /<div className="set-row">\s*<div className="set-label">\s*<Face[^]*?<span>\{b\.name\}<\/span>[^]*?className="set-switch"/);
  const rows = { '.pick:has(> .set-switch)': ['details.css', 30], '.set-row': ['settings.css', 48], '.set-row.short': ['settings.css', 40], '.set-drow': ['settings.css', 58], '.set-prow': ['settings.css', 56] };
  for (const [row, [file, tall]] of Object.entries(rows)) for (const w of [320, 720, 1040]) {
    const own = inWidth(file, row, w), d = row === '.set-row.short' ? { ...inWidth(file, '.set-row', w), ...own } : own;
    assert.ok([undefined, 'auto'].includes(d.height) && parseFloat(d['min-height']) === tall, `${row} at ${w}: one line is ${tall}, and it may grow (${d.height}, ${d['min-height']})`);
    assert.ok(parseFloat(d.gap) >= 12, `${row} at ${w}: gap ${d.gap}`);
    // One line of 18, or the switch's 20, inside the row's own room above and below: no taller than it was.
    const pad = parseFloat(d['padding-block'] ?? d.padding);
    assert.ok(pad > 0 && 20 + 2 * pad <= tall, `${row}: ${pad} over and under`);
  }
  const label = inWidth('details.css', '.pick:has(> .set-switch) > .pick-label', 720);
  assert.deepEqual([label['white-space'], label.overflow], ['normal', 'visible']);
  const name = says(".set-label:has(> [class*='face']) > span:last-child");
  assert.deepEqual([name['min-width'], name['overflow-wrap']], ['0', 'anywhere'], 'a bot\'s name with no space breaks before the switch');
});

test('Settings: Add rule and Copy keep their words on a line, and what is beside them takes more', () => {
  const rule = says('.set-rule > div', true), head = says('.set-rule-head', true), line = says('.set-rule p', true);
  assert.deepEqual([rule.height, rule['min-height'], rule.gap, head.height, head['min-height'], line.height, line['min-height']], [undefined, '34px', '12px', undefined, '16px', undefined, '16px'], 'one line stands as captured: 16, 2 and 16 are 34');
  assert.equal(says('.set-rule > div > div:last-child').flex, 'none');
  assert.equal(says('.set-device-hint button').flex, 'none');
});

test('Settings on a phone, the narrowest too: Small, Default and Large stand on one line, their words as large as before', () => {
  const at = (w) => { const pill = { padding: '0 12px', ...inWidth('settings.css', '.set-sizes .pill', w) }; return { gap: parseFloat(inWidth('settings.css', '.set-sizes', w).gap), side: parseFloat(pill.padding.split(' ')[1]), size: pill['font-size'] }; };
  // The words are 34.2, 45.3 and 35.7 in our font; a phone's card leaves its width less 119 and the page's two sides.
  const room = (w) => { const page = inWidth('settings.css', '.set-body', w); return w - 119 - 2 * parseFloat(page['padding-inline'] ?? page.padding.split(' ')[1]); };
  assert.equal(room(360), 177, 'as measured');
  for (const w of [320, 340, 359, 360, 375, 390, 430]) { const { gap, side } = at(w), need = 34.2 + 45.3 + 35.7 + 6 * side + 2 * gap; assert.ok(need <= room(w), `${w}: ${need.toFixed(1)} in ${room(w)}`); }
  for (const w of [320, 360, 390, 1040]) assert.equal(at(w).size, '13px');
  assert.deepEqual([at(390), at(1040)].map(({ gap, side }) => [gap, side]), [[6, 12], [6, 12]], 'and from 390 as before');
  assert.match(css('overlays.css'), /\.pill \{ height: 32px; padding: 0 12px;/);
});
