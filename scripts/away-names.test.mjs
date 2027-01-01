import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const css = read('app/src/styles/convo.css');

test('While you were away shows the end of each bot name, including one long word', () => {
  const name = declarations(css, '.away-name');
  assert.equal(name['white-space'], 'normal', 'North and South must be readable before choosing a bot');
  assert.equal(name['overflow-wrap'], 'anywhere');
  assert.notEqual(name['text-overflow'], 'ellipsis');
  assert.equal(declarations(css, '.away-line')['text-overflow'], 'ellipsis', 'only the preview shortens');
});

test('extra lines still leave the last bot and Dismiss reachable on a short screen', () => {
  const card = declarations(css, '.away');
  assert.match(card['max-height'] ?? '', /100dvh/);
  assert.equal(card['overflow-y'], 'auto');
});
