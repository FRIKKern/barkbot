// The phone's rail drawer and the keyboard (app/src/components/railDrawer.ts, Shell.tsx railOpen): opening
// puts the focus on the rail's Tab stop, a focus leaving into the conversation closes the drawer, and a
// pick's new page puts the focus on its own Bots button. Node only: a small stand-in for the page's
// elements, no browser. The live page is held by scripts/lib/rail-phone.mjs (gate-fast).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { backToTile, drawerStart, leaveTile, leftDrawer, notePick, takePick } from '../app/src/components/railDrawer.ts';

// An element: a tag, classes, attributes and a parent. It answers the compound selectors railDrawer.ts
// asks (tag, .class, [name="value"], :not(…), comma lists); no descendant combinators.
const el = (tag, { cls = [], attrs = {}, parent = null, name = tag } = {}) => {
  const node = { tag, cls, attrs, parent, name, kids: [], focused: 0 };
  node.focus = () => { node.focused += 1; };
  node.closest = (sel) => { for (let n = node; n; n = n.parent) if (matches(n, sel)) return n; return null; };
  node.querySelector = (sel) => walk(node).find((n) => n !== node && matches(n, sel)) ?? null;
  parent?.kids.push(node);
  return node;
};
const walk = (n) => [n, ...n.kids.flatMap(walk)];
const simple = (n, part) => {
  let rest = part;
  const not = [...rest.matchAll(/:not\(([^)]*)\)/g)];
  rest = rest.replace(/:not\([^)]*\)/g, '');
  if (not.some(([, inner]) => simple(n, inner))) return false;
  const attrs = [...rest.matchAll(/\[([\w-]+)="([^"]*)"\]/g)];
  rest = rest.replace(/\[[^\]]*\]/g, '');
  if (!attrs.every(([, k, v]) => String(n.attrs[k]) === v)) return false;
  const [tag, ...cls] = rest.split('.');
  return (!tag || tag === n.tag) && cls.every((c) => n.cls.includes(c));
};
const matches = (n, sel) => sel.split(',').some((part) => simple(n, part.trim()));

// The live page's shape at 390: the rail (main tile, list, foot with the account), the conversation, the
// details panel, and a menu at the page's end.
const page = ({ stop = 'b' } = {}) => {
  const body = el('body');
  const app = el('div', { cls: ['app'], parent: body });
  const rail = el('aside', { cls: ['rail'], parent: app });
  const main = el('div', { cls: ['rail-main'], parent: rail });
  const tile = (id) => el('button', { cls: ['rail-tile'], attrs: { tabindex: id === stop ? 0 : -1 }, name: id });
  const mainTile = tile('main');
  mainTile.parent = main; main.kids.push(mainTile);
  const list = el('div', { cls: ['rail-list'], parent: rail });
  for (const id of ['a', 'b', 'c']) { const t = tile(id); t.parent = list; list.kids.push(t); }
  el('button', { cls: ['rail-tile', 'rail-me'], attrs: { tabindex: 0 }, parent: rail, name: 'account' });
  const convo = el('main', { cls: ['convo'], parent: app });
  const head = el('header', { cls: ['convo-head'], parent: convo });
  const bots = el('button', { cls: ['rail-toggle'], parent: head, name: 'Bots' });
  const pill = el('button', { cls: ['bot-pill'], parent: head, name: 'pill' });
  const details = el('aside', { cls: ['details'], parent: app });
  const name = el('input', { cls: ['who-name'], parent: details, name: 'Bot name' });
  const own = el('section', { cls: ['bot-page'], parent: app });
  const share = el('button', { cls: ['bot-page-share'], parent: own, name: 'Share' });
  const menu = el('div', { attrs: { role: 'menu' }, parent: body });
  const row = el('button', { cls: ['menu-item'], parent: menu, name: 'Rename' });
  return { rail, bots, pill, name, share, row };
};

