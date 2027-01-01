// The same row is checked by its rendered words in lib/reply-table.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './lib/data.mjs';
import { spaceRow } from './lib/reply-table.mjs';
import { blocks } from '../app/src/components/blocks.ts';
import { codeText } from '../app/src/chat/inline-spans.ts';

test('a reply table keeps the difference between two spaces and one in code', () => {
  const [table] = blocks('| Before | After | Prose |\n|---|---|---|\n' + spaceRow);
  const [before, after, prose] = table.rows[0];
  assert.deepEqual([codeText(before), codeText(after), prose], ['New  York', 'New York', 'New  York']);

  const css = read('app/src/styles/transcript.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.bubble-text table\s*\{[^}]*white-space:\s*normal\b/, 'ordinary table prose still folds spaces');
  assert.ok(/\.bubble-text table code\s*\{[^}]*white-space:\s*(?:pre-wrap|break-spaces)\b/.test(css),
    'table code must preserve spaces instead of inheriting normal from the table');
});
