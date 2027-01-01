// What scrolls in Keyboard shortcuts and Get BarkBot for mobile is a Tab stop while there is something to scroll, and only then
// (app/src/components/overlays/scrolls.ts); and each Connect button in Connect apps says which app it is for. The real components with a
// stand-in React (lib/drawn-overlay.mjs): no browser. That Tab and End do it on the page: scripts/lib/overlay-hold.mjs.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { overlays } from './lib/drawn-overlay.mjs';

const REACT = 'data:text/javascript,' + encodeURIComponent(`
const now = globalThis.__scrolls;
export const useRef = () => ({current: now.el});
export const useState = (first) => [first, (to) => { now.said.push(to); }];
export const useLayoutEffect = (f) => { now.off = f(); };
`);

/** The hook on a box `room` high with `tall` in it, two parts, and what watches its size. */
async function hook(t, { tall, room, watches = true }) {
  const was = { ResizeObserver: globalThis.ResizeObserver, document: globalThis.document }, looks = { on: [], off: false };
  const dialog = { focus: () => { globalThis.document.activeElement = dialog; } };
  const el = { scrollHeight: tall, clientHeight: room, children: [{}, {}], closest: (q) => (q === '[role=dialog]' ? dialog : null) };
  const now = (globalThis.__scrolls = { el, said: [], off: undefined });
  globalThis.document = { activeElement: null };
  globalThis.ResizeObserver = watches ? class { constructor(f) { looks.f = f; } observe(x) { looks.on.push(x); } disconnect() { looks.off = true; } } : undefined;
  const hooks = registerHooks({ resolve: (from, context, next) => (from === 'react' ? next(`${REACT}//${Math.random()}`, context) : next(from, context)) });
  t.after(() => { hooks.deregister(); Object.assign(globalThis, was); delete globalThis.__scrolls; });
  const { useScrolls } = await import(`../app/src/components/overlays/scrolls.ts?${Math.random()}`);
  useScrolls();
  return { el, now, looks, dialog };
}

test('it scrolls when more is in it than its room, and is looked at again when its room or what is in it has another size', async (t) => {
  const { el, now, looks } = await hook(t, { tall: 403, room: 403 });
  assert.deepEqual(now.said, [false]);
  assert.deepEqual(looks.on, [el, ...el.children]);
  el.clientHeight = 300; looks.f(); assert.equal(now.said.at(-1), true, 'the window lower');
  el.clientHeight = 403; looks.f(); assert.equal(now.said.at(-1), false, 'and higher again');
  el.scrollHeight = 404; looks.f(); assert.equal(now.said.at(-1), false, 'one more is rounding');
  el.scrollHeight = 419; looks.f(); assert.equal(now.said.at(-1), true, 'a line more in it');
  now.off(); assert.equal(looks.off, true);
});
test('the stop goes while the focus is on it: the dialog has the focus, not the page; a focus elsewhere is left alone', async (t) => {
  const { el, looks, dialog } = await hook(t, { tall: 403, room: 300 });
  document.activeElement = el; looks.f(); assert.equal(document.activeElement, el, 'still something to scroll');
  el.clientHeight = 403; looks.f(); assert.equal(document.activeElement, dialog);
  const done = (document.activeElement = {}); looks.f(); assert.equal(document.activeElement, done);
});
test('a browser that cannot watch sizes still counts once', async (t) => {
  const { now } = await hook(t, { tall: 403, room: 300, watches: false });
  assert.deepEqual(now.said, [true]);
});

const SCROLLS = { 'scrolls.ts': (source) => source.replace('useState(false)', 'useState(true)') };
for (const [file, name, box, called] of [['Shortcuts.tsx', 'Shortcuts', 'shortcuts-body', 'List of shortcuts'], ['GetMobile.tsx', 'GetMobile', 'mobile-body', 'The code and how to use it']]) {
  test(`${name}: what scrolls is a named Tab stop, and none when there is nothing to scroll`, async (t) => {
    const drawn = async (edit) => (await (await overlays(t, edit)).mount(file, name)).all().find((n) => n.props.className === box);
    const still = await drawn(), scrolls = await drawn(SCROLLS);
    assert.ok(still && scrolls, 'it is there');
    assert.equal(still.props.tabIndex, undefined, 'no empty stop');
    assert.deepEqual([scrolls.props.tabIndex, scrolls.props.role, scrolls.props['aria-label']], [0, 'region', called]);
    assert.ok(still.props.ref, 'its size is read');
  });
}

test('Get mobile shows the copy result on the button when the status can scroll out of sight', async (t) => {
  for (const result of ['Could not copy', 'Copied']) {
    const view = await overlays(t, {
      ...SCROLLS,
      'copied.ts': (source) => source.replace('useState<Said>(null)', `useState<Said>('${result}')`),
    });
    const page = await view.mount('GetMobile.tsx', 'GetMobile', { address: 'https://example.org' });
    assert.ok(page.find('The code and how to use it', 'region'));
    assert.ok(page.find(result, 'status'));
    const button = page.find('Copy link', 'button');
    assert.ok(button);
    assert.equal(page.words(button), result);
  }
});

test('Connect apps: each Connect says which app it is for, by its label or beside it, and what is seen and the captured labels are as before', async (t) => {
  const page = await (await overlays(t)).mount('ConnectApps.tsx', 'ConnectApps'), rows = page.all().filter((n) => n.props.className === 'ca-app');
  assert.ok(rows.length >= 8, `${rows.length} apps`);
  for (const row of rows) {
    const inIt = page.all().filter((n) => { for (let up = n.parent; up; up = up.parent) if (up === row) return true; return false; });
    const app = inIt.find((n) => n.props.className?.startsWith('ca-open')).props['aria-label'].replace(/^Open /, ''), connect = inIt.find((n) => n.props.className === 'ca-connect');
    const label = connect.props['aria-label'], beside = connect.props['aria-description'];
    if (app === '1Password') assert.deepEqual([label, beside], ['Connect 1Password', undefined], 'said once');
    else assert.deepEqual([label, beside], [undefined, app]);
    assert.equal(page.words(connect), app === 'Location' ? 'Open settings' : 'Connect');
  }
});
