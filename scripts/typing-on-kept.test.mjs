// What the message box is given after a load, by the real store of drafts (app/src/chat/draft-kept.ts): the shape typing-on.test.mjs
// hands it. In a file of its own: lib/tabs.mjs stands in for the storage of every module read after it.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {W, tab, close, reset} from './lib/tabs.mjs';

test('a tab\'s own draft read back after a load is one piece', async () => {
  reset();
  const a = await tab('s', {ls: W.disk}); await a.start(); await a.type('hello wor'); close(a);
  const b = await tab('s', {ls: W.disk}, false, a.ses), found = await b.d.load('ada', 's', undefined, {maybe: '', beside: (l) => l}, () => true);
  assert.equal(found.text, 'hello wor'); assert.ok((found.pieces?.length ?? 0) < 2);
  close(b); reset();
});
