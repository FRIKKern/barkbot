// The details panel's line More: the panel itself (Details.tsx, with its cards, chat/mute.ts and chat/notify.ts) drawn by
// React in Node, its line pressed, and the page loaded again over the same storage. What stands far from it is stood in for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';

const app = new URL('../app/', import.meta.url), src = new URL('src/', app).href;
const req = createRequire(new URL('package.json', app));
const at = (name) => pathToFileURL(req.resolve(name)).href, asData = (js) => 'data:text/javascript,' + encodeURIComponent(js);
const { transformWithOxc } = await import(at('vite'));
const code = new Map();
for (const dir of ['components', 'components/overlays', 'chat']) for (const f of readdirSync(new URL(dir, src))) {
  if (!/\.tsx?$/.test(f)) continue;
  const url = new URL(`${dir}/${f}`, src);
  code.set(url.href, () => transformWithOxc(readFileSync(url, 'utf8'), f, { jsx: { runtime: 'automatic', development: false } }).then((r) => r.code));
}
// Only what the panel reaches is made ready: the rest is stood in for below.
const NEED = ['Details', 'parts', 'blankName', 'eyes', 'mark', 'BotAlerts', 'Turns', 'libraryCount', 'toFind', 'fileNumbers', 'savePicture', 'useLocalDay', 'ownParts', 'overlays/data'].map((f) => `components/${f}`)
  .concat(['openWork', 'zip', 'library-download', 'links', 'link-address', 'inline-spans', 'when', 'turns', 'cut', 'mute', 'notify', 'kept-list'].map((f) => `chat/${f}`));
const ready = new Map();
for (const f of NEED) for (const end of ['.ts', '.tsx']) if (code.has(`${src}${f}${end}`)) ready.set(`${src}${f}${end}`, await code.get(`${src}${f}${end}`)());

// React as it is, but the browser's store is read (not the server's), effects wait for `settle`, and the line's props are kept.
const REACT = asData(`import R from '${at('react')}'; export const { createContext, useCallback, useContext, useId, useMemo, useRef, useState } = R;
export const useSyncExternalStore = (_, read) => read(), useLayoutEffect = () => {}, useEffect = (f) => { globalThis.panelTest.effects.push(f); };`);
const JSX = asData(`import J from '${at('react/jsx-runtime')}'; export const Fragment = J.Fragment;
const seen = (make) => (type, props, key) => { if (type === 'button' && /\\bmore-row\\b/.test(props.className)) globalThis.panelTest.line = props; return make(type, props, key); };
export const jsx = seen(J.jsx), jsxs = seen(J.jsxs);`);
const FAR = asData(`import { createContext } from "${REACT}"; export const Icon = () => null, Tooltip = Icon, OpenViewer = createContext(null), useHover = () => ({ box: null, on: {} });
export const opened = () => null, isPdf = () => false, TextFile = Icon, onReveal = () => () => {}, reveal = () => {}, appOf = (n) => n, oneLine = (x) => x, plainLine = oneLine, plainText = oneLine;`);
registerHooks({
  resolve(from, context, next) {
    const [parent, load] = (context.parentURL ?? '').split('?');
    if (!ready.has(parent)) return next(from, context);
    if (from === 'react') return { url: REACT, shortCircuit: true };
    if (from === 'react/jsx-runtime') return { url: JSX, shortCircuit: true };
    if (!from.startsWith('.')) return next(at(from), context);
    const url = ['', '.ts', '.tsx'].map((end) => new URL(from + end, parent).href).find((u) => ready.has(u));
    return url ? { url: `${url}?${load}`, shortCircuit: true } : { url: FAR, shortCircuit: true };
  },
  load: (url, context, next) => (ready.has(url.split('?')[0]) ? { format: 'module', shortCircuit: true, source: ready.get(url.split('?')[0]) } : next(url, context)),
});
const { createElement } = (await import(at('react'))).default, { renderToStaticMarkup } = (await import(at('react-dom/server'))).default;

