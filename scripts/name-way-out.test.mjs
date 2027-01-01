// The Bot name field (app/src/components/Details.tsx BotName) as it is left: by Enter, a click elsewhere or a page that is asked to go
// (chat/useNamesLeave.ts), and by Command and a digit, or Back. A name typed there goes with the mark of the page it was typed on, and is written
// only where that mark is the server's own. The component, the hook and the savers (chat/rename-again.ts) run with stand-in React and a stand-in
// server; the live page is scripts/lib/rename-reach.mjs, and the server's own check scripts/account-place.test.mjs. Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';
import { NOT_SAME, noteTyped, renamers, renameWords, typedOn } from '../app/src/chat/rename-again.ts';

const app = new URL('../app/', import.meta.url), asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const source = readFileSync(new URL('src/components/Details.tsx', app), 'utf8'), at = source.indexOf('\nfunction BotName(') + 1;
assert.ok(at > 0, 'Details.tsx has the field');
const own = source.slice(at, source.indexOf('\n}\n', at) + 3);
const { code } = await transformWithOxc(`import {useLayoutEffect, useRef, useState} from 'react'\nimport {blankName} from '${new URL('src/components/blankName.ts', app)}'\nexport ${own}`, 'BotName.tsx', { jsx: { runtime: 'automatic', development: false } });
const hooks = registerHooks({
  resolve: (name, context, next) => (name === 'react' ? next(asData(REACT), context) : name === 'react/jsx-runtime' ? next(asData('export const jsx = (type, props) => ({type, props}), jsxs = jsx'), context) : next(name, context)),
  load: (url, context, next) => (url.endsWith('/chat/useNamesLeave.ts') ? { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url), 'utf8')) } : next(url, context)),
});
const { effectsAgain, render, reset } = await import('react');
const { BotName } = await import(asData(code));
const { useNamesLeave } = await import('../app/src/chat/useNamesLeave.ts');
hooks.deregister();
const tick = () => new Promise((r) => setImmediate(r));

/** Uma's field, on a page with this mark. `asked`: each name the page asked the server to save, and the mark it came with. `server.mark`: the
 *  server's own; as renameBot does, it refuses a name that comes with any other. `wrote`: the names it wrote. `line`: what the page says. */
function field(t, account, server = { mark: account }) {
  let another = false, note = null;
  const asked = [], wrote = [], now = { name: 'Uma', account };
  const box = { value: '', blur() { document.activeElement = null; draw().onBlur({ currentTarget: box }); draw(); } };
  Object.assign(globalThis, { window: new EventTarget(), document: { activeElement: null, querySelector: (s) => (s === '.who-name' ? box : null) } });
  t.after(() => { reset(); delete globalThis.window; delete globalThis.document; });
  const of = renamers(async (id, name) => {
    const mark = typedOn(id, name);
    asked.push([name, mark]);
    if (mark !== undefined && mark !== server.mark) throw new Error(NOT_SAME);
    wrote.push(name);
  }, (_, n) => { note = n; }, true);
  const draw = () => {
    let el;
    for (let i = 0; i < 2; i++) el = render(() => {
      useNamesLeave((ids) => of.unsaved(ids), ['uma']);
      return BotName({
        id: 'uma', name: now.name, picked: () => another, typedAs: { account: now.account, note: noteTyped },
        onRename: (name) => { now.name = name; void of('uma').rename('uma', name); }, // the page shows the new name at once
      });
    });
    el.props.ref.current = box; box.value = el.props.value;
    return el.props;
  };
  draw(); effectsAgain(); // the field is there now
  const f = {
    asked, wrote, server, shows: () => draw().value, line: () => note && renameWords(note), again: () => of('uma').again(),
    type: (text) => { const p = draw(); document.activeElement = box; box.value = text; p.onChange({ target: box }); assert.equal(draw().value, text, 'the field holds what was typed'); },
    unheard: (text) => { const p = draw(); box.value = text; p.onBlur({ currentTarget: box }); draw(); }, // words put in with no change heard
    reads: (account, name = now.name) => { now.account = account; now.name = name; draw(); }, // the page's bots were read again
    asks: () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; },
    enter: () => draw().onKeyDown({ key: 'Enter', nativeEvent: {}, currentTarget: box }),
    escape: () => draw().onKeyDown({ key: 'Escape', nativeEvent: {}, currentTarget: box, preventDefault() {} }),
    title: () => draw().title,
    leave: () => box.blur(), // a click elsewhere
    reload: () => assert.equal(f.asks(), true, 'the browser asks first, as the name is on its way'),
    back: () => { draw(); window.dispatchEvent(new Event('popstate')); draw(); },
    digit: () => { draw(); another = true; reset(); }, // another bot is picked, and the field goes at the press
    gone: () => { draw(); reset(); }, // the page goes by itself
  };
  return f;
}

test('Bot name follows a fresh read of the same bot unless a rename is in progress', (t) => {
  const f = field(t, 'mark-a');
  assert.equal(f.shows(), 'Uma');
  f.reads('mark-a', 'Pine');
  assert.deepEqual([f.shows(), f.title()], ['Pine', 'Pine']);
  f.leave();
  assert.deepEqual(f.asked, [], 'leaving the refreshed field is not a rename');

  f.type('Cedar');
  f.reads('mark-a', 'Oak');
  assert.deepEqual([f.shows(), f.title()], ['Cedar', 'Cedar']);
  f.escape();
  assert.equal(f.shows(), 'Oak');
  assert.deepEqual(f.asked, []);
});

