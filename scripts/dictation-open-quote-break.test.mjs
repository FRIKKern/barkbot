// Spoken punctuation (app/src/chat/dictation-words.ts, Composer.tsx's Start voice input): an open quote
// joins the word after it. Said just before "new line" or "new paragraph", the word after it is on the
// next line, so the quote goes there. Before, it was left dangling at the end of the line above, and the
// quoted words below opened with no quote: 'she wrote colon open quote new paragraph dear team' read
// 'she wrote: "' then 'Dear team'. Node only: no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dictated } from '../app/src/chat/dictation-words.ts';

test('an open quote said before a new paragraph opens the next paragraph, not the end of this one', () => {
  assert.deepEqual(
    dictated('she wrote colon open quote new paragraph dear team comma thanks close quote', 'en-US'),
    ['she wrote:', '', '"Dear team, thanks"'],
  );
});

test('an open quote said before a new line goes onto the next line\'s first word', () => {
  assert.deepEqual(dictated('note open quote new line hello close quote', 'en-GB'), ['note', '"hello"']);
  assert.deepEqual(dictated('open quote new line hi', 'en'), ['', '"hi']);
  // A quote opened with nothing after it still shows, on the line it would have opened.
  assert.deepEqual(dictated('hi open quote new line', 'en-US'), ['hi', '"']);
});

test('the marks around it read as before', () => {
  assert.deepEqual(dictated('note colon open quote hi close quote new paragraph done', 'en-US'), ['note: "hi"', '', 'Done']);
  assert.deepEqual(dictated('hello comma world period new line next', 'en-US'), ['hello, world.', 'Next']);
  assert.deepEqual(dictated('a dash b semicolon c', 'en-US'), ['a - b; c']);
  // With no break after it, a quote opened last stays at the end, as before.
  assert.deepEqual(dictated('hi open quote', 'en-US'), ['hi "']);
  // Other languages stay as heard.
  assert.deepEqual(dictated('open quote new line hi', 'da-DK'), ['open quote new line hi']);
});
