// A word from a person or a reply is looked up in a table by its own keys only, never by a built-in
// property every object has. Before: saying "constructor" in English dictation threw (said is not
// iterable) and the spoken words never reached Prompt (chat/dictation-words.ts); a reply whose code
// fence said ```constructor or ```__proto__ threw while its code block was drawn
// (components/highlight.ts). codeName.ts already guards its own table this way (code-name.test.mjs).
// Node only: React is a stand-in, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const react = 'export const createElement = (type, props, text) => ({type, className: props.className, text})';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'react') return next(`data:text/javascript,${encodeURIComponent(react)}`, context);
    return next(specifier, context);
  },
});

const { dictated } = await import('../app/src/chat/dictation-words.ts');
const { highlight } = await import('../app/src/components/highlight.ts');

const BUILT_IN = ['constructor', '__proto__', 'tostring', 'hasownproperty', 'valueof'];

test('a dictated word that names a built-in property is a word, not a mark', () => {
  for (const word of BUILT_IN) {
    assert.deepEqual(dictated(word, 'en-US'), [word]);
    assert.deepEqual(dictated(`call the ${word} period`, 'en-US'), [`call the ${word}.`]);
  }
  assert.deepEqual(dictated('Constructor comma new line done', 'en-GB'), ['Constructor,', 'done']);
});

test('control: spoken marks still become marks', () => {
  assert.deepEqual(dictated('hello comma world full stop new paragraph next', 'en-US'), ['hello, world.', '', 'Next']);
  assert.deepEqual(dictated('constructor', 'nb-NO'), ['constructor']);
});

test('a code fence word that names a built-in property leaves the block plain', () => {
  for (const word of BUILT_IN) assert.equal(highlight('const a = 1', word), 'const a = 1');
  assert.equal(highlight('x', 'Constructor'), 'x');
});

test('control: a known fence word still colours its block', () => {
  assert.deepEqual(highlight('const a = 1', 'ts'), [{ type: 'span', className: 'tok-kw', text: 'const' }, ' a = ', { type: 'span', className: 'tok-num', text: '1' }]);
  assert.equal(highlight('let c = 1', 'rust'), 'let c = 1');
});
