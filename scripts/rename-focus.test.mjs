// Rename on a bot tile's menu, for a bot whose page loads slowly (app/src/components/renameAsk.ts,
// Shell.tsx): the page that comes gives Bot name the focus only if the person did not go on
// elsewhere meanwhile, once per ask, and only for the newest ask. Node only: no browser, no page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askRename, canTakeFocus, dropRename, takeRename } from '../app/src/components/renameAsk.ts';

// A window that counts its listeners, so an ask that is over is seen to stop listening.
class Win extends EventTarget {
  live = 0;
  addEventListener(...a) { this.live++; super.addEventListener(...a); }
  removeEventListener(...a) { this.live--; super.removeEventListener(...a); }
}
const key = (k, more = {}) => Object.assign(new Event('keydown'), { key: k, repeat: false, ...more });
const press = () => new Event('pointerdown');

// The Shell effect's steps for a pick of `id` that loads: while it loads, then on its page with the
// panel closed (it opens), then with it open. What it did, in order.
function load(id) {
  const did = [];
  did.push(takeRename('a', true, false)); // the pick loads: the old page, between
  const first = takeRename(id, false, false);
  did.push(first);
  if (first === 'open') did.push(takeRename(id, false, true));
  return did;
}

test('(e) a key pressed while the pick loads keeps the focus where the person put it', () => {
  const win = new Win();
  askRename('b', win);
  win.dispatchEvent(key('Tab'));
  assert.deepEqual(load('b'), ['none', 'drop']);
  assert.equal(win.live, 0, 'the dropped ask stops listening');
});

test('(e) a press (a click or tap) while the pick loads keeps the focus where the person put it', () => {
  const win = new Win();
  askRename('b', win);
  win.dispatchEvent(press());
  assert.deepEqual(load('b'), ['none', 'drop']);
});

test('(e) ⌘K (Go to bot) and Escape while the pick loads count as going on elsewhere', () => {
  for (const k of [key('k', { metaKey: true }), key('Escape')]) {
    const win = new Win();
    askRename('b', win);
    win.dispatchEvent(key('Meta'));
    win.dispatchEvent(k);
    assert.deepEqual(load('b'), ['none', 'drop'], k.key);
  }
});

test('nothing pressed meanwhile: the panel opens, then Bot name takes the focus, once', () => {
  const win = new Win();
  askRename('b', win);
  // A modifier alone, or the Enter that chose Rename held down, is no move of the person's.
  win.dispatchEvent(key('Shift'));
  win.dispatchEvent(key('Enter', { repeat: true }));
  assert.deepEqual(load('b'), ['none', 'open', 'focus']);
  // (d) one focus per ask: a later render of the same page does nothing more.
  assert.equal(takeRename('b', false, true), 'none');
  assert.equal(win.live, 0, 'the spent ask stops listening');
});

test('Rename on the open bot: no pick, its panel open, Bot name takes the focus at once', () => {
  const win = new Win();
  askRename('a', win);
  assert.equal(takeRename('a', false, true), 'focus');
});

test('(b) a newer Rename replaces the older: the older bot\'s page gives no focus, the newer\'s does', () => {
  const win = new Win();
  askRename('b', win);
  askRename('c', win);
  assert.equal(win.live, 2, 'one ask listens, not two');
  assert.equal(takeRename('b', false, true), 'drop');
  // That page dropped it, as a pick that ends on another bot always did; asked again, it holds.
  askRename('c', win);
  assert.equal(takeRename('c', false, true), 'focus');
});

test('(d) a move before the newer ask does not spoil it, and one after it spoils only it', () => {
  const win = new Win();
  askRename('b', win);
  win.dispatchEvent(key('Tab'));
  askRename('b', win);
  assert.equal(takeRename('b', false, true), 'focus');
  askRename('b', win);
  win.dispatchEvent(key('Tab'));
  assert.equal(takeRename('b', false, true), 'drop');
  assert.equal(win.live, 0);
});

test('(c) the field takes no focus when it is gone or under an inert layer (a modal on top, a closed panel)', () => {
  const field = (isConnected, inert) => ({ isConnected, closest: (s) => (s === '[inert]' && inert ? {} : null) });
  assert.equal(canTakeFocus(field(true, false)), true);
  assert.equal(canTakeFocus(field(false, false)), false);
  assert.equal(canTakeFocus(field(true, true)), false);
  assert.equal(canTakeFocus(null), false);
});

test('dropRename forgets the ask and its listeners', () => {
  const win = new Win();
  askRename('b', win);
  dropRename();
  assert.equal(win.live, 0);
  assert.equal(takeRename('b', false, true), 'none');
});
