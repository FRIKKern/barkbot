import assert from 'node:assert/strict';
import test from 'node:test';
import { declarations, lightContrast, lightRoot } from '../lib/css-contrast.mjs';
import { read } from '../lib/data.mjs';

test('Get mobile text meets WCAG AA in Light', () => {
  const css = read('app/src/styles/mobile.css');
  const panel = declarations(css, '.mobile').background;
  const done = declarations(css, '.mobile-pill.primary');
  const texts = [
    ['Done', done.color, done.background],
    ...['.mobile-body p', '.mobile-note'].map((selector) => [
      selector,
      declarations(css, `${lightRoot} ${selector}`).color ?? declarations(css, selector).color,
      panel,
    ]),
  ];
  const failures = texts.flatMap(([label, text, background]) => {
    const ratio = lightContrast(text, background);
    return ratio >= 4.5 ? [] : [`${label} has ${ratio.toFixed(2)}:1 contrast`];
  });
  assert.deepEqual(failures, []);
});
