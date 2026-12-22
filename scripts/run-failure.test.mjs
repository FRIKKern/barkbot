import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { path } from './lib/data.mjs';

const { RUN_FAILED, runFailure } = await import('../app/src/chat/run-failure.ts');

test("a failed run says the computer's own words, in each shape Barkpark passes on", () => {
  const why = 'BarkBot stopped this answer: only Claude Opus 5.6 may answer here, and claude-fable-5-2 answered.';
  for (const error of [why, { type: 'result', is_error: true, result: why }, { message: why }]) {
    assert.equal(runFailure({ error }), why);
    assert.equal(runFailure({ native: { error } }), why);
  }
  for (const ev of [{}, { error: null, native: null }, { error: {} }, { error: { result: ' ' } }, { error: { message: 7 } }]) assert.equal(runFailure(ev), RUN_FAILED);
  assert.match(readFileSync(path('app', 'src', 'chat', 'useConversation.ts'), 'utf8'), /failure = runFailure\(ev\)\n\s+setError\(failure\)/);
});
