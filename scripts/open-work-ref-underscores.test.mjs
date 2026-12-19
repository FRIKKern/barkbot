// Open work's short refs, owner/repo#123 (app/src/chat/openWork.ts), wrapped in underscore emphasis. Before, REF's
// look-behind and look-ahead counted _ as a word letter (\w), so a reply writing _acme/app#11_ (italic, as the
// transcript draws it: Transcript.tsx MARK) or __acme/app#12__ listed nothing in Open work, while *acme/app#9* and
// **acme/app#10** were listed. GitHub owner names never hold an _, so an _ run right before the owner is a mark,
// not part of a word; one with a letter or digit before it (my_acme/app#4) still is a word, and stays out.
// Node only: openWork.ts imports nothing at run time, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openWork } from '../app/src/chat/openWork.ts';

const reply = (text, key = 'b1') => ({ key, role: 'assistant', text });
const labels = (text) => openWork([reply(text)]).map((w) => w.label);

test('a ref in underscore emphasis is listed, as one in star emphasis is', () => {
  assert.deepEqual(labels('Shipped _acme/app#11_.'), ['acme/app #11']);
  assert.deepEqual(labels('Shipped __acme/app#12__.'), ['acme/app #12']);
  assert.deepEqual(labels('_See acme/app#13_'), ['acme/app #13']);
  assert.deepEqual(labels('Opened _acme/app#14_ and __acme/app#15__'), ['acme/app #15', 'acme/app #14']);
  assert.deepEqual(openWork([reply('Fixed in _acme/app#11_')])[0].href, 'https://github.com/acme/app/issues/11');
});

test('control: star emphasis and plain refs read as before', () => {
  assert.deepEqual(labels('*acme/app#9* and **acme/app#10**'), ['acme/app #10', 'acme/app #9']);
  assert.deepEqual(labels('Shipped (acme/app#5).'), ['acme/app #5']);
  assert.deepEqual(labels('acme/my_repo#6'), ['acme/my_repo #6']);
});

test('a ref joined to a word by an underscore is still part of that word, and lists nothing', () => {
  assert.deepEqual(labels('my_acme/app#4'), []);
  assert.deepEqual(labels('__init__acme/app#4'), []);
  assert.deepEqual(labels('acme/app#4_x'), []);
  assert.deepEqual(labels('acme/app#4__b'), []);
  assert.deepEqual(labels('docs/my_acme/app#4'), []);
  assert.deepEqual(labels('acme/app#4x'), []);
});
