// A project or computer name can be one long word. Both lines share the
// scrolling body with Name and Avatar, so either one can make it pan sideways.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { declarations } from './lib/css-contrast.mjs';
import { read } from './lib/data.mjs';

const css = read('app/src/styles/overlays.css');
for (const [what, selector] of [['duplicate bot', '.new-bot-same'], ['computer', '.new-bot-computer']]) {
  test(`New Bot wraps a long ${what} name without spaces`, () => {
    const line = declarations(css, selector);
    assert.equal(line['overflow-wrap'], 'anywhere', `${selector} must break a name wider than the dialog`);
    assert.notEqual(line['white-space'], 'nowrap');
  });
}
