// What the browser rule back-mid-turn asks of a page (lib/back-mid-turn.mjs), on made-up ones: each fault it is to tell is told. Node only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { always, endsIn } from './lib/back-mid-turn.mjs';

const ada = { id: 'a', name: 'Ada' }, bea = { id: 'b', name: 'Bea' }, READ = 'Ada row 24, read again', Q = 'Please sort';
const page = (bot, ...words) => ({ bot: bot.id, name: bot.name, words: ['row 23', ...words] });

test('no words of hers: only on her own page, with her questions, once her rows were read again', () => {
  const asks = (at) => endsIn(at, ada, [READ, Q, 'Count the chairs']);
  assert.equal(asks(page(ada, READ, Q, 'Count the chairs')), true);
  assert.equal(asks(page(bea, 'Bea row 24')), false, 'the way back failed: the other page has none of them either');
  assert.equal(asks(page(bea, READ, Q, 'Count the chairs')), false, 'the same words, on the other page');
  assert.equal(asks({ ...page(ada, READ, Q, 'Count the chairs'), bot: 'b' }), false, 'her name, and the address of the other');
  assert.equal(asks(page(ada, READ, 'Count the chairs')), false, 'her first question is gone');
  assert.equal(asks(page(ada, READ, Q)), false, 'the new row is not read');
  assert.equal(asks(page(ada, 'Ada row 24', Q, 'Count the chairs')), false, 'the page has the words it was left with');
  assert.equal(asks(page(ada, READ, Q, 'First words', 'Count the chairs')), false, 'her words are there');
  assert.equal(asks(page(ada)), false);
});

test('the same question twice: question, answer, question, answer, on every frame', () => {
  const pair = [Q, 'Firstwords', Q, 'First words', 'Second words'], frame = (...words) => ({ last: words.slice(-5).join(' | ') }), whole = frame('row 24', ...pair);
  assert.equal(always([whole, whole], pair), true);
  assert.equal(always([], pair), false, 'no frame is no pass');
  for (const [what, ...words] of [
    ['the first question is gone', 'row 24', 'Firstwords', Q, 'First words', 'Second words'],
    ['the first answer is gone', 'row 24', Q, Q, 'First words', 'Second words'],
    ['the second question is gone', 'row 24', Q, 'Firstwords', 'First words', 'Second words'],
    ['the second answer stands under the first question', Q, 'First words', 'Second words', 'Firstwords', Q],
    ['the answers have changed places', Q, 'First words', 'Second words', Q, 'Firstwords'],
    ['the second answer is there twice', ...pair, 'First words', 'Second words'],
    ['nothing is there'],
  ]) {
    assert.equal(always([whole, frame(...words), whole], pair), false, `${what}, for one frame`);
    assert.equal(endsIn(page(ada, READ, ...words), ada, [READ, ...pair]), false, `${what}, at the end`);
  }
  assert.equal(endsIn(page(ada, READ, ...pair), ada, [READ, ...pair]), true);
});
