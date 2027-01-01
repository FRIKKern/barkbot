// Support's submenu in the account menu (app/src/components/overlays/submenu.ts): whole in the window at every width and
// zoom, and clear of the row it opens from; where it has room to the right it is left to the stylesheet, so nothing moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './lib/data.mjs';
import { submenuPlace } from '../app/src/components/overlays/submenu.ts';

const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
// As the stylesheet has them: the menu 17 in and 66 up, 228 wide; Support's row 118.5 down in it; the submenu beside it.
const MENU = [228, 270], SUB = [200, 112];
const page = (width, height, { left = 17, foot = height < 376 ? 8 : 66 } = {}) => {
  const menu = box(left, Math.max(8, height - foot - MENU[1]), ...MENU), row = box(left + 6, menu.top + 118.5, 216, 32), at = box(menu.right + 4, menu.top + 112.5, ...SUB);
  const to = submenuPlace(at, menu, row, width, height);
  return { to, row, menu, box: to ? box(to.left, to.top, ...SUB) : at };
};
const whole = (b, w, h) => b.left >= 0 && b.top >= 0 && b.right <= w && b.bottom <= h;
const apart = (a, b) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;

test('with room to the right it is not moved: 1042, 720, and 1042 at 200 % zoom', () => {
  for (const [w, h] of [[1042, 760], [720, 760], [521, 380], [449, 844]]) assert.equal(page(w, h).to, null, `${w} x ${h}`);
});

test('at 390 and 320, and 780 and 640 at 200 % zoom, it is whole, under Support and clear of it', () => {
  for (const [w, h] of [[390, 844], [320, 568], [390, 422], [320, 380], [448, 844]]) {
    const p = page(w, h), said = `${w} x ${h}: ${JSON.stringify(p.to)}`;
    assert.ok(whole(p.box, w, h), said); assert.ok(apart(p.box, p.row), said); assert.equal(p.to.over, true, said);
  }
  assert.deepEqual(page(390, 844).to, { left: 23, top: 660.5, over: true });
  assert.equal(whole(box(249, 620.5, ...SUB), 390, 844), false); // control: where it stood
});

test('with no room under Support it goes over it; with room to the left of the menu, there', () => {
  const low = page(390, 240); // its rows scroll there
  assert.ok(whole(low.box, 390, 240) && apart(low.box, low.row), JSON.stringify(low.to)); assert.ok(low.box.bottom <= low.row.top);
  const left = page(520, 760, { left: 280 });
  assert.equal(left.to.over, false); assert.ok(whole(left.box, 520, 760) && apart(left.box, left.menu));
});

test('in a window lower than all of it, it stays inside, and at its side', () => {
  const p = page(600, 180);
  assert.equal(p.to.left, 249); assert.ok(whole(p.box, 600, 180), JSON.stringify(p.to));
});

test('scrolling Support to the middle leaves the same spot free for a second press', () => {
  const css = read('app/src/styles/overlays.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const small = /@media \(max-width: ([\d.]+)px\)\s*\{\s*\.support-menu\s*\{([^}]+)\}/.exec(css);
  const cap = /max-height: max\((\d+)px, (\d+)dvh - (\d+)px\)/.exec(small?.[2] ?? '');
  for (const [width, height, scroll] of [[390, 204, 36], [320, 180, 52], [448, 240, 22]]) {
    const menu = box(17, 8, MENU[0], height - 16), row = box(23, menu.top + 118.5 - scroll, 216, 32);
    const limit = cap && width <= Number(small[1]) ? Math.max(+cap[1], height * cap[2] / 100 - cap[3]) : Infinity;
    const at = box(menu.right + 4, menu.top + 112.5, SUB[0], Math.min(SUB[1], limit));
    const to = submenuPlace(at, menu, row, width, height), placed = box(to.left, to.top, at.width, at.height);
    assert.ok(whole(placed, width, height) && apart(placed, row), JSON.stringify({ row, placed }));
    assert.ok(placed.height >= 44, 'room for a row and its padding');
  }
  assert.match(small[2], /overflow: hidden auto/, 'the other actions scroll into view');
});

test('the menu places it by that, parts it from the rows it lies on, and lets a second press take it away', () => {
  const menus = read('app/src/components/overlays/Menus.tsx'), css = read('app/src/styles/overlays.css');
  assert.match(menus, /submenuPlace\(el\.getBoundingClientRect\(\), root, row, innerWidth, innerHeight\)/);
  assert.match(menus, /if \(document\.getElementById\(subId\)\?\.hasAttribute\('data-over'\)\) back\(\)/);
  assert.match(css, /\.support-menu\[data-over\] \{[^}]*box-shadow: inset 0 0 0 1px var\(--wash-10\), 0 0 0 1px/);
});
