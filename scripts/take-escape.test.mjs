import assert from 'node:assert/strict';
import { test } from 'node:test';
import { takeEscape } from '../app/src/components/takeEscape.ts';

test('Find and the away card leave Escape to the phone’s list of bots or an open menu', (t) => {
  const win = new EventTarget(), doc = new EventTarget();
  const was = { window: globalThis.window, document: globalThis.document, Element: globalThis.Element };
  Object.assign(globalThis, { window: win, document: doc, Element: class {} });
  let acted = 0;
  const box = { closest: () => null };
  const remove = takeEscape(() => box, () => acted++);
  t.after(() => { remove(); Object.assign(globalThis, was); });
  const press = (open) => {
    doc.querySelector = (q) => open && q.split(/,\s*/).includes(open) ? {} : null;
    const key = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });
    win.dispatchEvent(key);
    return [acted, key.defaultPrevented];
  };
  assert.deepEqual(press('[data-rail-open]'), [0, false], 'the first Escape belongs to the drawer');
  assert.deepEqual(press('[role=menu]'), [0, false], 'a menu also takes precedence');
  assert.deepEqual(press(null), [1, true], 'once shut, the next Escape acts and is taken');
});
