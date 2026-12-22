// Hide on the Suggested card shows on a touch screen, which has no pointer to rest over the window (details.css). Read
// from the stylesheet: every rule that shows or hides it, and the media it holds in. No browser. (A closed panel hides
// what is in it, whatever this says: its own visibility.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../app/src/styles/details.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [];
for (const m of css.matchAll(/@media ([^{]+)\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}|([^{}@]+)\{([^{}]*)\}/g)) {
  const inner = m[1] ? [...m[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((x) => [m[1].trim(), x[1].trim(), x[2]]) : [[null, m[3].trim(), m[4]]];
  for (const [media, selector, body] of inner) if (/\.section-hide$/.test(selector) && /opacity:/.test(body)) rules.push({ media, selector, shows: /opacity:\s*1\b/.test(body), takes: !/pointer-events:\s*none/.test(body) });
}

test('Hide is hidden at rest, comes with a pointer over the window or the keyboard in its card, and always shows where nothing can hover', () => {
  assert.deepEqual(rules, [
    { media: null, selector: '.section-hide', shows: false, takes: false },
    { media: null, selector: ':root:hover .section-hide, .section:has(:focus-visible) .section-hide', shows: true, takes: true },
    { media: '(hover: none)', selector: '.section-hide', shows: true, takes: true },
  ]);
});
