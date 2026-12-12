import assert from 'node:assert/strict';
import test from 'node:test';
import { declarations, lightContrast, lightRoot } from '../lib/css-contrast.mjs';
import { read } from '../lib/data.mjs';

test('Library empty-state text meets WCAG AA in Light', () => {
  const details = read('app/src/components/Details.tsx');
  assert.match(details, /className="library-empty">\s*<div>[\s\S]*?<p>[^<]*Pages, files, and apps this Bot makes show up here/);

  const css = read('app/src/styles/details.css');
  const selector = '.library-empty p';
  const color = declarations(css, `${lightRoot} ${selector}`).color ?? declarations(css, selector).color;
  const background = declarations(read('app/src/styles/base.css'), 'body').background;
  const ratio = lightContrast(color, background);
  assert.ok(ratio >= 4.5, `Library empty-state text has ${ratio.toFixed(2)}:1 contrast; expected 4.5:1 or higher`);
});
