// The composer read off its own stylesheets, in both themes, on the background each part is drawn on:
// Prompt's placeholder (whom you write to, or that a question can be answered here) is words, so it
// reads at 4.5:1 on the box; a waiting picture's remove button, shown on hover only, shows always on
// a touch screen (no pointer to rest on it), with a press of 24 at least, there and with a pointer.
// Settings' rows (settings.css) by the same reading: what a phone's 207 for a row does to words and controls.
// Node only: starts no browser.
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

test("the panel's Bot's computer is read whole: the words keep their width, and the picture beside them gives way", () => {
  const details = rules(css('details.css')), of = (part) => Object.assign({}, ...details.filter(([s]) => s.split(',').map((x) => x.trim()).includes(part)).map(([, d]) => d));
  assert.equal(of('.computer-text').flex, '1 0 auto');
  const { width, flex, 'flex-shrink': shrink, 'min-width': least } = of('.thumb');
  assert.deepEqual([width, flex, shrink, least], ['64px', undefined, undefined, undefined], 'the picture is 64 where there is room, and may shrink');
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

test('Settings, Bots in the rail: a name stands 10 from its picture, as a row\'s words from their icon', () => {
  assert.equal(says(".set-label:has(> [class*='face'])").gap, '10px');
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
  assert.deepEqual([at('.ca-plugins-wrap', 390).position, at('.ca-title', 390)['flex-wrap'], at('.ca-title', 390).height], ['static', 'wrap', 'auto']);
  assert.equal(at('.ca-plugins-wrap', 720).position, 'absolute');
  assert.equal(at('.ca-templates-menu', 320)['max-width'], '100%', 'the list of templates stays in the window');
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

test('Settings on a phone 360 wide: Small, Default and Large stand on one line, their words as large as before', () => {
  const at = (w) => { const pill = { padding: '0 12px', ...inWidth('settings.css', '.set-sizes .pill', w) }; return { gap: parseFloat(inWidth('settings.css', '.set-sizes', w).gap), side: parseFloat(pill.padding.split(' ')[1]), size: pill['font-size'] }; };
  // The words are 34.2, 45.3 and 35.7 in our font; a phone's card leaves its width less 183.
  for (const w of [360, 375, 390, 430]) { const { gap, side } = at(w), need = 34.2 + 45.3 + 35.7 + 6 * side + 2 * gap; assert.ok(need <= w - 183, `${w}: ${need.toFixed(1)} in ${w - 183}`); }
  for (const w of [360, 390, 1040]) assert.equal(at(w).size, '13px');
  assert.deepEqual([at(390), at(1040)].map(({ gap, side }) => [gap, side]), [[6, 12], [6, 12]], 'and from 390 as before');
  assert.match(css('overlays.css'), /\.pill \{ height: 32px; padding: 0 12px;/);
});