const KEY = 'barkbot.panelMore', MUTED = 'barkbot.mutedBots';
const storage = (start = {}) => {
  const map = new Map(Object.entries(start));
  return { map, full: false, shut: false, refuses: null,
    getItem(k) { if (this.shut) throw new DOMException('shut', 'SecurityError'); return map.get(k) ?? null; },
    setItem(k, v) { if (this.shut || this.full || k === this.refuses) throw new DOMException('no', this.shut ? 'SecurityError' : 'QuotaExceededError'); map.set(k, String(v)); } };
};
const TALK = [
  { key: 'q', role: 'user', text: 'what changed?', at: '2026-11-15T09:00:00Z' },
  { key: 'a', role: 'assistant', text: 'Opened https://github.com/acme/app/pull/1 with the fix.', at: '2026-11-15T09:01:12Z' },
];
let loads = 0;
/** The page, loaded over `store`. `live`: its scene saves prefs, as only the live page's does. */
async function page(store, { live = true, notify = true, bubbles = TALK, permission, between = false } = {}) {
  const none = () => {};
  globalThis.window = { localStorage: store, addEventListener: none, removeEventListener: none, matchMedia: () => ({ matches: false, addEventListener: none, removeEventListener: none }) };
  globalThis.document = { addEventListener: none, removeEventListener: none, visibilityState: 'visible' };
  if (permission) globalThis.Notification = { permission }; else delete globalThis.Notification;
  const n = ++loads, { Details } = await import(`${src}components/Details.tsx?${n}`), mute = await import(`${src}chat/mute.ts?${n}`);
  let active = 'ada';
  const draw = () => {
    globalThis.panelTest = { effects: [], line: null };
    const scene = { active, bots: [{ id: 'ada', name: 'Ada' }, { id: 'bea', name: 'Bea' }], panelOpen: true, computer: 'Asleep', voice: { voice: 'Ara' }, prefs: { notify }, ...(live && { onPref: none }) };
    const html = renderToStaticMarkup(createElement(Details, { scene, name: 'Ada', bubbles, between }));
    const { line, effects } = globalThis.panelTest;
    return { html, line, effects, open: line?.['aria-expanded'], titles: [...html.matchAll(/<div class="section-title"><span>([^<]+)/g)].map((m) => m[1]),
      words: line && [...(/<button class="row more-row".*?<\/button>/.exec(html)[0]).matchAll(/>([^<]+)</g)].map((m) => m[1]) };
  };
  return { draw, mute, on: (id) => { active = id; }, press: () => { draw().line.onClick(); return draw(); },
    // What React does after it has drawn: the effects once, and what they leave behind taken away.
    settle: () => { for (const undo of draw().effects.map((f) => f())) undo?.(); return draw(); } };
}
const REAL = ['Suggested', 'Computer', 'Voice chat'], OWN = ['Notifications', 'Open work', 'Turns'];

test('the first time only the real app\'s three cards stand there, and under them the line More, closed, saying nothing else', async () => {
  const seen = (await page(storage())).draw();
  assert.deepEqual(seen.titles, REAL);
  assert.equal(seen.open, false);
  assert.deepEqual(seen.words, ['More']);
  assert.ok(seen.html.indexOf('more-row') > seen.html.indexOf('Voice chat'));
});

test('while a pick loads the Voice row keeps its place without offering the previous bot’s voice', async () => {
  const row = async (between) => {
    const { html, titles } = (await page(storage(), { between })).draw();
    assert.deepEqual(titles, REAL);
    const button = html.match(/<button[^>]*class="pick-value"[^>]*>.*?<\/button>/)?.[0];
    assert.ok(button);
    assert.match(button, /aria-haspopup="dialog"/);
    return button;
  };
  const waiting = await row(true);
  assert.doesNotMatch(waiting, /data-picker|Ara/);
  assert.match(waiting, /aria-disabled="true"/);
  assert.match(waiting, /<span class="pick-line"[^>]*><\/span>/);
  const ready = await row(false);
  assert.match(ready, /data-picker="voice-picker"/);
  assert.match(ready, />Ara</);
  assert.doesNotMatch(ready, /aria-disabled/);
});

test('a press opens the three cards under the line, and one more folds them', async () => {
  const p = await page(storage()), seen = p.press();
  assert.equal(seen.open, true);
  assert.deepEqual(seen.titles, [...REAL, ...OWN]);
  assert.ok(seen.html.indexOf('more-row') < seen.html.indexOf('>Notifications<'));
  const folded = p.press();
  assert.equal(folded.open, false);
  assert.deepEqual(folded.titles, REAL);
});

test('a reload keeps it open when it was left open, and closed when it was left closed', async () => {
  const store = storage();
  (await page(store)).press();
  const again = await page(store);
  assert.equal(again.draw().open, true);
  again.press();
  assert.equal((await page(store)).draw().open, false);
});

test('closed it says Notifications off for a bot whose alerts are off, and not for another; open it says nothing', async () => {
  const p = await page(storage({ [MUTED]: '["ada"]' }));
  assert.deepEqual(p.draw().words, ['More', 'Notifications off']);
  p.on('bea');
  assert.deepEqual(p.draw().words, ['More']);
  p.on('ada');
  assert.deepEqual(p.press().words, ['More']);
});

test('closed it says so too when Settings has turned them off for every bot, and Notifications blocked when the browser blocks them', async () => {
  assert.deepEqual((await page(storage(), { notify: false })).draw().words, ['More', 'Notifications off']);
  assert.deepEqual((await page(storage(), { permission: 'denied' })).draw().words, ['More', 'Notifications blocked']);
  assert.deepEqual((await page(storage(), { permission: 'granted' })).draw().words, ['More']);
});

