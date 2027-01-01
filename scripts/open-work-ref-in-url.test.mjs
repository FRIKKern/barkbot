// Open work's short refs, owner/repo#123 (app/src/chat/openWork.ts), are not read inside a URL. Before, REF's
// look-behind kept a ref out of a URL's path (https://example.com/acme/app#4) but not out of its query or a ~
// folder, so a reply linking https://example.com/?repo=acme/app#4 or https://example.edu/~acme/app#4 listed
// "acme/app #4", a GitHub issue the reply never named, linked to github.com/acme/app/issues/4.
// Node only: openWork.ts imports nothing at run time, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openWork } from '../app/src/chat/openWork.ts';

const reply = (text, key = 'b1') => ({ key, role: 'assistant', text });
const labels = (text) => openWork([reply(text)]).map((w) => w.label);

test('a ref inside a URL\'s query lists nothing', () => {
  assert.deepEqual(labels('Docs: https://example.com/?repo=acme/app#4'), []);
  assert.deepEqual(labels('See https://example.com/search?a=1&r=acme/app#4 for it.'), []);
  assert.deepEqual(labels('<https://example.com/?repo=acme/app#4>'), []);
  assert.deepEqual(labels('[the docs](https://example.com/?repo=acme/app#4)'), []);
  // The URL's ref goes, the one after it in the words stays.
  assert.deepEqual(labels('https://example.com/?repo=x/y#1 then acme/app#4'), ['acme/app #4']);
});

test('a ref inside a URL\'s ~ folder lists nothing', () => {
  assert.deepEqual(labels('Notes at https://people.example.edu/~acme/app#4'), []);
});

test('control: a ref in the words, in a link\'s words or in brackets is still listed, newest place first', () => {
  assert.deepEqual(labels('Shipped (acme/app#5).'), ['acme/app #5']);
  assert.deepEqual(labels('[acme/app#6](https://example.com/notes)'), ['acme/app #6']);
  assert.deepEqual(labels('Opened https://github.com/acme/app/pull/3, then acme/app#7.'), ['acme/app #7', 'acme/app #3']);
  assert.deepEqual(labels('see https://example.com/acme/app#4'), []);
});

test('a URL in one table cell leaves the issue in the next cell in Open work', () => {
  const table = '|Pull|Issue|\n|---|---|\n|https://github.com/acme/app/pull/12|acme/app#34|';
  assert.deepEqual(openWork([reply(table)]).map(({label, href}) => [label, href]), [
    ['acme/app #34', 'https://github.com/acme/app/issues/34'],
    ['acme/app #12', 'https://github.com/acme/app/pull/12'],
  ]);
});

test('a pipe inside a URL does not turn part of its query into an issue', () => {
  assert.deepEqual(labels('See https://example.com/?filter=a|acme/app#4'), []);
  assert.deepEqual(labels('|Docs|Issue|\n|---|---|\n|https://example.com/?filter=a\\|acme/app#4|acme/app#5|'), ['acme/app #5']);
});
