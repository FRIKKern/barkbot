// A code block is heard by its language (app/src/components/codeName.ts, CodeBlock.tsx): a ```ts box is a
// group named "TypeScript code", a wide block's scroll area has the same name, and the "ts" caption is hidden
// from a screen reader so it is not read as the letters "t s". Before: the box had no name, the caption was
// read as "ts", and a wide block's scroll area was "Code" for every language. Node only: starts no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { codeName } from '../app/src/components/codeName.ts';

test('a known fence word is spelled out, whatever its case or spaces', () => {
  assert.equal(codeName('ts'), 'TypeScript code');
  assert.equal(codeName('TS'), 'TypeScript code');
  assert.equal(codeName(' py '), 'Python code');
  assert.equal(codeName('sh'), 'Shell code');
  assert.equal(codeName('json'), 'JSON code');
  assert.equal(codeName('c++'), 'C++ code');
});

test('an unknown word is read as typed; a bare, blank or plain-text fence is just Code', () => {
  assert.equal(codeName('zig'), 'zig code');
  assert.equal(codeName(undefined), 'Code');
  assert.equal(codeName(''), 'Code');
  assert.equal(codeName('   '), 'Code');
  assert.equal(codeName('text'), 'Code');
  assert.equal(codeName('Plaintext'), 'Code');
});

// The block itself: JSX that Node cannot run, so its source is read. Each line is one guard; removing it fails here.
test('a fence word that names a built-in property is read as typed, never as that property', () => {
  for (const word of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) assert.equal(codeName(word), `${word} code`);
});

const src = readFileSync(new URL('../app/src/components/CodeBlock.tsx', import.meta.url), 'utf8');

test('CodeBlock names its box a group by the language', () => {
  assert.match(src, /const name = codeName\(lang\)/);
  assert.match(src, /className="code-box"[^>]*role="group"[^>]*aria-label=\{name\}/);
});

test('CodeBlock hides the caption from a screen reader, which hears the name instead', () => {
  assert.match(src, /<span className="code-lang"[^>]*aria-hidden="true"/);
});

test("a wide block's scroll area takes the same name, not a bare Code", () => {
  assert.match(src, /tabIndex: 0, 'aria-label': name/);
  assert.doesNotMatch(src, /'aria-label': 'Code'/);
});
