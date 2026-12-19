// Library's search, Go to bot and Connect apps (app/src/components/overlays/data.ts matchWords) take case
// aside, but a Greek capital Σ lowers to σ or to the final ς by the letters around it. Before, "ΟΔΟΣ" typed
// alone lowered to "οδος" and the same word in a file named ΟΔΟΣ.txt to "οδοσ.txt", so typing the name as
// shown found nothing. Now ς and σ are one letter to the search.
// Node only: data.ts imports nothing, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchWords } from '../app/src/components/overlays/data.ts';

test('a capital Greek name is found by typing it as shown', () => {
  assert.ok(matchWords('ΟΔΟΣ')(['ΟΔΟΣ.txt']));
  assert.ok(matchWords('ΛΟΓΟΣ notes')(['ΛΟΓΟΣ.notes.pdf']));
});

test('a final ς typed in lower case finds the capital word, and σ finds ς', () => {
  assert.ok(matchWords('οδος')(['ΟΔΟΣ.txt']));
  assert.ok(matchWords('οδοσ')(['Οδός']));
});

test('case and accents are still aside, and a word not there still finds nothing', () => {
  assert.ok(matchWords('οδος')(['Οδός.pdf']));
  assert.ok(matchWords('cafe')(['Café']));
  assert.equal(matchWords('οδοι')(['ΟΔΟΣ.txt']), false);
});
