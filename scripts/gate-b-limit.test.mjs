// Gate B's limit for the working line: 250 ms on our own Mac, 400 on a hosted one, told apart by GitHub's own variables.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isHosted, workingLineLimit } from './lib/gate-b-hosted.mjs';

test('only one of GitHub\'s own machines is hosted: not a runner of ours, nor a workflow played at home', () => {
  const HOSTED = 'github-hosted';
  assert.equal(isHosted({ GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: HOSTED }), true);
  for (const env of [{}, { CI: 'true' }, { GITHUB_ACTIONS: 'true' }, { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'self-hosted' }, { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: '' }, { RUNNER_ENVIRONMENT: HOSTED }, { GITHUB_ACTIONS: 'false', RUNNER_ENVIRONMENT: HOSTED }]) assert.equal(isHosted(env), false, JSON.stringify(env));
});

test('each place has its own limit and says which it used', () => {
  assert.equal(workingLineLimit(false).ms, 250);
  assert.equal(workingLineLimit(true).ms, 400);
  assert.match(workingLineLimit(false).says, /held to 250 ms here, our own Mac/);
  assert.match(workingLineLimit(true).says, /held to 400 ms here, one of GitHub's own machines \(RUNNER_ENVIRONMENT github-hosted\); 250/);
});