test('Bot name gives the whole name on hover, including the end that changes during a rename', async (t) => {
  const f = field(t, 'mark-a');
  const prefix = 'Quarterly planning and delivery for the northern region — ';
  const old = prefix + 'April', next = prefix + 'May';
  f.type(old);
  f.enter();
  await tick();
  assert.equal(f.title(), old, 'the full name is available without entering the field');
  f.type(next);
  assert.equal(f.title(), next);
  f.escape();
  assert.equal(f.title(), old);
  assert.deepEqual(f.wrote, [old]);
});

for (const [way, what] of [['enter', 'Enter'], ['leave', 'a click elsewhere'], ['reload', 'a page that is asked to go']]) {
  test(`${what}: a name typed on a page with another mark than the server's, or while the server does not know its own, is not written; the line says so, and it stays in the field`, async (t) => {
    for (const other of ['mark-b', undefined]) {
      const f = field(t, 'mark-a', { mark: other });
      f.type('Ume');
      assert.deepEqual([f.asked, f.line()], [[], null], 'control: nothing before it');
      f[way](); await tick();
      assert.deepEqual(f.wrote, [], `the server's mark is ${other}`);
      assert.deepEqual([f.asked, f.shows(), f.asks()], [[['Ume', 'mark-a']], 'Ume', true]);
      assert.equal(f.line(), `“Ume” was not saved, so a reload will show the old name: ${NOT_SAME}`);
      f.server.mark = 'mark-a'; // it knows it now
      await f.again();
      assert.deepEqual([f.wrote, f.asked.length, f.line(), f.asks()], [['Ume'], 2, null, false], 'Try again saves it, once');
      reset();
    }
  });
  test(`${what}: on a page that does not know its mark the name is not written, by Try again either; the line says so, and it stays in the field`, async (t) => {
    const f = field(t, undefined, { mark: 'mark-a' });
    f.type('Ume'); f[way](); await tick();
    assert.deepEqual(f.wrote, []);
    assert.deepEqual([f.asked, f.shows(), f.asks()], [[['Ume', '']], 'Ume', true]);
    assert.match(f.line(), /^“Ume” was not saved, .* reload and type the name again\.$/);
    await f.again();
    assert.deepEqual([f.wrote, f.asked.length], [[], 2]);
    assert.match(f.line(), /^“Ume” was still not saved after 2 tries, /);
  });
  test(`control: ${what} on a page with the server's mark: asked for at once, written once, with no line; an unchanged name and an emptied field ask for nothing`, async (t) => {
    const f = field(t, 'mark-a');
    f.type('Ume'); f[way]();
    assert.deepEqual(f.asked.map(([name]) => name), ['Ume'], 'no wait');
    await tick();
    assert.deepEqual([f.wrote, f.asked.length, f.line(), f.shows(), f.asks()], [['Ume'], 1, null, 'Ume', false]);
    for (const text of ['Ume', '']) {
      f.type(text);
      if (way === 'reload') assert.equal(f.asks(), false); else f[way]();
      await tick();
      assert.deepEqual([f.wrote, f.asked.length, f.line(), f.shows()], [['Ume'], 1, null, 'Ume'], JSON.stringify(text));
    }
  });
}
test('words that stood in the field with no change heard go with the mark of the page the field came with', async (t) => {
  for (const [account, mark] of [['mark-a', 'mark-a'], [undefined, '']]) {
    const f = field(t, account, { mark: 'mark-a' });
    f.reads('mark-a'); f.unheard('Ume'); await tick();
    assert.deepEqual([f.asked, f.wrote], [[['Ume', mark]], mark ? ['Ume'] : []]);
    reset();
  }
});

for (const way of ['digit', 'back']) {
  test(`${way}: a typed name is asked for at the press, once, and goes with the mark of the page it was typed on`, (t) => {
    const f = field(t, 'mark-a');
    f.type('Ume');
    assert.deepEqual(f.asked, [], 'control: nothing before the press');
    f[way]();
    assert.deepEqual(f.asked, [['Ume', 'mark-a']]);
    if (way === 'back') { f.back(); f.leave(); f.digit(); assert.equal(f.asked.length, 1, 'nothing more by another Back, by leaving the field or by a digit'); }
  });
  test(`${way}: on a page that does not know its mark the name is not asked for, then or later`, (t) => {
    const f = field(t, undefined);
    f.type('Ume');
    f[way]();
    if (way === 'back') { assert.equal(f.shows(), 'Uma', 'the old name is back'); f.leave(); f.digit(); }
    assert.deepEqual(f.asked, []);
  });
}
test('a page read again with another mark while a name stands in the field: what was typed before goes with the first mark, and what was typed on both is not asked for', (t) => {
  const first = field(t, 'mark-a');
  first.type('Ume'); first.reads('mark-b'); first.digit();
  assert.deepEqual(first.asked, [['Ume', 'mark-a']], 'the mark it was typed on');
  for (const was of ['mark-a', undefined]) {
    const f = field(t, was);
    f.type('Ume'); f.reads('mark-b'); f.type('Umer'); f.digit();
    assert.deepEqual(f.asked, [], `${was}, and then mark-b`);
  }
});
test('words typed after Back are not asked for by a digit or by a page that goes; when the field is left they go with the mark of the page they were typed on', (t) => {
  for (const [end, more] of [['digit', []], ['gone', []], ['leave', [['Ume And More', 'mark-a']]]]) {
    const f = field(t, 'mark-a');
    f.type('Ume'); f.back(); f.type('Ume And More'); f[end]();
    assert.deepEqual(f.asked, [['Ume', 'mark-a'], ...more], end);
    reset();
  }
});
test('control: a page that goes by itself with a name in the field saves nothing, whether it knows its mark or not', (t) => {
  for (const account of ['mark-a', undefined]) {
    const f = field(t, account);
    f.type('Ume'); f.gone();
    assert.deepEqual(f.asked, []);
    reset();
  }
});
