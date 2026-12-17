// The still mark (scripts/generate-marks.mjs): favicon.svg and the browser tab's icon are one picture, and the
// plain tab icon draws no circle, so the unread one (its dot is the only circle, chat/tab-icon.ts) stays told apart.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

const ts = readFileSync(path('app', 'src', 'components', 'mark.ts'), 'utf8');
const icon = ts.match(/^export const MARK_ICON = '([^']*)'$/m)?.[1];

test('favicon.svg is the tab icon\'s picture, and that picture draws no circle', () => {
  assert.ok(icon, 'mark.ts exports MARK_ICON as one quoted line');
  assert.ok(readFileSync(path('favicon.svg'), 'utf8').includes(`\n${icon}\n`), 'favicon.svg holds MARK_ICON');
  assert.doesNotMatch(icon, /<circle/);
  assert.match(readFileSync(path('app', 'src', 'chat', 'tab-icon.ts'), 'utf8'), /TAB_ICON = icon\(MARK_ICON\)/);
});

test('the still mark is whole 2 px stitches inside its 32 x 32 grid', () => {
  for (const ink of ['fill', 'line', 'ink']) {
    const d = ts.match(new RegExp(`^  ${ink}: '([^']*)',$`, 'm'))?.[1];
    assert.ok(d, `MARK.${ink}`);
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v2h-\3z/g)) {
      assert.ok(+x % 2 === 0 && +y % 2 === 0 && +w % 2 === 0, `${ink}: whole stitches`);
      assert.ok(+x + +w <= 32 && +y + 2 <= 32, `${ink}: inside the grid`);
    }
    assert.equal(d.replace(/M\d+ \d+h(\d+)v2h-\1z/g, ''), '', `MARK.${ink} is only stitch runs`);
  }
});