test('opening the drawer: the focus goes to the rail\'s Tab stop (the open bot\'s tile), not the first tile or the account', () => {
  const p = page({ stop: 'b' });
  assert.equal(drawerStart(p.rail)?.name, 'b');
  // The Main Bot open: its tile is the stop.
  assert.equal(drawerStart(page({ stop: 'main' }).rail)?.name, 'main');
  // No tile holds the stop (none yet drawn as it): the first bot tile, never the account button, whose
  // natural Tab stop the selector would otherwise match.
  assert.equal(drawerStart(page({ stop: 'none' }).rail)?.name, 'main');
  // No rail on the page: nothing to focus, nothing thrown.
  assert.equal(drawerStart(null), null);
  assert.equal(drawerStart(undefined), null);
});

test('closing the drawer from the backdrop returns focus to Bots even after the tile has blurred', () => {
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /className="rail-scrim" onClick=\{closeRail\}/);
  const handler = shell.match(/const closeRail = useCallback\([\s\S]*?\n  \}, \[.*?\]\)/);
  assert.ok(handler);
  const { rail, bots, pill } = page();
  const body = rail.closest('body');
  const close = (activeElement, railOpen, onPage = null) => {
    let closed = false;
    runInNewContext(`${handler[0]}\ncloseRail()`, {
      useCallback: (fn) => fn, document: { body, activeElement }, railOpen,
      setRailOpen: (open) => { closed = !open; },
      pageBots: { current: onPage }, botsRef: { current: bots },
    });
    assert.ok(closed);
  };
  close(body, true);
  assert.equal(bots.focused, 1, 'backdrop left focus on the body instead of Bots');
  const other = el('button');
  close(body, true, other);
  assert.equal(other.focused, 1, 'the bot page has its own Bots button');
  close(body, false);
  close(pill, true);
  assert.equal(bots.focused, 1, 'neither a closed drawer on resize nor focus elsewhere requests Bots');
  close(drawerStart(rail), true);
  assert.equal(bots.focused, 2, 'Escape from the tile still returns to Bots');
});

test('a focus leaving the drawer closes it only when it lands in what the drawer covers', () => {
  const p = page();
  assert.equal(leftDrawer(p.bots), true, 'Tab on from the rail\'s end reaches Bots, under the drawer');
  assert.equal(leftDrawer(p.pill), true);
  assert.equal(leftDrawer(p.name), true, 'the details panel is behind the backdrop too');
  assert.equal(leftDrawer(p.share), true, 'so is the bot\'s own page, when the list was opened from it');
  // A tile's menu or the account menu: at the page's end, opened from the rail; the drawer stays.
  assert.equal(leftDrawer(p.row), false);
  // Within the rail (Down to the next tile) and out of the window (no new place): the drawer stays.
  assert.equal(leftDrawer(p.rail.querySelector('.rail-tile')), false);
  assert.equal(leftDrawer(null), false);
  assert.equal(leftDrawer(undefined), false);
  assert.equal(leftDrawer({}), false, 'a place that is not an element (the window) keeps it open');
});

test('typing after a press on empty drawer space uncovers the focused message box', () => {
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  const effect = shell.slice(shell.indexOf('  useEffect(() => {\n    if (!railOpen'), shell.indexOf('  const closePanel ='));
  const { rail, bots, row } = page();
  const prompt = el('div', { cls: ['prompt'], parent: bots.closest('main.convo') });
  const changes = [], listeners = new Map();
  const document = {
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type, fn) => { if (listeners.get(type) === fn) listeners.delete(type); },
  };
  const cleanup = runInNewContext(stripTypeScriptTypes(effect), {
    useEffect: (fn) => fn(), railOpen: true, PHONE: 'phone', matchMedia: () => ({ matches: true }),
    document, drawerStart, leftDrawer, botsRef: { current: bots }, setRailOpen: (open) => changes.push(open),
  });
  const tile = drawerStart(rail);
  const move = (from, to) => {
    if (from) listeners.get('focusout')?.({ target: from, relatedTarget: to });
    if (to) listeners.get('focusin')?.({ target: to, relatedTarget: from });
  };
  move(tile, row);
  move(row, tile);
  move(tile, null);
  assert.deepEqual(changes, [], 'a menu, a tile and a blur alone keep the drawer open');
  move(null, prompt);
  assert.deepEqual(changes, [false], 'Prompt gained focus after the tile had already blurred');
  cleanup();
  assert.equal(listeners.size, 0);
});

