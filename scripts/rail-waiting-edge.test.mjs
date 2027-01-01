// Exercise the two local functions before the JSX, without mounting React. The browser
// rule in lib/rail-waiting-edge.mjs measures the actual marks, buttons and keyboard focus.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app/src/components/railEdges.tsx', import.meta.url), 'utf8');
const past = source.match(/^const past = .*?^}/ms)[0];
const go = source.match(/^  const go = .*?^  }/ms)[0];
const press = runInNewContext(stripTypeScriptTypes(`(list, document) => {
  ${past}
  ${go}
  return go
}`));

function rail(height, scroll, marks) {
  const rect = (top, height) => ({ top, bottom: top + height, height });
  const list = {
    getBoundingClientRect: () => rect(0, height),
    get scrollTop() { return scroll; },
    set scrollTop(y) { scroll = Math.round(y); },
    querySelectorAll: () => tiles,
  };
  const tiles = marks.map(([y, mark]) => ({
    querySelector: (selector) => selector.includes(mark),
    getBoundingClientRect: () => rect(y - scroll, 54),
  }));
  const click = press({ current: list }, { activeElement: null });
  return (down) => {
    click(down, { getBoundingClientRect: () => rect(6, 18) });
    return tiles.map((t) => t.getBoundingClientRect());
  };
}

for (const other of ['.rail-waiting', '.unread']) {
  test(`Waiting above leaves its mark clear with ${other} farther up`, () => {
    const above = rail(455.5, 343, [[62, other], [248, '.rail-waiting']]);
    const [, near] = above(false);
    assert.ok(near.top + 11 >= 24 && near.bottom <= 455.5, JSON.stringify(near));
    assert.equal(above(false)[0].top, 0);
  });
}

test('Unread below leaves the dot clear and goes on to the last tile', () => {
  const below = rail(455.5, 0, [[558, '.unread'], [744, '.unread']]);
  const [near] = below(true);
  assert.ok(near.top >= 0 && near.bottom - 11 <= 455.5 - 24, JSON.stringify(near));
  assert.ok(Math.abs(below(true)[1].bottom - 455.5) <= 0.5);
});

test('control: one wait lands flush, even with a nearer unread tile', () => {
  const above = rail(455.5, 343, [[62, '.rail-waiting'], [248, '.unread']]);
  assert.equal(above(false)[0].top, 0);
});

test('control: a short list keeps the top of the tile in view', () => {
  const below = rail(30, 0, [[62, '.unread'], [248, '.unread']]);
  assert.equal(below(true)[0].top, 0);
});

for (const mark of ['.rail-waiting', '.unread']) {
  test(`a second press below reaches the next ${mark} when a tile is taller than the list`, () => {
    const press = rail(49.5, 0, [[62, mark], [248, mark]]);
    assert.equal(press(true)[0].top, 0, 'the first press aligns the nearer tile');
    assert.equal(press(true)[1].top, 0, 'the clipped foot of that tile cannot take the second press');
    assert.equal(press(false)[0].top, 0, 'back up to the first tile');
  });
}

test('control: the allowance never pushes the tile out past half a pixel', () => {
  for (const h of [54, 54.5, 62.25, 70.5, 79.75, 80]) {
    const above = rail(h, 343, [[62, '.rail-waiting'], [248, '.rail-waiting']]);
    const below = rail(h, 0, [[62, '.unread'], [248, '.unread']]);
    assert.ok(above(false)[1].bottom <= h + 0.5);
    assert.ok(below(true)[0].top >= -0.5);
    assert.equal(above(false)[0].top, 0);
    assert.ok(Math.abs(below(true)[1].bottom - h) <= 0.5);
  }
});
