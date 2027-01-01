// The open box is the only printed mark beside an unfinished task. Check the default
// (dark) theme on white paper, also when the printer leaves out background fills.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations, lightContrast } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const printRules = (css) => [...css.matchAll(/@media print\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((m) => m[1]).join('\n');

test('printing from Dark keeps an unfinished task box visible on white paper', () => {
  const paper = declarations(printRules(read('app/src/styles/convo.css')), ':root');
  const css = read('app/src/styles/transcript.css');
  const box = '.bubble-text .task-box';
  const edge = declarations(printRules(css), box)['border-color'] ?? declarations(css, box).border.replace(/^1px solid /, '');
  const colour = edge === 'var(--ink)' ? paper['--ink'] : edge;
  const contrast = lightContrast(colour, paper['--bg']);
  assert.ok(contrast >= 3, `unfinished task outline on paper: ${contrast.toFixed(2)}:1, need 3:1`);
});
