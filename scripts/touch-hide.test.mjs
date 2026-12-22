// Hide on the Suggested card shows on a touch screen, which has no pointer to rest over the window (details.css). Read
// from the stylesheet: what a page draws under (hover: none) with the panel open, and with it closed. No browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../app/src/styles/details.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// Every rule that sets the button's visibility, with the media it holds in.
const rules = [];
for (const m of css.matchAll(/@media ([^{]+)\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}|([^{}@]+)\{([^{}]*)\}/g)) {
  const inner = m[1] ? [...m[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((x) => [m[1].trim(), x[1].trim(), x[2]]) : [[null, m[3].trim(), m[4]]];
  for (const [media, selector, body] of inner) if (/\.section-hide$/.test(selector) && /visibility:/.test(body)) rules.push({ media, selector, shows: /visibility:\s*visible/.test(body) });
}

test('Hide is hidden at rest, comes with a pointer over the window, and always shows where nothing can hover', () => {
  assert.deepEqual(rules, [
    { media: null, selector: '.section-hide', shows: false },
    { media: null, selector: ":root:hover .app[data-panel='open'] .section-hide", shows: true },
    { media: '(hover: none)', selector: ".app[data-panel='open'] .section-hide", shows: true }, // and only in an open panel
  ]);
});
