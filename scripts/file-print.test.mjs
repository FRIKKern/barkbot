// Printing with backgrounds keeps the card's fill. Check the name and the quieter size against it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations, lightContrast, lightRoot } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const sheet = (name) => read(`app/src/styles/${name}.css`).replace(/\/\*[\s\S]*?\*\//g, '');
const cards = sheet('cards'), light = sheet('light');
const print = [sheet('convo'), cards, light].flatMap((css) =>
  [...css.matchAll(/@media print\s*\{((?:[^{}]*\{[^{}]*\})*\s*)\}/g)].map((m) => m[1])).join('\n');

for (const theme of ['Dark', 'Light']) test(`a file name and size print legibly from ${theme} with backgrounds on`, () => {
  const tokens = declarations(print, ':root');
  const box = declarations(cards + print, '.file-box');
  if (theme === 'Light') {
    Object.assign(tokens, declarations(light, lightRoot));
    Object.assign(box, declarations(light, `${lightRoot} .file-box`));
  }
  const colour = (value) => value.replace(/var\((--[\w-]+)\)/g, (_, key) => tokens[key]).replaceAll(',', '');
  const fill = colour(box['background-color']);
  for (const part of ['.file-name', '.file-size']) {
    const ink = colour(declarations(cards + print, part).color ?? 'var(--ink)');
    const ratio = lightContrast(ink, fill);
    assert.ok(ratio >= 4.5, `${part} prints at ${ratio.toFixed(2)}:1 on ${fill}, needs 4.5:1`);
  }
});
