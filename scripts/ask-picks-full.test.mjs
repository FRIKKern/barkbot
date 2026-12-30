import assert from 'node:assert/strict';
import {test} from 'node:test';
import {keepPicks, picksKey, readPicks} from '../app/src/chat/askPicks.ts';
import {pages} from './lib/home-page.mjs';

const old = {'Which bag?': ['tote'], 'Which shoes?': ['boots']};
const changed = {...old, 'Which bag?': ['rucksack']};

test('a full tab cannot bring back the previous answer with Send enabled', async (t) => {
  const page = await pages(t, {keepPicks, readPicks});
  const {reset} = await import('react');
  const props = {id: '1', sessionId: 'A', bot: 'Ada', locked: false, questions: [
    {question: 'Which bag?', multi: false, options: [{label: 'tote'}, {label: 'rucksack'}]},
    {question: 'Which shoes?', multi: false, options: [{label: 'boots'}, {label: 'sandals'}]},
  ]};
  const card = await page.mount('components/Cards.tsx');
  const expectCard = (pressed, disabled) => {
    const {all} = card.draw(props);
    const choices = all.filter(x => x.props?.className === 'ask-choice');
    assert.deepEqual(choices.map(x => x.props['aria-pressed']), pressed);
    assert.deepEqual(all.filter(x => x.props?.className === 'ask-allow').map(x => x.props.disabled), [disabled]);
    return choices;
  };
  const kept = new Map(), refused = [];
  window.sessionStorage = {
    getItem: k => kept.get(k) ?? null,
    removeItem: k => kept.delete(k),
    setItem(k, v) {
      if (v.length > JSON.stringify(old).length) {
        refused.push([k, v]);
        throw new DOMException('Full', 'QuotaExceededError');
      }
      kept.set(k, v);
    },
  };
  try {
    const other = {'Which bag?': ['tote']}, elsewhere = {'Which shoes?': ['boots']};
    keepPicks('2', other, 'A');
    keepPicks('1', elsewhere, 'B');
    expectCard([false, false, false, false], true)[0].props.onClick({detail: 1});
    expectCard([true, false, false, false], true)[2].props.onClick({detail: 1});
    expectCard([true, false, true, false], false);
    assert.deepEqual(readPicks('1', 'A'), old);

    reset(); // Reload with the same tab store. Both original choices fit.
    const before = expectCard([true, false, true, false], false);
    assert.deepEqual(refused, []);
    assert.equal(kept.get(picksKey('1', 'A')), JSON.stringify(old));
    before[1].props.onClick({detail: 1});
    expectCard([false, true, true, false], false);
    assert.deepEqual(refused, [[picksKey('1', 'A'), JSON.stringify(changed)]]);
    assert.deepEqual(readPicks('2', 'A'), other);
    assert.deepEqual(readPicks('1', 'B'), elsewhere);

    reset();
    expectCard([false, false, false, false], true);
    assert.equal(kept.has(picksKey('1', 'A')), false);
  } finally {
    delete window.sessionStorage;
  }
});

test('blocked storage does not throw when saving, clearing or reading a card', () => {
  const tried = [];
  const blocked = method => () => {
    tried.push(method);
    throw new DOMException('Blocked', 'SecurityError');
  };
  globalThis.window = {sessionStorage: {setItem: blocked('save'), removeItem: blocked('clear'), getItem: blocked('read')}};
  try {
    keepPicks('1', changed, 'A');
    assert.equal(tried[0], 'save');
    tried.length = 0;
    keepPicks('1', null, 'A');
    assert.deepEqual(readPicks('1', 'A'), {});
    assert.deepEqual(tried, ['clear', 'read']);
  } finally {
    delete globalThis.window;
  }
});
