import assert from 'node:assert/strict';
import test from 'node:test';
import { panelEdgeMatches } from './lib/panel-edge-look.mjs';

const grey = (v) => [v, v, v];
for (const [theme, page, line, lit, bar] of [['dark', 18, 31, 68, 27], ['light', 255, 241, 203, 246]]) {
  const frame = (colour) => ({
    at: Array.from({ length: 3 }, () => [page, page, colour, page, page].map(grey)),
    line: Array.from({ length: 760 }, () => grey(colour)),
  });
  const right = () => ({ rest: frame(line), on: frame(lit), off: frame(line) });
  const matches = (frames) => panelEdgeMatches(frames, page, line, lit);

  test(`${theme}: a whole line one pixel wide, stronger on hover and back to rest`, () => {
    assert.equal(matches(right()), true);
  });
  test(`${theme}: one shade of tolerance on the line and beside it`, () => {
    const frames = right();
    frames.rest.line[0] = grey(line + 1);
    frames.on.at[1][2] = grey(lit - 1);
    frames.off.at[2][0] = grey(page - 1);
    assert.equal(matches(frames), true);
  });
  for (const [fault, change] of [
    ['wrong colour at rest', (f) => { f.rest = frame(line + 2); }],
    ['wrong colour under the pointer', (f) => { f.on = frame(lit - 2); }],
    ['wrong centre pixel in one sample', (f) => { f.rest.at[1][2] = grey(line + 2); }],
    ['two wide to the left', (f) => { f.rest.at[0][1] = grey(line); }],
    ['two wide to the right', (f) => { f.on.at[1][3] = grey(lit); }],
    ['no line', (f) => { f.rest = frame(page); }],
    ['a gap away from all three samples', (f) => { f.off.line[211] = grey(page); }],
    [`scroll bar ${bar} at x - 2`, (f) => { f.off.at[2][0] = grey(bar); }],
    ['ink at x + 2', (f) => { f.on.at[0][4] = grey(lit); }],
    ['no samples beside the line', (f) => { f.rest.at = []; }],
  ]) {
    test(`${theme}: the panel edge fails with ${fault}`, () => {
      const frames = right();
      change(frames);
      assert.equal(matches(frames), false);
    });
  }
}