test('a pick from the drawer is taken once, by the picked bot\'s page only', () => {
  notePick('b', true);
  assert.equal(takePick('b'), true, 'the page made for Bot b puts the focus on its Bots button');
  assert.equal(takePick('b'), false, 'StrictMode\'s second run, or the next page for b, takes nothing');

  // A page opened another way (⌘K, the While you were away card) clears it, so a later page for that
  // bot does not take the focus.
  notePick('b', true);
  assert.equal(takePick('c'), false);
  assert.equal(takePick('b'), false);

  // A pick that is not from the drawer (a desktop tile, ⌘ and a digit) clears an older drawer pick.
  notePick('b', true);
  notePick('c', false);
  assert.equal(takePick('b'), false);
  assert.equal(takePick('c'), false);
});

test('the tile the keyboard was on as a page went is the one the next page gives the focus, once; a mouse\'s and the account\'s are not', async () => {
  // A tile as the list draws it: in a box that names its bot, but for the Main Bot's, over the list.
  const tile = (id, { seen = true, me = false } = {}) => {
    const t = { id, matches: (q) => q === ':focus-visible' && seen };
    t.closest = (q) => (q === '.rail-tile:not(.rail-me)' ? (me ? null : t) : q === '[data-bot]' && id !== 'main' ? { dataset: { bot: id } } : null);
    return t;
  };
  const rail = (open, ...ids) => ({
    querySelector: (q) => (q === '.rail-main .rail-tile' ? tile('main') : q === '.rail-tile[tabindex="0"]:not(.rail-me)' ? tile(open) : null),
    querySelectorAll: (q) => (q === '[data-bot]' ? ids.map((id) => ({ dataset: { bot: id }, querySelector: () => tile(id) })) : []),
  });
  const next = (at, r = rail('b', 'a', 'b', 'c')) => { leaveTile(at); return backToTile(r)?.id ?? null; };
  assert.equal(next(tile('b')), 'b', 'the picked bot\'s');
  assert.equal(next(tile('c')), 'c', 'who walked on while it loaded is where they went');
  assert.equal(next(tile('main')), 'main');
  assert.equal(next(tile('h')), 'b', 'a hidden bot that was left has no tile: the open bot\'s');
  assert.equal(next(tile('b', { seen: false })), null, 'a mouse\'s press: as before');
  assert.equal(next(tile('me', { me: true })), null, 'the account');
  assert.equal(next(null), null);
  assert.equal(next({ closest: () => null }), null, 'the message box');
  leaveTile(tile('b'));
  assert.equal(backToTile(rail('b', 'a', 'b'))?.id, 'b');
  assert.equal(backToTile(rail('b', 'a', 'b')), null, 'once');
  // No list on the page that came (the bots could not be read): a page later on takes nothing.
  leaveTile(tile('b'));
  await null;
  assert.equal(backToTile(rail('b', 'a', 'b')), null, 'only the page drawn in the same go');
});

test('Shell wires the drawer: focus to the Tab stop on open, close on a focus that left, the pick handed to the next page', () => {
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  const opening = shell.slice(shell.indexOf('const [railOpen, setRailOpen]'), shell.indexOf('const closePanel'));
  assert.match(opening, /if \(!railOpen \|\| !matchMedia\(PHONE\)\.matches\) return\s+[\s\S]*drawerStart\(botsRef\.current\?\.closest\('\.app'\)\?\.querySelector\('aside\.rail'\)\)\?\.focus\(\)/);
  const pick = shell.slice(shell.indexOf('const pick = (id: string)'), shell.indexOf('const [renameAsk'));
  assert.match(pick, /notePick\(id, fromDrawer && id !== active\)/);
  assert.match(pick, /if \(fromDrawer\) botsRef\.current\?\.focus\(\)/);
  assert.match(pick, /useEffect\(\(\) => \{\s+if \(takePick\(active\) && matchMedia\(PHONE\)\.matches\) botsRef\.current\?\.focus\(\)\s+\}, \[\]\)/);
});
