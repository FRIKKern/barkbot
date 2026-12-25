// The Language list (app/src/components/overlays/data.ts) against the two captures of the oracle's, word for word
// and in order. Gate A judges the rows it can see; one scrolled out of sight there can only be counted by its place
// (the open list's own place is not recorded on 1.11.1, decision 0014), so a wrong name on it would pass. This reads
// every row the captures hold, in sight or not: Auto-detect to Japanese at rest, Hungarian to Vietnamese at the end.
// Norwegian is not the oracle's: we added it, and OURS says so. Without it the list must be the captured one still.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languageTags, languages } from '../app/src/components/overlays/data.ts';
import { readState } from './lib/data.mjs';

const rows = (file) => {
  const els = readState(file).elements;
  const inOption = (e) => { for (let p = e.parent; p !== undefined; p = els[p].parent) if (els[p].role === 'option') return true; return false; };
  return els.filter((e) => e.text && inOption(e)).map((e) => e.text);
};
/** Two runs of one list joined where they meet; null when they share no row or disagree where they overlap. */
const joined = (top, end) => {
  const at = top.indexOf(end[0]);
  return at >= 0 && top.slice(at).every((x, i) => x === end[i]) ? [...top.slice(0, at), ...end] : null;
};
const OURS = ['Norwegian'];
const theirs = (list) => list.filter((x) => !OURS.includes(x));
const top = rows('oracle-language-picker.json'), end = rows('oracle-language-picker-end.json');

test('the two captures hold the whole list: 29 languages, overlapping where they meet', () => {
  assert.equal(joined(top, end)?.length, 29);
  assert.equal(new Set(joined(top, end)).size, 29);
});

test('our Language list is the captured one, every name and its order, and Norwegian, which is ours', () => {
  assert.deepEqual(theirs(languages), joined(top, end));
  assert.deepEqual(languages.filter((x) => !joined(top, end).includes(x)), OURS);
});

test('Norwegian stands where the order by name puts it, once, and is asked for as nb-NO', () => {
  assert.deepEqual(languages.slice(2), languages.slice(2).toSorted());
  assert.deepEqual(languages.slice(18, 21), ['Korean', 'Norwegian', 'Polish']);
  assert.equal(languageTags.Norwegian, 'nb-NO');
});

test('every language but Auto-detect has a tag, and no tag is without a language', () => assert.deepEqual(Object.keys(languageTags), languages.slice(1)));

test('control: a wrong name, a missing row or two rows swapped is told', () => {
  const at = languages.indexOf('Hungarian');
  for (const wrong of [languages.with(at, 'Magyar'), languages.toSpliced(at, 1), languages.with(at, languages[at + 1]).with(at + 1, languages[at])]) assert.notDeepEqual(theirs(wrong), joined(top, end));
  assert.equal(joined(top, ['Klingon', ...end]), null);
});
