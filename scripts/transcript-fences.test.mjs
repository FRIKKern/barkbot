// Code fences in a reply as the transcript draws it (app/src/components/blocks.ts, used by Transcript.tsx
// and Share's formatted copy). Before:
// - A ``` fence ended at the first line of exactly ```, so a ```` fence that shows a ``` block ended inside
//   it: the rest of the block was drawn as words, and the ```` line after it opened a new code block that
//   took the reply's words after it.
// - A longer closing line (`````) did not end a ``` fence, so everything after it was drawn as code.
// - A ~~~ fence was not a code block at all: its lines were drawn as words, a table inside it as a table.
// Voice chat (chat/speak.ts) and the hover preview (chat/previews.ts) already close a fence only on a line
// of its own with at least as many of the same mark; the transcript now does too.
// Node only: blocks.ts has no imports, so no browser and no installed packages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { blocks } = await import('../app/src/components/blocks.ts');

test('a ``` block inside a ```` fence is code, and the words after the fence are a paragraph', () => {
  assert.deepEqual(blocks('Here:\n````md\n```js\nx = 1\n```\n````\nDone.'), [
    { kind: 'p', text: 'Here:' },
    { kind: 'pre', text: '```js\nx = 1\n```', lang: 'md' },
    { kind: 'p', text: 'Done.' },
  ]);
});

test('a longer closing line, with spaces around it, ends a ``` fence', () => {
  assert.deepEqual(blocks('```sh\necho hi\n  `````  \nok'), [
    { kind: 'pre', text: 'echo hi', lang: 'sh' },
    { kind: 'p', text: 'ok' },
  ]);
  // A ~~~ line does not end a ``` fence: it is code.
  assert.deepEqual(blocks('```\na\n~~~\nb\n```\nok'), [
    { kind: 'pre', text: 'a\n~~~\nb' },
    { kind: 'p', text: 'ok' },
  ]);
});

test('a ~~~ fence is a code block with its language; a ``` or shorter ~~~ line inside it is code', () => {
  assert.deepEqual(blocks('~~~python\nprint(1)\n~~~\nDone.'), [
    { kind: 'pre', text: 'print(1)', lang: 'python' },
    { kind: 'p', text: 'Done.' },
  ]);
  assert.deepEqual(blocks('~~~\n| a | b |\n|---|---|\n```\n~~~\nafter'), [
    { kind: 'pre', text: '| a | b |\n|---|---|\n```' },
    { kind: 'p', text: 'after' },
  ]);
  assert.deepEqual(blocks('~~~~\n~~~\ninner\n~~~\n~~~~~\nend'), [
    { kind: 'pre', text: '~~~\ninner\n~~~' },
    { kind: 'p', text: 'end' },
  ]);
});

test('control: plain fences, an unclosed one, one under a list item and struck words read as before', () => {
  assert.deepEqual(blocks('```ts\nconst a = 1\n```\nok'), [
    { kind: 'pre', text: 'const a = 1', lang: 'ts' },
    { kind: 'p', text: 'ok' },
  ]);
  assert.deepEqual(blocks('Run:\n```py\nprint(1)'), [
    { kind: 'p', text: 'Run:' },
    { kind: 'pre', text: 'print(1)', lang: 'py' },
  ]);
  assert.deepEqual(blocks('1. Install:\n   ```sh\n   npm i\n   ```\n2. Run'), [
    { kind: 'ol', start: 1, items: [{ text: 'Install:', lists: [{ kind: 'pre', text: 'npm i', lang: 'sh' }] }, { text: 'Run', lists: [] }] },
  ]);
  assert.deepEqual(blocks('~~struck~~ words'), [{ kind: 'p', text: '~~struck~~ words' }]);
  // Windows line ends close a fence as before, and the code keeps no \r (scripts/crlf-reply-blocks.test.mjs).
  assert.deepEqual(blocks('```\r\nx\r\n```\r\nok'), [
    { kind: 'pre', text: 'x' },
    { kind: 'p', text: 'ok' },
  ]);
});

// A fence on a list item's own line (blocks.ts itemCode). Before, "```sh" was the item's words, its closing line opened a
// block with no end, and all the reply after it was code.
const code = (text, lang) => ({ kind: 'pre', text, ...(lang ? { lang } : {}) });

test('a bare line in a template is code, even inside a quote', () => {
  const script = ['P = """', '    ```json', '    {}', '    ```', 'https://example.com/inside', '"""'];
  const after = 'Done. https://example.com/out';
  const lines = ['```py', ...script, '```', after];
  const expected = [code(script.join('\n'), 'py'), { kind: 'p', text: after }];
  assert.deepEqual(blocks(lines.join('\n')), expected);
  assert.deepEqual(blocks(blocks(lines.map((s) => '> ' + s).join('\r\n'))[0].text), expected);
});

