// The edges and small places of Create new Bot, the avatar editor, the picture viewer and the bot's own page, as measured in Grok 1.11.1's own
// pictures (film-newbot, film-avatar, viewer-fitted, botpage; 22 and 23 December 2026, dark). Read from the stylesheets: no browser.
// On the page: scripts/lib/new-bot-layout.mjs, avatar-pencil.mjs and viewer-1111.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const css = (f) => read(`app/src/styles/${f}.css`), DARK = ":root:not([data-theme='light'])";
const overlays = css('overlays'), views = css('views'), viewer = css('viewer'), rail = css('rail');
const layers = (shadow) => (shadow ?? '').split(/,\s*(?![^(]*\))/);
/** The + menu's shade, measured on 1.11.1: its layers without the two that draw its line. */
const SHADE = layers(declarations(overlays, '.composer-menu')['box-shadow']).filter((l) => l.startsWith('0 ') && l.includes('rgb(0 0 0'));

test('the + menu still has the shade the two windows share', () => assert.equal(SHADE.length, 2));

test("New Bot's name has the message box's brighter edge while it is written in, and its own at rest", () => {
  assert.equal(declarations(overlays, '.new-bot .new-bot-name').border, '1px solid var(--wash-10)');
  assert.equal(declarations(overlays, '.new-bot .new-bot-name:focus')['border-color'], 'color-mix(in srgb, var(--ink) 22%, transparent)');
  assert.equal(/\.composer:is\(:hover, :focus-within\) \{ border-color: ([^;]+);/.exec(css('composer'))?.[1], 'rgb(245 245 245 / 0.22)', "the message box's, which it follows");
});

test('in dark New Bot has a shade and no line round it; in light its line stays', () => {
  const dark = declarations(overlays, `${DARK} .dialog.new-bot`);
  assert.equal(dark['border-color'], 'transparent');
  assert.deepEqual(layers(dark['box-shadow']), SHADE);
  assert.equal(declarations(overlays, '.dialog').border, '0.5px solid var(--wash-10)');
  assert.equal(declarations(overlays, '.dialog.new-bot')['border-color'], undefined);
});

test('in dark the avatar editor has half a px of edge outside and the same shade; in light it has neither', () => {
  assert.deepEqual(layers(declarations(views, `${DARK} .avatar-editor`)['box-shadow']), ['0 0 0 0.5px var(--wash-10)', ...SHADE]);
  assert.equal(declarations(views, '.avatar-editor')['box-shadow'], undefined);
});

test("a line parts the editor's tabs from its looks, of the same ink as the window's edge, inside the 42.5 the recording has", () => {
  const head = declarations(views, '.avatar-head');
  assert.equal(head['border-bottom'], '0.5px solid var(--wash-06)');
  assert.equal(head['border-bottom'], declarations(views, '.avatar-editor').border);
  assert.equal(head.height, '42.5px');
});

test("the words of the bot's own page's tabs stand 1 above the middle of their ground", () => {
  const tab = { ...declarations(css('details'), '.tab'), ...declarations(css('bot-page'), '.bot-page-tabs .tab') };
  const over = (parseFloat(tab.height) - parseFloat(tab['padding-bottom'] ?? 0) - parseFloat(tab['line-height'])) / 2;
  assert.equal(over, (26 - 18) / 2 - 1);
});

test("while the editor is open the bot's picture has the lean it has at rest, whatever the pointer does", () => {
  const rest = declarations(rail, '.who-face .face:not(.face-main)').transform;
  assert.match(rest ?? '', /^rotate\(-14deg\)/);
  // One class more than the upright one under the pointer (.who-face:hover .face:not(.face-main)), so it holds over it.
  assert.equal(declarations(views, '.who-face[data-editing]:hover .face:not(.face-main)').transform, rest);
});

test("the mark before a picture's name stands 1 over the middle of its square", () => {
  const { position, top, width, height } = declarations(viewer, '.viewer-kind .icon');
  assert.deepEqual([position, top, width, height], ['relative', '-1px', '12px', '12px']);
});
