// Library's search under a filter (app/src/components/Details.tsx): what it says when nothing of the chosen kind fits. Something
// of another kind that does is offered, as Connect apps offers its own: "No pictures match “readme”" and "Show 1 in All".
// The panel itself is drawn, with a stand-in React and stand-in elements that know their class, role and focus. What stands far
// from the Library is stood in for; its search, links and file names are the app's own. Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const app = new URL('../app/', import.meta.url), PANEL = new URL('src/components/Details.tsx', app).href;
const asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const react = asData(`${REACT}\nexport const useId = () => 'panel'`);
const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
const { code } = await transformWithOxc(readFileSync(new URL(PANEL), 'utf8'), 'Details.tsx', { jsx: { runtime: 'automatic', development: false } });

const OWN = ['./overlays/data', './fileNumbers', '../chat/links'];
const none = () => {}, quiet = () => none;
const GIVEN = {
  useHover: () => ({ box: null, on: {} }), useMuteNotes: () => [], hearDownloads: quiet, onReveal: quiet, lastTold: () => ({ event: 0, bot: '', text: '' }),
  libraryCount: (all) => all.length, librarySeen: () => 0, OpenViewer: { value: null }, opened: () => null, dayWord: () => 'Today', clockOf: () => '9:05 AM',
};
globalThis.__library = (name) => GIVEN[name] ?? (() => undefined);
const asked = new Map([...code.matchAll(/^import \{([^}]*)\} from ["']([^"']+)["']/gm)].map(([, list, from]) => [from, list.split(',').map((x) => x.trim().split(' as ')[0]).filter(Boolean)]));
registerHooks({
  resolve(name, context, next) {
    if (name === 'react') return next(react, context);
    if (name === 'react/jsx-runtime') return next(asData('export const jsx = (type, props, key) => ({ type, props, key }), jsxs = jsx, Fragment = "fragment"'), context);
    if (context.parentURL === PANEL && !OWN.includes(name)) return next(asData(asked.get(name).map((n) => `export const ${n} = globalThis.__library('${n}')`).join('\n')), context);
    return next(context.parentURL?.includes('/app/src/') && name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts` : name, context);
  },
  load: (url, context, next) => (url === PANEL ? { format: 'module', shortCircuit: true, source: code } : next(url, context)),
});
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
const { render, reset } = await import(react);
const { Details } = await import(PANEL);

const kids = (el) => [el?.props?.children].flat(Infinity).filter((x) => x !== null && x !== undefined && typeof x !== 'boolean');
const words = (el) => (typeof el === 'object' ? kids(el).map(words).join('') : String(el));
const under = (el) => kids(el).filter((x) => typeof x === 'object').flatMap((x) => [x, ...under(x)]);
/** A selector of a tag, a class and [name=value]s, one after the other; any other stops the test. */
const fits = (selector) => {
  const [, tag, cls, rest] = /^([a-z]*)((?:\.[\w-]+)?)((?:\[[\w-]+="?[^\]"]*"?\])*)$/.exec(selector) ?? assert.fail(`a selector this page does not know: ${selector}`);
  const has = [...rest.matchAll(/\[([\w-]+)="?([^\]"]*)"?\]/g)];
  return (el) => (!tag || el.type === tag) && (!cls || (el.props.className ?? '').split(' ').includes(cls.slice(1))) && has.every(([, k, v]) => String(el.props[k]) === v);
};
const node = (el) => ({
  offsetHeight: fits('.who')(el) ? 129 : 0,
  scrollTop: 0, focus: () => { document.activeElement = { el, name: el.props['aria-label'] ?? words(el) }; },
  querySelector: (s) => under(el).filter(fits(s)).map(node)[0] ?? null, querySelectorAll: (s) => under(el).filter(fits(s)).map(node), closest: () => null,
});

const TALK = [
  { key: 'a', role: 'user', text: 'two pictures', images: ['p1', 'p2'], imageNames: ['beach.png', 'sunset.png'] },
  { key: 'b', role: 'user', text: 'two files', files: [{ id: 'f1', name: 'final README.md', size: 14 }, { id: 'f2', name: 'Café notes.txt', size: 14 }] },
  { key: 'c', role: 'assistant', text: 'See the [Guide](https://example.com/guide) and https://example.org/b.' },
];
/** The panel with its Library open. `look`: what stands there now; a control is null where there is none. */
function panel(t, given = {}) {
  const body = {};
  globalThis.document = { body, activeElement: body, querySelector: () => null };
  t.after(() => { reset(); delete globalThis.document; });
  let props = { scene: { active: 'ada', bots: [{ id: 'ada', name: 'Ada' }], panelOpen: true, tab: 'library' }, name: 'Ada', bubbles: TALK, stored: 'known', ...given };
  let all = [], held = [], list, pane;
  const once = () => render(() => {
    const top = Details(props);
    for (const el of under(top)) if (el.type?.name === 'KindFilter') el.props = { ...el.props, children: el.type(el.props) };
    all = under(top);
    for (const ref of held) ref.current = null;
    held = all.filter((el) => el.props.ref && typeof el.props.ref === 'object').map((el) => (el.props.ref.current = node(el), el.props.ref));
    // A new set of rows keeps both scroll positions while the panel and list stay mounted.
    const next = all.find(fits('.details-body')).props.ref.current;
    next.scrollTop = pane?.scrollTop ?? 0;
    pane = next;
    const ul = all.find(fits('.library-items'));
    if (ul && !list) {
      list = node(ul);
      list.detach = () => ul.props.ref(null);
      ul.props.ref(list);
    } else if (!ul && list) {
      list.detach();
      list = null;
    }
    // A control that is drawn no more takes the focus with it, as in a browser.
    const on = document.activeElement;
    if (on !== body && !all.some((el) => el.type === on.el.type && (el.props['aria-label'] ?? words(el)) === on.name)) document.activeElement = body;
  });
  const find = (selector) => all.filter(fits(selector));
  const look = () => {
    once(); once();
    const empty = find('.library-empty')[0], button = empty && under(empty).find((el) => el.type === 'button');
    return {
      says: empty ? kids(under(empty).find((el) => el.type === 'p')).filter((x) => typeof x !== 'object').join('') || null : null, button: button ? words(button) : null,
      rows: find('.library-name').map(words), kind: words(find('[role=radio]').find((r) => r.props['aria-checked'])), field: find('.lib-search-field')[0]?.props.value ?? null,
      focus: document.activeElement === body ? null : document.activeElement.name,
    };
  };
  const press = (el) => { assert.ok(el, 'the control is there'); node(el).focus(); el.props.onClick({ currentTarget: el }); return look(); };
  look();
  return {
    look, given: (more) => { props = { ...props, ...more }; return look(); },
    scroll: (y, short) => { (short ? pane : list).scrollTop = y; },
    offset: (short) => (short ? pane : list).scrollTop,
    choose: (label) => press(find('[role=radio]').find((r) => words(r) === label)),
    type(text) { if (!find('.lib-search-field').length) press(find('.lib-search-hit')[0]); const field = find('.lib-search-field')[0]; node(field).focus(); field.props.onChange({ target: { value: text } }); return look(); },
    show: () => press(find('.ca-elsewhere')[0]),
  };
}

const many = Array.from({ length: 40 }, (_, i) => ({
  key: String(i), role: 'user', text: '', files: ['plan', 'notes'].map((word) => ({ id: word + i, name: `${word}-${i}.txt`, size: 14 })),
  images: ['p' + i], imageNames: [`plan-${i}.png`],
}));

for (const short of [false, true]) {
  test(`a new Library search starts at its first match when the ${short ? 'panel' : 'list'} scrolls`, (t) => {
    const p = panel(t, { bubbles: many });
    p.choose('Files');
    assert.equal(p.type('notes').rows.length, 40);
    p.scroll(720, short);
    const result = p.type('plan');
    assert.deepEqual([result.rows.length, result.rows[0], result.focus], [40, 'plan-39.txt', 'Search']);
    assert.equal(p.offset(short), short ? 129 : 0, 'the newest match is above the old scroll position');
  });
}

test('a different kind starts at the first match, while a redraw or the same kind keeps the place', (t) => {
  const p = panel(t, { bubbles: many });
  p.type('plan');
  p.choose('Pictures');
  p.scroll(720);
  p.given({ bubbles: [...many] });
  p.choose('Pictures');
  assert.equal(p.offset(), 720);
  const files = p.choose('Files');
  assert.deepEqual([files.rows.length, files.rows[0], files.field, files.focus], [40, 'plan-39.txt', 'plan', 'Files']);
  assert.equal(p.offset(), 0, 'Files inherited the scroll position of Pictures');
});

test('Pictures chosen, a search only a file fits: it says so of the pictures, and offers the one in All', (t) => {
  const p = panel(t);
  assert.deepEqual(p.choose('Pictures').rows, ['sunset.png', 'beach.png']);
  const { says, button, rows } = p.type('readme');
  assert.deepEqual({ says, button, rows }, { says: 'No pictures match “readme”', button: 'Show 1 in All', rows: [] });
});

test('the press changes the filter alone: All is chosen and has the focus, and the words in the field stay as they were typed', (t) => {
  for (const typed of ['readme', '  ReadMe ']) {
    const p = panel(t);
    p.choose('Pictures');
    const before = p.type(typed);
    assert.deepEqual([before.says, before.field, before.focus], ['No pictures match “' + typed.trim() + '”', typed, 'Search']);
    assert.deepEqual(p.show(), { says: null, button: null, rows: ['final README.md'], kind: 'All', field: typed, focus: 'All' });
    reset();
  }
});

test('each kind has its own word, and the number is that of the whole Library', (t) => {
  const p = panel(t);
  p.choose('Files');
  const files = p.type('example');
  assert.deepEqual([files.says, files.button], ['No files match “example”', 'Show 2 in All']);
  p.choose('Links');
  const links = p.type('beach');
  assert.deepEqual([links.says, links.button], ['No links match “beach”', 'Show 1 in All']);
});

test('while the Library is not wholly loaded nothing is said or offered; once it is known, it is', (t) => {
  const p = panel(t, { stored: 'waiting' });
  p.choose('Pictures');
  const quietly = ({ says, button, rows }) => assert.deepEqual({ says, button, rows }, { says: null, button: null, rows: [] });
  quietly(p.type('readme'));
  quietly(p.given({ stored: 'failed' }));
  quietly(p.given({ stored: 'known', between: true }));
  assert.equal(p.given({ between: false }).button, 'Show 1 in All');
});

test('control: a search nothing in the Library fits says what it said, under a filter and in All, and offers nothing', (t) => {
  const p = panel(t);
  for (const kind of ['Pictures', 'All']) {
    p.choose(kind);
    const { says, button, rows } = p.type('zzz');
    assert.deepEqual({ says, button, rows }, { says: 'No matches for “zzz”', button: null, rows: [] }, kind);
  }
});

test('control: a search that a picture fits lists it under Pictures, with no line and no button', (t) => {
  const p = panel(t);
  p.choose('Pictures');
  const { says, button, rows } = p.type('beach');
  assert.deepEqual({ says, button, rows }, { says: null, button: null, rows: ['beach.png'] });
});

test('control: with no words to search for, a kind with nothing in it says what it said, and offers nothing', (t) => {
  const p = panel(t, { bubbles: TALK.slice(1) });
  const plain = p.choose('Pictures');
  assert.deepEqual([plain.says, plain.button], ['No pictures yet', null]);
  const spaces = p.type('  ');
  assert.deepEqual([spaces.says, spaces.button], ['No matches for “  ”', null]);
});