test('only a flush-left fence needs its end in the first four columns', () => {
  for (const mark of ['```', '~~~']) {
    for (const pad of ['', ' ', '  ', '   ']) {
      assert.deepEqual(blocks([mark, 'a', pad + mark + mark + '\t', mark, 'b', mark].join('\r\n')), [code('a'), code('b')]);
    }
    for (const pad of ['    ', '\t', '  \t']) {
      const body = ['x', pad + mark, 'still code'].join('\n');
      assert.deepEqual(blocks(mark + '\n' + body), [code(body)]);
      assert.deepEqual(blocks('    ' + mark + '\nx\n' + pad + mark + '\nafter'), [code('x'), { kind: 'p', text: 'after' }]);
    }
  }
  const [steps, end] = blocks('1. Install:\n    ```sh\n    npm i\n    ```\nDone.');
  assert.deepEqual(steps.items[0].lists, [code('npm i', 'sh')]);
  assert.deepEqual(end, { kind: 'p', text: 'Done.' });
});

test('"- ```sh" and "1. ```sh" are the item\'s code block, and the words after it are words', () => {
  assert.deepEqual(blocks('- ```sh\n  npm i\n  ```\nThen wait.'), [
    { kind: 'ul', start: 1, items: [{ text: '', lists: [code('npm i', 'sh')] }] },
    { kind: 'p', text: 'Then wait.' },
  ]);
  assert.deepEqual(blocks('1. ```sh\n   npm i\n     --force\n   ```\n   Then it runs.\n2. Run'), [
    { kind: 'ol', start: 1, items: [{ text: '', lists: [code('npm i\n  --force', 'sh'), { kind: 'p', text: 'Then it runs.' }] }, { text: 'Run', lists: [] }] },
  ]);
  // Under another item, with the closing line at the marker.
  assert.deepEqual(blocks('- a\n  - ~~~\n    x\n  ~~~\n- b'), [
    { kind: 'ul', start: 1, items: [{ text: 'a', lists: [{ kind: 'ul', start: 1, items: [{ text: '', lists: [code('x')] }] }] }, { text: 'b', lists: [] }] },
  ]);
});

test('its code with no indent is taken as written; code that never closes ends with its item', () => {
  assert.deepEqual(blocks('- ```py\ndef f():\n  return 1\n```\nDone.'), [
    { kind: 'ul', start: 1, items: [{ text: '', lists: [code('def f():\n  return 1', 'py')] }] },
    { kind: 'p', text: 'Done.' },
  ]);
  assert.deepEqual(blocks('- ```sh\n  npm i\n\n- Run\n\nDone.'), [
    { kind: 'ul', start: 1, items: [{ text: '', lists: [code('npm i', 'sh')] }, { text: 'Run', lists: [] }] },
    { kind: 'p', text: 'Done.' },
  ]);
});

test('control: an item that only shows the mark keeps its words, and takes no block after the list', () => {
  assert.deepEqual(blocks('Marks:\n- ```\n- ~~~\n\n```js\nx\n```\nok'), [
    { kind: 'p', text: 'Marks:' },
    { kind: 'ul', start: 1, items: [{ text: '```', lists: [] }, { text: '~~~', lists: [] }] },
    code('x', 'js'),
    { kind: 'p', text: 'ok' },
  ]);
  for (const after of ['```\nx\n```\nok', 'So:\n```\nx\n```\nok']) {
    const got = blocks(`- \`\`\`\n\n${after}`);
    assert.deepEqual(got[0], { kind: 'ul', start: 1, items: [{ text: '```', lists: [] }] }, after);
    assert.deepEqual(got.slice(-2), [code('x'), { kind: 'p', text: 'ok' }], after);
  }
  assert.deepEqual(blocks('- ```npm test``` runs.'), [{ kind: 'ul', start: 1, items: [{ text: '```npm test``` runs.', lists: [] }] }]);
});

test('Copy code under a step keeps Python indentation when the code starts flush left', () => {
  const python = 'def total(items):\n  return sum(items)';
  const reply = ['1. Add this function:', '   ```python', python, '   ```', '2. Run it.'].join('\n');
  assert.deepEqual(blocks(reply), [
    { kind: 'ol', start: 1, items: [
      { text: 'Add this function:', lists: [code(python, 'python')] },
      { text: 'Run it.', lists: [] },
    ] },
  ]);
});

test('a blank first line does not decide how much of the step’s indent to remove', () => {
  for (const pad of ['', '  ']) {
    const reply = ['- Settings:', '  ~~~yaml', '', pad + 'server:', pad + '  port: 8080', '  ~~~'].join('\r\n');
    assert.deepEqual(blocks(reply)[0].items[0].lists, [code('\nserver:\n  port: 8080', 'yaml')]);
  }
});
