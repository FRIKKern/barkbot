// Hide on the Suggested card shows on a touch screen, which has no pointer to rest over the window (details.css). Read
// from the stylesheet: every rule that shows or hides it, and the media it holds in. No browser. (A closed panel hides
// what is in it, whatever this says: its own visibility.) And the tip on the bot's picture there, a finger's press being all there is:
// the real tips.tsx with a stand-in React.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REACT } from './lib/conversation-hook.mjs';

const css = readFileSync(new URL('../app/src/styles/details.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [];
for (const m of css.matchAll(/@media ([^{]+)\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}|([^{}@]+)\{([^{}]*)\}/g)) {
  const inner = m[1] ? [...m[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((x) => [m[1].trim(), x[1].trim(), x[2]]) : [[null, m[3].trim(), m[4]]];
  for (const [media, selector, body] of inner) if (/\.section-hide$/.test(selector) && /opacity:/.test(body)) rules.push({ media, selector, shows: /opacity:\s*1\b/.test(body), takes: /pointer-events:\s*auto/.test(body) });
}

test('Hide is hidden at rest, comes with a pointer over the window or the keyboard in its card, and always shows where nothing can hover', () => {
  assert.deepEqual(rules, [
    { media: null, selector: '.section-hide', shows: false, takes: false },
    { media: null, selector: ':root:hover .section-hide, .section:has(:focus-visible) .section-hide', shows: true, takes: true },
    { media: '(hover: none)', selector: '.section-hide', shows: true, takes: true },
  ]);
});

async function mountedTips(t) {
  const app = new URL('../app/', import.meta.url), asData = (js) => 'data:text/javascript,' + encodeURIComponent(js), source = (name) => readFileSync(new URL(`src/components/${name}`, app), 'utf8');
  const { transformWithOxc } = await import(pathToFileURL(createRequire(new URL('package.json', app)).resolve('vite')).href);
  const { code } = await transformWithOxc(source('tips.tsx'), 'tips.tsx', { jsx: { runtime: 'automatic' } });
  // Each test gets fresh hook slots and installs the pointer listeners on its own document.
  const react = asData(`${REACT}\n// tips ${t.name}`), rest = asData('export const flushSync = (f) => f(), createPortal = (x) => x, FacePicture = () => null, agoWord = () => "", outOfPanel = () => false, jsx = (type, props) => ({type, props}), jsxs = jsx, Fragment = "fragment"');
  Object.assign(globalThis, { window: new EventTarget(), document: Object.assign(new EventTarget(), { hasFocus: () => true }), MutationObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: () => 1, cancelAnimationFrame() {} });
  const { useHover, focusQuietly } = await import(asData(code.replace(/^(import [^\n]* from )["']([^"']+)["']/gm, (_, what, from) => `${what}"${from === 'react' ? react : rest}"`))), { render, reset } = await import(react);
  t.after(() => { reset(); for (const k of ['window', 'document', 'MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame']) delete globalThis[k]; });
  return { useHover, focusQuietly, render, reset, source };
}

test("crossing a neighbouring tile keeps its preview off the open bot menu", async (t) => {
  const { useHover, render, reset } = await mountedTips(t);
  const tile = { matches: (q) => q === '.rail-tile', closest: () => null, getBoundingClientRect: () => ({ left: 17, top: 190, right: 71, bottom: 244, width: 54 }) };
  const hover = () => render(() => useHover({ focus: true, after: 0 }));
  const enter = (menu) => {
    reset();
    document.querySelector = (q) => q === '.tile-menu:not(.msg-menu)' ? menu : null;
    hover().on.onPointerEnter({ currentTarget: tile, pointerType: 'mouse', clientX: 44, clientY: 217 });
    return !!hover().box;
  };
  assert.equal(enter(null), true, 'Bea normally shows her preview');
  assert.equal(enter({}), false, "Bea's preview must not cover Ada's menu");
  assert.equal(enter(null), true, 'Bea shows her preview again after the menu closes');
});

test("a finger's press on the bot's picture, and what it opened closed again, leave no Edit avatar over the name; a mouse and a key bring it as before", async (t) => {
  const { useHover, focusQuietly, render, reset, source } = await mountedTips(t);
  const used = (what) => document.dispatchEvent(what === 'key' ? new Event('keydown') : Object.assign(new Event('pointerdown'), { pointerType: what, clientX: 1, clientY: 1 }));
  // The browser calls the focus visible, as it may for one that a script gives back.
  const control = { matches: (q) => q === ':focus-visible', closest: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, right: 9, bottom: 9, width: 9 }) };
  const shows = (given, ...did) => { reset(); const hover = () => render(() => useHover(given)); did.forEach(used); hover().on.onFocus({ currentTarget: control }); return !!hover().box; };
  const given = /const avatar = useHover\((\{[^)]*\})\)/.exec(source('Details.tsx'))[1], picture = Object.fromEntries([...given.matchAll(/(\w+): (true|false)/g)].map(([, k, v]) => [k, v === 'true']));
  assert.deepEqual([['touch'], ['key', 'touch'], ['mouse'], ['key'], ['touch', 'key'], ['touch', 'mouse']].map((did) => shows(picture, ...did)), [false, false, true, true, true, true]);
  assert.equal(shows({ focus: true }, 'touch'), true, 'every other tip is as it was');
  // The focus given back to a control whose page was made anew brings no box; the next one that comes does, also when that focus threw.
  const back = (throws) => {
    reset();
    const hover = () => render(() => useHover({ focus: true }));
    const given = hover().on;
    try { focusQuietly({ focus: () => { given.onFocus({ currentTarget: control }); if (throws) throw new Error('gone'); } }); } catch {}
    return !!hover().box;
  };
  assert.deepEqual([back(false), shows({ focus: true }, 'key'), back(true), shows({ focus: true }, 'key')], [false, true, false, true]);
  // The window left and come back to tells the same control of its focus again: still no box. Once the focus has been elsewhere, one comes.
  reset();
  const hover = () => render(() => useHover({ focus: true })), comes = () => { hover().on.onFocus({ currentTarget: control }); return !!hover().box; };
  const leaves = (to) => { document.activeElement = to; hover().on.onBlur({ currentTarget: control }); };
  focusQuietly({ focus: comes });
  leaves(control);
  const again = comes();
  leaves(null);
  assert.deepEqual([again, comes()], [false, true]);
});
