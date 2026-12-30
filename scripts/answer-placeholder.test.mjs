import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

// Read the exported function on its own, without the rest of the box's JSX.
const source = readFileSync(new URL('../app/src/components/Composer.tsx', import.meta.url), 'utf8');
const written = /^export const placeholderFor = [\s\S]*?(?=\n\n)/m.exec(source)?.[0];
assert.ok(written, 'placeholderFor is found in Composer.tsx');
const { placeholderFor } = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(written))}`);

for (const questions of [[{ question: 'Which stone?' }], [{ question: 'Which days?', multi: true }, { question: 'What time?' }]]) {
  test(`Prompt points to ${questions.length === 1 ? 'one question' : 'several questions'} only while choices are open`, () => {
    const hint = (answering) => placeholderFor('Ada', { questions, answering });
    assert.deepEqual([hint(null), hint('choice'), hint(null)], ['Choose an answer above', 'Message Ada', 'Choose an answer above']);
    assert.equal(placeholderFor('', { questions, answering: 'choice' }), 'Message');
  });
}

test('Prompt keeps its usual wording without a question or while asking for permission', () => {
  assert.equal(placeholderFor(''), 'Message');
  assert.equal(placeholderFor('Bo', null), 'Message Bo');
  assert.equal(placeholderFor('Bo', { questions: [] }), 'Message Bo');
  assert.equal(placeholderFor('Bo', { answering: null }), 'Message Bo');
  assert.equal(placeholderFor('Bo', { answering: 'allow' }), 'Message Bo');
  assert.equal(placeholderFor('Bo', { answering: 'deny' }), 'Message Bo');
});
