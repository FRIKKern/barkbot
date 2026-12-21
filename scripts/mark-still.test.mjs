// The still mark (scripts/generate-marks.mjs): favicon.svg and the browser tab's icon are one picture, and the
// plain tab icon draws no circle, so the unread one (its dot is the only circle, chat/tab-icon.ts) stays told apart.
// The terminal demo draws the same picture (tui/mark.ts), stitch for stitch, in the favicon's dark inks.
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

test('favicon.svg is a self-contained 32 x 32 svg: no script, nothing fetched, no local path', () => {
  const svg = readFileSync(path('favicon.svg'), 'utf8');
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" role="img" aria-labelledby="mark-title">\n<title id="mark-title">BarkBot</title>\n'));
  assert.ok(svg.endsWith('</svg>\n'));
  assert.equal(svg.match(/<svg[\s>]/g).length, 1, 'one svg root');
  assert.doesNotMatch(svg, /<script|<foreignObject|<image|<use|href=|url\(|@import|@font-face|\/Users\//i);
  assert.ok(Buffer.byteLength(svg) < 4096, 'a favicon stays small');
});

const tui = readFileSync(path('tui', 'mark.ts'), 'utf8');
const chart = (name) => {
  const body = tui.match(new RegExp(`^export const ${name} = \\[\\n((?:  "[^"]*",\\n)+)\\]$`, 'm'))?.[1];
  assert.ok(body, `tui/mark.ts exports ${name} as one quoted row a line`);
  return body.trimEnd().split('\n').map((row) => row.trim().slice(1, -2));
};

test('the terminal draws the same mark: tui/mark.ts is MARK stitch for stitch, in the favicon\'s dark inks', () => {
  const rows = chart('MARK');
  assert.equal(rows.length, 16);
  for (const row of rows) assert.match(row, /^[afk.]{16}$/);
  for (const [c, ink] of [['a', 'line'], ['f', 'fill'], ['k', 'ink']]) {
    let d = '';
    rows.forEach((row, y) => { for (const run of row.matchAll(new RegExp(`${c}+`, 'g'))) { const w = run[0].length * 2; d += `M${run.index * 2} ${y * 2}h${w}v2h-${w}z`; } });
    assert.equal(d, ts.match(new RegExp(`^  ${ink}: '([^']*)',$`, 'm'))?.[1], `tui ${c} is MARK.${ink}`);
  }
  const small = chart('MARK_SMALL');
  assert.equal(small.length, 10);
  for (const row of small) assert.match(row, /^[afk.]{10}$/);
  assert.ok(small.join('').includes('k') && small.join('').includes('a'), 'the small mark has its line and its eyes');
  // The terminal's line is the favicon's dark line ink, rgb to hex.
  const dark = readFileSync(path('favicon.svg'), 'utf8').match(/@media \(prefers-color-scheme:dark\)\{\.l\{fill:rgb\((\d+) (\d+) (\d+)\)\}/);
  assert.ok(dark, 'favicon.svg has a dark line ink');
  const hex = '#' + dark.slice(1, 4).map((v) => (+v).toString(16).padStart(2, '0')).join('');
  assert.match(tui, new RegExp(`^export const MARK_INKS: Record<string, string> = \\{ a: "${hex}", f: "#[0-9a-f]{6}", k: "#[0-9a-f]{6}" \\}$`, 'm'));
});

test('the TUI demo draws BarkBot from tui/mark.ts, not a mark of its own', () => {
  const demo = readFileSync(path('tui', 'barkbot.ts'), 'utf8');
  assert.match(demo, /^import \{ MARK, MARK_INKS, MARK_SMALL \} from "\.\/mark\.ts"$/m);
  assert.doesNotMatch(demo, /^(const|let|var|function) (MARK|MARK_SMALL|MARK_INKS|shrink)\b/m);
  assert.match(demo, /drawMark\(frame, MARK, /);
  assert.match(demo, /inner\.rows >= 38 \? MARK : MARK_SMALL/);
});
