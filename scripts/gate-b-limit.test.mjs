// Gate B's limit for the working line: 250 ms on our own Mac, 400 on a hosted one, told apart by GitHub's own variable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isHosted, workingLineLimit } from './lib/gate-b-hosted.mjs';

test('only GITHUB_ACTIONS=true is a hosted runner', () => {
  assert.equal(isHosted({ GITHUB_ACTIONS: 'true' }), true);
  for (const env of [{}, { CI: 'true' }, { GITHUB_ACTIONS: '' }, { GITHUB_ACTIONS: 'false' }]) assert.equal(isHosted(env), false);
});

test('each place has its own limit and says which it used', () => {
  assert.equal(workingLineLimit(false).ms, 250);
  assert.equal(workingLineLimit(true).ms, 400);
  assert.match(workingLineLimit(false).says, /held to 250 ms here, our own Mac/);
  assert.match(workingLineLimit(true).says, /held to 400 ms here, a hosted runner \(GITHUB_ACTIONS\); 250/);
});