test('open, a bot\'s alerts that are on say when the browser has not allowed any yet, in the words Settings has; allowed, off for the bot, or off in Settings, they do not', async () => {
  const NOT_YET = 'Not allowed by the browser yet', settings = readFileSync(new URL('components/overlays/Settings.tsx', src), 'utf8');
  assert.ok(settings.includes(`'${NOT_YET}'`), 'the words are Settings\' own');
  const seen = async (more, muted = '[]') => {
    const { html } = (await page(storage({ [KEY]: 'open', [MUTED]: muted }), more)).draw();
    return [/role="switch" aria-checked="(true|false)"/.exec(html)?.[1], html.includes(NOT_YET), html.includes('Off for every bot in Settings')];
  };
  assert.deepEqual(await seen({ permission: 'default' }), ['true', true, false]);
  assert.deepEqual(await seen({ permission: 'granted' }), ['true', false, false]);
  assert.deepEqual(await seen({ permission: 'default' }, '["ada"]'), ['false', false, false]);
  assert.deepEqual(await seen({ permission: 'default', notify: false }), ['false', false, true]);
});

test('open, a bot\'s alerts in a browser with no notifications read off, cannot be pressed and say why, in the words Settings has; its own choice is not changed', async () => {
  const NONE = 'This browser cannot show notifications from BarkBot', BLOCKED = 'Blocked for BarkBot in this browser&#x27;s site settings', OFF = 'Off for every bot in Settings';
  const seen = async (more, muted) => {
    const store = storage({ [KEY]: 'open', ...(muted && { [MUTED]: muted }) }), { html } = (await page(store, more)).draw();
    const button = /<button role="switch"[^>]*>/.exec(html)?.[0] ?? '';
    return [/aria-checked="(true|false)"/.exec(button)?.[1], / disabled=""/.test(button), [NONE, BLOCKED, OFF].filter((w) => html.includes(w)), store.map.get(MUTED)];
  };
  // Controls: with the API there, each answer reads as it did.
  assert.deepEqual(await seen({ permission: 'granted' }), ['true', false, [], undefined]);
  assert.deepEqual(await seen({ permission: 'default' }), ['true', false, [], undefined]);
  assert.deepEqual(await seen({ permission: 'denied' }), ['true', false, [BLOCKED], undefined]);
  assert.deepEqual(await seen({ permission: 'granted', notify: false }), ['false', true, [OFF], undefined]);
  // No Notification at all.
  assert.deepEqual(await seen({}), ['false', true, [NONE], undefined]);
  assert.deepEqual(await seen({}, '["ada"]'), ['false', true, [NONE], '["ada"]']);
  assert.deepEqual(await seen({ notify: false }), ['false', true, [NONE], undefined], 'Settings has no switch there to turn on, so the line does not send you to it');
  assert.ok(readFileSync(new URL('components/overlays/Settings.tsx', src), 'utf8').includes(`'${NONE}'`), 'the words are Settings\' own');
});

test('a gate scene has no line, and no line stands over nothing; one card of ours is enough for it', async () => {
  const gate = (await page(storage({ [KEY]: 'open' }), { live: false, bubbles: [] })).draw();
  assert.equal(gate.line, null);
  assert.deepEqual(gate.titles, REAL);
  const turn = (await page(storage({ [KEY]: 'open' }), { live: false, bubbles: [TALK[0]] })).draw();
  assert.deepEqual([turn.open, turn.titles], [true, [...REAL, 'Turns']]);
  const work = (await page(storage({ [KEY]: 'open' }), { live: false, bubbles: [TALK[1]] })).draw();
  assert.deepEqual([work.open, work.titles], [true, [...REAL, 'Open work']]);
});

test('with the storage full or shut it opens and folds all the same, and is only not remembered', async () => {
  for (const how of ['full', 'shut']) {
    const store = storage();
    store[how] = true;
    const p = await page(store);
    assert.equal(p.draw().open, false, how);
    assert.equal(p.press().open, true, how);
    assert.equal(p.press().open, false, how);
    p.press();
    assert.equal((await page(store)).draw().open, false, how);
  }
});

test('alerts turned off in the rail that were not saved open the line, where the reason and Try again are, for this page only', async () => {
  const store = storage({ [KEY]: 'closed' });
  store.refuses = MUTED; // no room for that list, but for the line's own word
  const p = await page(store);
  assert.equal(p.settle().open, false); // control: nothing is unsaved
  assert.equal(await p.mute.setMuted('bea', true), 'refused');
  assert.equal(p.settle().open, false); // another bot's
  p.on('bea');
  const seen = p.settle();
  assert.equal(seen.open, true);
  assert.match(seen.html, /role="alert"[^>]*>Desktop alerts off for this bot was not saved/);
  assert.equal(store.map.get(KEY), 'closed');
  assert.equal((await page(store)).draw().open, false);
  assert.equal(p.press().open, false); // and it can be folded
});

test('the quiet words go under More where there is no room beside it, and are not cut', () => {
  const css = readFileSync(new URL('src/styles/details.css', app), 'utf8');
  assert.match(css, /\.more-row \{[^}]*height: auto;[^}]*min-height: 36px/);
  assert.match(css, /\.more-row > \.row-label \{[^}]*flex-wrap: wrap/);
});
