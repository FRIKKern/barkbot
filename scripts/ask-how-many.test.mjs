import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pages } from './lib/home-page.mjs';

const days = { question: 'Days?', multi: true, options: [{ label: 'Mon' }, { label: 'Tue' }] };
const time = { question: 'Time?', multi: false, options: [{ label: 'Morning' }, { label: 'Evening' }] };

async function questionCard(t, questions) {
  const page = await pages(t, { readPicks: () => ({}) });
  const card = await page.mount('components/Cards.tsx');
  return (locked = false) => {
    const { all } = card.draw({ id: 'trip', sessionId: 's', bot: 'Ada', questions, locked });
    const fields = all.filter(x => x.type === 'fieldset');
    assert.deepEqual(fields.map(f => f.props['aria-label']), questions.map(q => q.question));
    const ids = fields.map(f => f.props['aria-describedby']);
    const lines = fields.map((f, i) => f.props.children.find(child => ids[i] && child?.props?.id === ids[i])?.props.children);
    const buttons = all.filter(x => x.props?.className === 'ask-choice');
    return {
      ids, lines,
      hints: all.filter(x => ['Choose one', 'Choose one or more'].includes(x.props?.children)).length,
      send: all.some(x => x.props?.className === 'ask-allow'),
      marks: buttons.map(b => b.props['aria-pressed']),
      press: i => buttons[i].props.onClick({ detail: 1 }),
    };
  };
}

test('each question describes its own choices before a press and keeps its description as picks change', async t => {
  const draw = await questionCard(t, [days, time]);
  const before = draw();
  assert.equal(before.send, true);
  assert.deepEqual(before.marks, [false, false, false, false]);
  assert.deepEqual(before.lines, ['Choose one or more', 'Choose one']);
  assert.notEqual(before.ids[0], before.ids[1]);
  for (const i of [0, 1, 2, 3]) draw().press(i);
  const after = draw();
  assert.deepEqual(after.ids, before.ids);
  assert.deepEqual(after.marks, [true, true, false, true]);
  const locked = draw(true);
  assert.deepEqual(locked.ids, [undefined, undefined]);
  assert.equal(locked.hints, 0);
});

test('one multiple-choice question still has Send and a description', async t => {
  const card = (await questionCard(t, [days]))();
  assert.equal(card.send, true);
  assert.deepEqual(card.lines, ['Choose one or more']);
});

test('one press answers a single-choice question without Send or a hint', async t => {
  const card = (await questionCard(t, [time]))();
  assert.equal(card.send, false);
  assert.deepEqual(card.ids, [undefined]);
  assert.equal(card.hints, 0);
});
