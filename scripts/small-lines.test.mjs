// The thin edge inside a sent picture, and the panel's own rows in line with the real app's. Read from the styles: no browser.
// How they are drawn: scripts/lib/edges-look.mjs, panel-more.mjs and activity-turns.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const css = (f) => read(`app/src/styles/${f}.css`);
const cards = css('cards'), light = css('light'), details = css('details');
const sides = (v) => { const p = v.split(' ').map(parseFloat); return { left: p[3] ?? p[1] ?? p[0], right: p[1] ?? p[0] }; };

test("the edge inside a sent picture gives the real app's colours at one pixel to a point", () => {
  const edge = declarations(cards, '.tile-open::after'), [, wide, ink, share] = /^inset 0 0 0 ([\d.]+)px rgb\((\d+) \d+ \d+ \/ ([\d.]+)\)$/.exec(edge['box-shadow']);
  const on = (v, part = 1) => Math.round(v + (ink - v) * share * wide * part);
  // 1.11.1, h-rest.png: red and green squares, the first pixel in from their side.
  assert.deepEqual([[220, 30, 30], [30, 160, 60]].map((c) => c.map((v) => on(v))), [[222, 41, 41], [41, 165, 70]]);
  // Under the +3 the picture is 12,21,66 and its edge 15,24,67: half as strong, and dimmed with it.
  const half = +declarations(cards, '.tile:has(> .tile-more) > .tile-open::after').opacity;
  [[24, 15], [42, 24], [132, 67]].forEach(([v, want]) => assert.ok(Math.abs(on(v, half) / 2 - want) <= 1, `${v}`));
});

test('it takes no press, follows the corners, and a picture that did not load keeps the one edge it has', () => {
  const edge = declarations(cards, '.tile-open::after');
  assert.deepEqual([edge.position, edge.inset, edge['pointer-events']], ['absolute', '0', 'none']);
  assert.equal(edge['border-radius'], declarations(cards, '.tile')['border-radius']);
  assert.equal(edge['z-index'], undefined, 'so the +3 and the pair of buttons, later in the tile, lie over it');
  assert.equal(declarations(cards, '.tile-open:has(> .tile-broken)::after').content, 'none');
});

test('in Light it is dark ink, as the edge outside it', () => {
  const root = ":root[data-theme='light']";
  assert.match(declarations(light, `${root} .tile`)['box-shadow'], /^rgb\(17 17 17 /);
  assert.equal(declarations(light, `${root} .tile-open::after`)['box-shadow'], 'inset 0 0 0 0.5px rgb(17 17 17 / 0.1)');
});

test("More and the rows of Turns begin where Voice and Bot's computer do", () => {
  const want = sides(declarations(details, '.pick').padding).left;
  assert.equal(want, 8);
  assert.equal(sides(declarations(details, '.computer').padding).left, want);
  assert.equal(sides(declarations(details, '.more-row').padding).left, want);
  assert.equal(sides(declarations(details, '.row.turn').padding).left, want);
  assert.equal(declarations(details, '.turns-more')['padding-inline'], `${want}px`);
  assert.equal(sides(declarations(details, '.row').padding).left, 12, 'control: a row with an icon stands as 1.11.1 has it');
});
