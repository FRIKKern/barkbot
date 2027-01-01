// Edit the description on the bot's page without submitting it again. Keep React's hook
// slots between draws, as in name-way-out.test.mjs. The input and its note are BotLine's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url);
const vite = createRequire(new URL('package.json', app)).resolve('vite');
const { transformWithOxc } = await import(pathToFileURL(vite).href);
const file = new URL('src/components/BotLine.tsx', app);
const { code } = await transformWithOxc(readFileSync(file, 'utf8'), 'BotLine.tsx', { jsx: { runtime: 'automatic', development: false } });
const stubs = {
  react: REACT + '\nexport const useId = () => "description-note"',
  'react/jsx-runtime': 'export const Fragment = "fragment", jsx = (type, props) => ({type, props}), jsxs = jsx',
};
const hooks = registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
    if (context.parentURL?.includes('/app/src/') && name.startsWith('.') && !name.endsWith('.ts')) return next(name + '.ts', context);
    return next(name, context);
  },
  load: (url, context, next) => url === file.href ? { format: 'module', shortCircuit: true, source: code } : next(url, context),
});
const { render, reset } = await import('react');
const { BotLine } = await import(file.href);
const { lineRefused, lineWords } = await import('../app/src/chat/describe-again.ts');
hooks.deregister();

function field(t, line, note) {
  t.after(reset);
  const sent = [], box = { value: line };
  const draw = () => {
    const [input, warning] = render(() => BotLine({ line, note, onLine: (text) => sent.push(text) })).props.children;
    input.props.ref.current = box;
    box.value = input.props.value;
    assert.equal(input.props['aria-describedby'], warning?.props.id);
    assert.equal(input.props['aria-invalid'], warning ? true : undefined);
    return { input: input.props, warning: warning?.props.children };
  };
  draw();
  return {
    sent,
    edit(text) {
      const { input } = draw();
      box.value = text;
      input.onChange({ target: box });
      return draw().warning;
    },
    key(key) {
      draw().input.onKeyDown({ key, nativeEvent: {}, currentTarget: box, preventDefault() {} });
      return draw();
    },
  };
}

test('after a refusal the count follows the edit, clears at 160 and comes back on Escape', (t) => {
  const fits = '👍🏽'.repeat(160), line = fits + 'ab';
  const note = lineWords({ name: line, why: lineRefused(line), tries: 0, trying: false });
  const f = field(t, line, note);
  assert.match(note, /162 characters/);
  assert.match(f.edit(fits + 'a'), /161 characters, and the most is 160/);
  assert.equal(f.edit(fits), undefined);
  const back = f.key('Escape');
  assert.equal(back.input.value, line);
  assert.equal(back.warning, note);
  assert.equal(f.edit(' ' + fits + ' '), undefined);
  assert.deepEqual(f.sent, []);
  f.key('Enter');
  assert.deepEqual(f.sent, [fits]);
});

test('a failed save keeps its retry control while editing, and an ordinary draft has no note', (t) => {
  const retry = { type: 'button', props: { children: 'Try again' } };
  assert.equal(field(t, 'Notes', retry).edit('Meeting notes'), retry);
  reset();
  assert.equal(field(t, 'Notes', undefined).edit('a'.repeat(161)), undefined);
});
