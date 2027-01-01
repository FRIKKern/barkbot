import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const css = read('app/src/styles/views.css');

test('Go to bot leaves room for the end of a distinct name, even without spaces', () => {
  const row = declarations(css, '.switcher-row');
  assert.equal(row['white-space'], 'normal', 'the only visible clue can be on the next line');
  assert.equal(row['overflow-wrap'], 'anywhere');
  assert.equal(declarations(css, '.switcher-list')['overflow-y'], 'auto');
});

test('equal names still shorten beside their numbers', () => {
  const pair = declarations(css, '.switcher-pair');
  const words = declarations(css, '.switcher-words > span');
  assert.equal(pair['white-space'] ?? declarations(css, '.switcher-row')['white-space'], 'nowrap');
  assert.equal(words.overflow, 'hidden');
  assert.equal(words['text-overflow'], 'ellipsis');
});
