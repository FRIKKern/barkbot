// The interaction map: every control a person meets, in every state, from real pointer and key events, beside what
// is recorded of the oracle where anything is. It measures and judges; it fails on nothing (the rule that holds a
// match is lib/interactions.mjs, npm run behaviour).
//
//   npm run interactions                       writes parity/interactions.json and pictures to .cache/interactions
//   npm run interactions -- --pictures <dir>   the pictures there instead (never in git)
//   npm run interactions -- --only composer    one or more scenes (or panel, greys, pictures-1.11.1), comma separated; its JSON goes beside the pictures
//   npm run interactions -- --scales 1,2       pictures at 1x too (the measuring pass is the last one; twice the time)
//   npm run interactions -- --only pictures-1.11.1 --scales 1   only the pictures named as those of the real app 1.11.1
//   --minutes <n>  stop after n minutes (12 by default): what is not measured by then is a failure, not a gap
//
// For each control: rest; hover (mouseMoved, then settled); press (mousePressed held, then moved off and released,
// so nothing is activated); keyboard focus (real Tab, or Down in a menu, where Tab is held). Each with the paint
// that changed, the frames of the change in ms from the event as the page saw it, and the cursor. For what opens:
// when it shows and goes, its motion, and where focus is on open, after Escape and after an outside click.
// Verdicts: same, differs, or "not recorded" (nothing of the oracle's to compare with). Never "same" for the last.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { path, readJSON, readState } from './lib/data.mjs';
import { controls } from './lib/controls.mjs';
import { collect } from './oracle/collect.mjs';
import { connect } from './oracle/cdp.mjs';
import { gateArgs } from './lib/gate-args.mjs';
import { CHROME, chromeReady, startChrome, stopChrome } from './lib/chrome-launch.mjs';
import { named } from './lib/spawn-named.mjs';
import { assertBrowserAllowed } from './lib/no-browser.mjs';
import { PINNED_VERSION } from './lib/pinned-version.mjs';
import { gateVoicesScript } from './lib/gate-voices.mjs';
import { recorded, holds, drive, liveMessages, transitionsOf, paint, near, ringOf, drawnRing, SCENE } from './lib/interactions.mjs';
import { decode } from './lib/pixels.mjs';
import { TRACE as PANEL } from './lib/panel-curve.mjs';

const { opt } = gateArgs(process.argv.slice(2), { name: 'node scripts/interactions.mjs', values: ['only', 'pictures', 'scales'], numbers: ['minutes'] });
assertBrowserAllowed();
const ONLY = opt('only')?.split(',') ?? null;
const PICS = resolve(opt('pictures') ?? path('.cache', 'interactions'));
const SCALES = (opt('scales') ?? '2').split(',').map(Number);
const W = 1040, H = 760;
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const until = async (fn, ms, what) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return; } catch {} await wait(100); } throw new Error(`timed out waiting for ${what}`); };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// ---- in the page ----------------------------------------------------------------------------------------------
function install() {
  const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'box-shadow', 'opacity', 'transform', 'filter', 'text-decoration-line', 'outline-style', 'outline-width', 'outline-color', 'visibility'];
  const CONTROL = 'button, a[href], input, textarea, select, [role=textbox], [role=button], [role=tab], [role=menuitem], [role=option], [role=combobox], [role=slider], [role=switch], [role=checkbox], [role=radio], [role=separator][tabindex], .bubble';
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width >= 2 && r.height >= 2 && e.checkVisibility({ visibilityProperty: true }); };
  const paintOf = (cs) => Object.fromEntries(PROPS.map((k) => [k, cs.getPropertyValue(k)]));
  // What a control shows: itself, its two pseudo-elements and the parts in it (drawn art and the sleeping
  // computer's endless motion left out).
  const parts = (el) => [el, ...[...el.querySelectorAll('*')].filter((x) => !x.closest('.sleeper') && !(x.ownerSVGElement)).slice(0, 14)];
  const look = (el) => {
    const out = {};
    parts(el).forEach((x, i) => { const n = i ? `${x.tagName.toLowerCase()}#${i}` : 'self'; out[n] = paintOf(getComputedStyle(x)); });
    for (const p of ['::before', '::after']) { const cs = getComputedStyle(el, p); if (cs.content !== 'none' && cs.content !== 'normal') out[p] = paintOf(cs); }
    return out;
  };
  const diff = (a, b) => { const out = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) for (const k of PROPS) { const x = a[n]?.[k], y = b[n]?.[k]; if (x !== y && !(k.startsWith('outline-') && a[n]?.['outline-style'] === 'none' && b[n]?.['outline-style'] === 'none')) out[`${n} ${k}`] = [x ?? null, y ?? null]; } return out; };
  const box = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10); };
  const nameOf = (e) => {
    if (e.matches('.bubble')) return e.dataset.role === 'user' ? 'own bubble' : 'bot bubble';
    const label = e.getAttribute('aria-label')?.replace(/^Message .*/, 'Prompt') || (e.getAttribute('aria-labelledby') || '').split(' ').map((i) => document.getElementById(i)?.textContent.trim()).filter(Boolean)[0];
    return (label || e.textContent.trim().replace(/\s+/g, ' ') || e.title || e.getAttribute('placeholder') || e.tagName.toLowerCase()).slice(0, 60);
  };
  const area = (e) => (e.closest('.overlay') ? 'layer' : e.closest('.viewer, [data-viewer]') ? 'viewer' : e.closest('.rail') ? 'rail' : e.closest('aside.details') ? 'panel' : e.closest('.convo-head') ? 'topbar' : e.closest('.composer') ? 'composer' : 'transcript');
  const ia = {
    els: [], tips: [], frames: [], t0: null,
    find() {
      ia.els = [...document.querySelectorAll(CONTROL)].filter((e) => {
        if (!shown(e) || e.closest('[inert]')) return false;
        const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        return x > 0 && y > 0 && x < innerWidth && y < innerHeight;
      });
      return ia.els.map((e, i) => { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { i, area: area(e), name: nameOf(e), tag: e.tagName.toLowerCase(), role: e.getAttribute('role'), type: e.getAttribute('type'), group: `${area(e)} ${e.tagName} ${e.getAttribute('role') ?? ''} ${e.className?.baseVal ?? e.className}`, box: box(e), disabled: e.matches(':disabled, [aria-disabled=true]'), picked: e.matches('[aria-selected=true], [aria-checked=true], [aria-pressed=true], [aria-current=page]'), covered: !e.matches('.msg-action') && !(hit && (e.contains(hit) || hit.contains(e))), title: e.title || null, tabIndex: e.tabIndex, draggable: !!e.closest('[draggable=true]') }; });
    },
    look: (i) => look(ia.els[i]),
    rest(i) { const e = ia.els[i]; ia.was = look(e); return { cursor: getComputedStyle(e).cursor, box: box(e), live: e.isConnected }; },
    now(i) { const e = ia.els[i]; return { changes: diff(ia.was, look(e)), cursor: getComputedStyle(e).cursor, focusVisible: e.matches(':focus-visible'), focused: document.activeElement === e, box: box(e), page: ia.page(), ring: ia.ring(e) }; },
    ring: (e) => window.__ringOf(e),
    // Arm: the next `type` event on control i starts the clock; every frame after it whose look moved is kept.
    arm(i, type) {
      const e = ia.els[i];
      ia.frames = []; ia.t0 = null; ia.tips = [];
      const go = (ev) => {
        if (ia.t0 !== null || !(e.contains(ev.target) || ev.target.contains?.(e))) return;
        ia.t0 = performance.now();
        document.removeEventListener(type, go, true);
        let last = JSON.stringify(ia.was);
        const step = () => {
          const t = performance.now() - ia.t0, v = look(e), s = JSON.stringify(v);
          if (s !== last) { ia.frames.push([Math.round(t), diff(ia.was, v)]); last = s; }
          if (t < 420) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };
      document.addEventListener(type, go, true);
    },
    leave() { ia.left = null; const f = () => { ia.left ??= performance.now(); }; document.addEventListener('mouseout', f, { capture: true, once: true }); },
    tip() { const e = document.querySelector('.tip[role=tooltip], [role=tooltip], .preview'); return e ? { words: e.matches('.preview') ? 'chat preview' : e.innerText.replace(/\s+/g, ' ').trim(), box: box(e) } : null; },
    // An empty place in the same layer to rest the pointer on: no control, no message, not the scrim.
    neutral(layer) {
      const root = layer ? (document.querySelector('.overlay [role=dialog], .overlay [role=menu], .overlay [role=listbox]') ?? document.querySelector('[role=dialog]')) : document.querySelector('.app');
      const r = root.getBoundingClientRect();
      const free = (x, y) => { const h = document.elementFromPoint(x, y); return h && root.contains(h) && !h.closest(CONTROL) && !h.closest('.turn, .scrim, [role=separator], [tabindex="0"]:not([role=dialog]):not([role=menu]):not([role=listbox]):not([role=log])') && !h.closest('label'); };
      const xs = [], ys = [];
      for (let x = r.left + 3; x < Math.min(r.right, innerWidth) - 2; x += Math.max(6, r.width / 40)) xs.push(x);
      for (let y = Math.max(r.top, 0) + 3; y < Math.min(r.bottom, innerHeight) - 2; y += Math.max(4, r.height / 40)) ys.push(y);
      const ok = []; for (const y of ys) for (const x of xs) if (free(x, y)) ok.push([Math.round(x), Math.round(y)]);
      if (!layer) { const parked = [1032, 752]; if (free(...parked)) return parked; }
      return ok[Math.floor(ok.length / 2)] ?? null;
    },
    // What is up, as one string: a press that changes it did more than show a pressed look.
    page() { const a = document.querySelector('.app'); return JSON.stringify([location.pathname, document.querySelector('.overlay')?.dataset.overlay ?? null, a?.dataset.panel, !!document.querySelector('.viewer'), Math.round(document.querySelector('aside.details')?.getBoundingClientRect().width ?? 0), document.querySelector('.set-tab[aria-current=page]')?.textContent, [...document.querySelectorAll('[aria-selected=true], [aria-checked=true], [aria-pressed=true]')].map((e) => e.textContent.trim().slice(0, 20) + (e.ariaLabel ?? '')).join()]); },
    focus() {
      const a = document.activeElement;
      if (!a || a === document.body) return 'the page';
      const role = a.getAttribute('role') || (a.tagName === 'INPUT' ? 'input' : a.tagName.toLowerCase());
      return `${role} ${a.getAttribute('aria-label') || a.textContent.trim().slice(0, 40)}${a.hasAttribute('data-highlighted') ? ' [highlighted]' : ''}`;
    },
    // Watch a thing that opens or closes: from the next event of `type`, each frame's box and opacity.
    watch(sel, type) {
      ia.t0 = null; ia.frames = []; ia.anims = [];
      const read = () => { const e = document.querySelector(sel); if (!e || !shown(e)) return null; const cs = getComputedStyle(e); return { box: box(e), opacity: cs.opacity, transform: cs.transform }; };
      const go = () => {
        if (ia.t0 !== null) return;
        ia.t0 = performance.now(); document.removeEventListener(type, go, true);
        let last;
        const step = () => {
          const t = performance.now() - ia.t0, v = read(), s = JSON.stringify(v);
          if (s !== last) { ia.frames.push([Math.round(t), v]); last = s; }
          for (const a of document.getAnimations()) { const el = a.effect?.target; if (!el?.closest?.(sel.split(' ')[0])) continue; const g = a.effect.getTiming(); if (g.iterations === Infinity) continue; if (el.closest('.composer') && !sel.includes('composer')) continue; const k = `${a.transitionProperty ?? a.animationName} ${g.duration} ms ${g.easing}`; if (!ia.anims.includes(k)) ia.anims.push(k); }
          if (t < 600) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      };
      document.addEventListener(type, go, true);
    },
    watched: () => ({ frames: ia.frames, motion: ia.anims }),
  };
  // Tooltips and chat previews hang on <body>: when each came and went.
  const tipIn = (n) => n.nodeType === 1 && (n.matches('.tip-wrap, .preview-wrap, [role=tooltip]') || n.querySelector('[role=tooltip], .preview'));
  const start = () => new MutationObserver((ms) => { for (const m of ms) { for (const n of m.addedNodes) if (tipIn(n)) ia.tips.push(['shown', performance.now()]); for (const n of m.removedNodes) if (tipIn(n)) ia.tips.push(['gone', performance.now()]); } }).observe(document.body, { childList: true });
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  // A held tile or picture moved off would start the browser's own drag, which swallows every pointer event after it.
  addEventListener('dragstart', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  window.__ia = ia;
}

// ---- the app and the browser ----------------------------------------------------------------------------------
const kids = [];
let chrome, page, PROFILE;
process.on('exit', () => { for (const k of [...kids, chrome]) { try { process.kill(-k.pid, 'SIGTERM'); } catch {} } if (PROFILE) try { rmSync(PROFILE, { recursive: true, force: true }); } catch {} });
for (const [s, c] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(s, () => process.exit(c));
const MINUTES = Number(opt('minutes') ?? 12);
setTimeout(() => { console.error(`Interactions: not done after ${MINUTES} minutes; nothing written`); process.exit(1); }, MINUTES * 60000).unref();

const APP = await freePort(), CDP = await freePort();
const base = `http://localhost:${APP}`;
// Vite by its own file: no pnpm needed. No Barkpark: the gate pages ask for none.
kids.push(named(spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--port', String(APP), '--strictPort'], { cwd: path('app'), stdio: 'ignore', detached: true, env: { ...process.env, BARKBOT_VERSION: PINNED_VERSION } }), 'Interactions', 'no node'));
await until(async () => (await fetch(base)).status > 0, 90000, `the app on ${base}`);

const ev = (f, ...a) => page.evaluate(f, ...a);
const mouse = (type, x, y, more = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...more });
const LEFT = { button: 'left', clickCount: 1 };
const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, LEFT); await mouse('mouseReleased', x, y, LEFT); };
const VK = { Tab: 9, Escape: 27, ArrowDown: 40 };
const press = async (k) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: VK[k] }); };
let scale = 1, measuring = false;
const shoot = async (name, clip) => {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  writeFileSync(join(PICS, `${scale}x`, `${name}.png`), Buffer.from(data, 'base64'));
  pictures++;
};
let pictures = 0;
const crop = ([x, y, w, h]) => { const cw = Math.min(W, Math.max(180, Math.min(w + 24, 360))), ch = Math.max(110, Math.min(h + 24, 220)); return { x: Math.round(Math.max(0, Math.min(W - cw, x + w / 2 - cw / 2))), y: Math.round(Math.max(0, Math.min(H - ch, y + h / 2 - ch / 2))), width: cw, height: ch }; };
const load = async (url, ready = () => document.readyState === 'complete' && !!document.querySelector('.app') && document.fonts.status === 'loaded' && !document.querySelector('[data-transcript]:not([data-hydrated])')) => {
  await page.send('Page.navigate', { url: `${base}${url}` });
  await until(() => ev(ready), 30000, url);
  await wait(300);
  await ev(() => document.activeElement?.blur());
};

// ---- the scenes -----------------------------------------------------------------------------------------------
// Where each set of controls is met: the page, the way in (real clicks), the areas read there, the recording of the
// same screen, and `skip` (a control another scene measures).
const at = (sel, word, nth = 0) => ev((s, w, n) => { const e = [...document.querySelectorAll(s)].filter((x) => !w || x.textContent.trim().startsWith(w) || x.getAttribute('aria-label')?.startsWith(w))[n]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, word ?? null, nth);
const go = async (sel, word, nth) => { const p = await at(sel, word, nth); if (!p) throw new Error(`nothing to press: ${sel} ${word ?? ''}`); await click(...p); await wait(300); };
const LAYER = '.overlay [role=dialog], .overlay [role=menu], .overlay [role=listbox]';
const MAIN = `/gate/${SCENE}`; // oracle-turn-1040, with the chat preview's line in it
const settings = (tab) => async () => { await go('button[aria-label^="Open account menu"]'); await go('.overlay [role=menuitem]', 'Settings'); if (tab) await go('.overlay .set-tab', tab); };
// The open dialog, wheeled to its end.
const down = async () => { for (let i = 0; i < 6; i++) await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 620, y: 480, deltaX: 0, deltaY: 500 }); await wait(500); };
const sayHi = async () => {
  await until(() => ev(() => document.querySelector('[data-gate-b]')?.dataset.gateB === 'ready'), 15000, 'the replay');
  await go('.composer [role=textbox]'); await page.send('Input.insertText', { text: 'hi' });
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
};
const SCENES = [
  { id: 'main', url: MAIN, areas: ['rail', 'topbar', 'transcript', 'composer', 'panel'], fixture: 'oracle-turn-1040', picture: 'main' },
  { id: 'typed', url: MAIN, way: async () => { await go('.composer [role=textbox]'); await page.send('Input.insertText', { text: 'hello' }); await wait(300); }, areas: ['composer'], names: /^(Send|Prompt)/, prefix: 'typed', picture: 'typed' },
  { id: 'library', url: MAIN, way: () => go('aside.details [role=tab]', 'Library'), areas: ['panel'], names: /^(?!Close$|Edit Bot|Bot name)/, prefix: 'library', fixture: 'oracle-library', picture: 'library' },
  { id: 'pictures', url: '/gate/oracle-pictures-sent', areas: ['transcript'], prefix: 'pictures', picture: 'pictures' },
  { id: 'file', url: '/gate/oracle-file-sent', areas: ['transcript'], prefix: 'file', picture: 'file' },
  { id: 'question', url: '/gate/oracle-ask-choice', areas: ['transcript'], prefix: 'question', picture: 'question' },
  // A message's own actions show on the live page only (lib/interactions.mjs liveMessages).
  { id: 'message', url: MAIN, way: () => liveMessages({ ev, wait }), areas: ['transcript'], names: /^(?!(own|bot) bubble)/, prefix: 'message', picture: 'message' },
  { id: 'composer-menu', url: MAIN, way: () => go('button[aria-label="Composer actions"]'), areas: ['layer'], fixture: 'oracle-composer-menu', layer: LAYER, menu: true },
  { id: 'account-menu', url: MAIN, way: () => go('button[aria-label^="Open account menu"]'), areas: ['layer'], fixture: 'oracle-account-menu', layer: LAYER, menu: true },
  { id: 'language', url: MAIN, way: () => go('button[aria-label="Language"]'), areas: ['layer'], fixture: 'oracle-language-picker', layer: LAYER, menu: true },
  { id: 'voice', url: MAIN, way: () => go('button[data-picker="voice-picker"]'), areas: ['layer'], fixture: 'oracle-voice-picker', layer: LAYER },
  { id: 'new-bot', url: MAIN, way: () => go('button[aria-label="New Bot"]'), areas: ['layer'], fixture: 'oracle-new-bot-dialog', layer: LAYER },
  { id: 'connect-apps', url: MAIN, way: () => go('button[aria-label="Connect apps"]'), areas: ['layer'], fixture: 'oracle-connect-apps', layer: LAYER },
  { id: 'connect-apps-more', url: MAIN, way: async () => { await go('button[aria-label="Connect apps"]'); await down(); }, areas: ['layer'], layer: LAYER, after: 'connect-apps' },
  { id: 'avatar', url: MAIN, way: () => go('button[aria-label="Edit Bot avatar"]'), areas: ['layer'], fixture: 'oracle-edit-avatar', layer: LAYER },
  { id: 'settings', url: MAIN, way: settings(), areas: ['layer'], fixture: 'oracle-settings', layer: LAYER, last: '.overlay [role=menuitem]' },
  { id: 'settings-more', url: MAIN, way: async () => { await settings()(); await down(); }, areas: ['layer'], layer: LAYER, after: 'settings' },
  { id: 'settings-computer', url: MAIN, way: settings('Computer'), areas: ['layer'], fixture: 'oracle-settings-computer', layer: LAYER, body: true },
  { id: 'settings-permissions', url: MAIN, way: settings('Permissions'), areas: ['layer'], fixture: 'oracle-settings-permissions', layer: LAYER, body: true },
  { id: 'settings-updates', url: MAIN, way: settings('Updates'), areas: ['layer'], fixture: 'oracle-settings-updates', layer: LAYER, body: true },
  { id: 'viewer', url: '/gate/oracle-pictures-sent', way: () => go('.transcript button[aria-label^="Open image"]', null, 1), areas: ['viewer'], fixture: 'oracle-picture-viewer', layer: '.viewer' },
].filter((s) => !ONLY || ONLY.includes(s.id));

const enter = async (s) => { await load(s.url); if (s.way) await s.way(); };
const result = { controls: [], opens: [], placeholders: [], scenes: [] };
const rows = recorded();
const NEWEST = 'fixtures/oracle-1.11.1/interactions.json', FEEL = readJSON('fixtures', 'oracle-1.11.1', 'interactions.json');
// What 1.11.1 did wherever it was tried, taken as its rule for a control nobody tried it on: said on the row.
const RULE = { press: `held on ${FEEL.pressChangesNothing.length} controls, nothing changed on any`, ring: 'the same ring on every control the keyboard reached', motion: `${FEEL.opensWithNoMotion.length} opened, none with motion` };
let read = new Map(); // what drive() read of ours, by row id

// One control's paint at rest beside the same control in the scene's recording: by name (lib/controls.mjs).
function restVerdict(state, fixture, c) {
  if (!fixture) return { verdict: 'not recorded' };
  const mine = controls(state), i = mine.findIndex((m) => near(m.e.box, c.box) && m.e.tag === c.tag);
  if (i < 0) return { verdict: 'not recorded' };
  const nth = mine.slice(0, i).filter((m) => m.name === mine[i].name).length;
  const real = controls(fixture).filter((m) => m.name === mine[i].name)[nth];
  if (!real) return { verdict: 'not recorded', name: mine[i].name, nth };
  const a = paint(real.e), b = paint(mine[i].e);
  const off = Object.keys(a).filter((k) => a[k] !== b[k]);
  const boxOff = !near(real.e.box, mine[i].e.box);
  return { verdict: off.length || boxOff ? 'differs' : 'same', name: mine[i].name, nth, file: `fixtures/states/${fixture.id}.json`, ...(off.length ? { differs: Object.fromEntries(off.map((k) => [k, { oracle: a[k], ours: b[k] }])) } : {}), ...(boxOff ? { box: { oracle: real.e.box, ours: mine[i].e.box } } : {}) };
}

const measured = new Map(); // scene -> the names met there
async function scene(s) {
  await enter(s);
  const fixture = s.fixture ? readState(`${s.fixture}.json`) : null;
  if (s.picture) await shoot(`${s.picture}.rest.window`);
  // The pointer in the window first: some controls (Suggested's Hide) show only then.
  await mouse('mouseMoved', ...((await ev((l) => window.__ia.neutral(l), !!s.layer)) ?? [W / 2, 4])); await wait(150);
  const all = await ev(() => window.__ia.find());
  const names = new Map(), groups = new Map(), list = [];
  for (const c of all) {
    if (!s.areas.includes(c.area) || (s.names && !s.names.test(c.name)) || c.covered) continue;
    if (s.after && measured.get(s.after)?.has(c.name)) continue;
    if (s.body && (await ev((i) => !!window.__ia.els[i].closest('.set-nav'), c.i))) continue;
    // Rows drawn alike (a language, an app's tile): three are measured, the picked one too, the rest counted.
    const g = groups.get(c.group) ?? { n: 0, first: null }; groups.set(c.group, g);
    g.n++;
    const area = c.area === 'layer' || c.area === 'viewer' ? s.id : s.prefix ?? c.area;
    if (g.n > 3 && !['rail', 'topbar', 'composer', 'panel'].includes(c.area)) { (g.first.alike ??= []).push(c.name); if (!c.picked) continue; }
    const id0 = `${area}-${slug(c.name) || c.tag}`, n = (names.get(id0) ?? 0) + 1; names.set(id0, n);
    const m = { ...c, id: n > 1 ? `${id0}-${n}` : id0, scene: s.id };
    g.first ??= m;
    list.push(m);
  }
  if (!list.length) throw new Error(`${s.id}: no control found`);
  measured.set(s.id, new Set(all.map((c) => c.name)));
  const state = await ev(collect);
  // What the recording of this screen has by name and ours does not: a control nobody can hover here.
  if (measuring && fixture) {
    const handles = (st) => st.elements.filter((e) => e.role === 'separator' && e.label).map((e) => (e.label === 'Resize conversation details' ? 'Resize details' : e.label));
    const have = new Set([...controls(state).map((c) => c.name), ...handles(state)]);
    const absent = [...new Set([...controls(fixture).map((c) => c.name), ...handles(fixture)])].filter((n) => !have.has(n));
    if (absent.length && !result.absent.some((a) => absent.every((n) => a.names.includes(n)))) result.absent.push({ scene: s.id, names: absent, file: `fixtures/states/${fixture.id}.json` });
  }
  const signature = await ev(() => window.__ia.page());
  let spot = await ev((l) => window.__ia.neutral(l), !!s.layer) ?? [W / 2, 4];
  const again = async () => {
    await enter(s);
    await mouse('mouseMoved', ...spot); await wait(150);
    const now = await ev(() => window.__ia.find());
    for (const m of list) { const i = now.findIndex((c) => c.name === m.name && c.tag === m.tag && near(c.box, m.box)); m.i = i; }
    spot = await ev((l) => window.__ia.neutral(l), !!s.layer) ?? spot;
  };

  // The keyboard first, on the page as it opened: Tab (Down in a menu) from the start until it comes round.
  const reached = new Map();
  await mouse('mouseMoved', ...spot); await wait(120);
  const looks = new Map();
  for (const m of list) looks.set(m.i, await ev((i) => window.__ia.look(i), m.i));
  let stuck = 0, last = null;
  for (let n = 0; n < 90 && reached.size < list.length && stuck < 3; n++) {
    await press(s.menu ? 'ArrowDown' : 'Tab');
    await wait(measuring ? 170 : 150);
    const i = await ev(() => { const k = window.__ia.els.indexOf(document.activeElement); return document.activeElement === document.body ? -2 : k; });
    stuck = i === last ? stuck + 1 : 0; last = i;
    const m = list.find((x) => x.i === i);
    if (!m) { if (i === -2 && n > 0) stuck++; continue; }
    if (reached.has(i)) { if (s.menu) continue; break; }
    const now = await ev((i, was) => { window.__ia.was = was; return { ...window.__ia.now(i), tip: window.__ia.tip() }; }, i, looks.get(i));
    await shoot(`${m.id}.focus`, crop(now.box));
    if (measuring && now.ring) {
      const [x, y, w, h] = now.box, clip = { x: Math.max(0, x - 5), y: Math.max(0, y - 5), width: w + 10, height: h + 10, scale: 1 };
      now.ring.drawn = drawnRing(decode((await page.send('Page.captureScreenshot', { format: 'png', clip })).data), FEEL.ring.colour, now.box, scale);
    }
    reached.set(i, now);
  }
  await ev(() => document.activeElement?.blur());
  if ((await ev(() => window.__ia.page())) !== signature) await again();

  for (const m of list) {
    if (m.i < 0) { result.missed.push(`${m.id}: gone when its scene was opened again`); continue; }
    await mouse('mouseMoved', ...spot); await wait(measuring ? 140 : 100);
    const rest = await ev((i) => window.__ia.rest(i), m.i);
    if (!rest.live) { await again(); if (m.i < 0) { result.missed.push(`${m.id}: redrawn and not found again`); continue; } await ev((i) => window.__ia.rest(i), m.i); }
    const clip = crop(rest.box);
    await shoot(`${m.id}.rest`, clip);
    const [x, y] = [rest.box[0] + rest.box[2] / 2, rest.box[1] + rest.box[3] / 2];
    const p = [Math.max(1, Math.min(W - 2, x)), Math.max(1, Math.min(H - 2, y))];
    await ev((i) => window.__ia.arm(i, 'mouseover'), m.i);
    await mouse('mouseMoved', ...p); await wait(30);
    await mouse('mouseMoved', p[0] + 1, p[1]); // what shows up under a still pointer is met by its next move
    await wait(measuring ? 410 : 170);
    const hover = await ev((i) => ({ ...window.__ia.now(i), frames: window.__ia.frames, t0: window.__ia.t0, tips: window.__ia.tips, tip: window.__ia.tip() }), m.i);
    await shoot(`${m.id}.hover`, clip);
    // Held down: the pressed look, against the look under the pointer.
    await ev((i) => { window.__ia.was = window.__ia.look(i); window.__ia.arm(i, 'pointerdown'); }, m.i);
    await mouse('mousePressed', ...p, LEFT); await wait(measuring ? 260 : 160);
    const held = await ev((i) => ({ ...window.__ia.now(i), frames: window.__ia.frames }), m.i);
    await shoot(`${m.id}.press`, clip);
    // Off and up, so no click lands. A separator, a slider and a text box answer the pointer itself: up in place.
    const stay = m.role === 'separator' || m.type === 'range' || m.role === 'slider';
    if (!stay) await mouse('mouseMoved', ...spot, { button: 'left', buttons: 1 });
    await mouse('mouseReleased', ...(stay ? p : spot), LEFT);
    // The way out from a hover, timed on its own: a tooltip's going, and the way back to rest.
    let gone = null;
    if (hover.tip) {
      await wait(80); await mouse('mouseMoved', ...p); await wait(200);
      await ev(() => { window.__ia.tips = []; window.__ia.leave(); });
      await mouse('mouseMoved', ...spot); await wait(260);
      gone = await ev(() => { const g = window.__ia.tips.find(([k]) => k === 'gone'); return g && window.__ia.left !== null ? Math.round(g[1] - window.__ia.left) : null; });
    }
    await wait(60);
    await ev(() => { getSelection()?.removeAllRanges(); document.activeElement?.blur(); });
    const moved = (await ev(() => window.__ia.page())) !== signature || /voice input/i.test(m.name);
    if (measuring) {
      const transition = await ev(`((i) => (${transitionsOf})(window.__ia.els[i]))`, m.i).catch(() => null);
      const r = restVerdict(state, fixture, m);
      // Every recorded row of this control that bears on one state, judged together: it is the same only when all are.
      const said = s.id !== 'main' ? null : ({ 'own bubble': 'own message', 'bot bubble': 'bot message', 'Open image full screen': 'Picture tile', 'Resize conversation details': 'Panel edge' })[m.name] ?? r.name ?? m.name;
      const judged = (...kinds) => {
        const mine = rows.filter((x) => kinds.includes(x.kind) && x.control === said && x.nth === (r.nth ?? 0));
        if (!mine.length) return { verdict: 'not recorded' };
        return { verdict: mine.every((q) => holds(q, read.get(q.id))) ? 'same' : 'differs', rows: mine.map((q) => ({ id: q.id, same: holds(q, read.get(q.id)), file: q.file })) };
      };
      const byRule = (v, same, basis) => (v.verdict === 'not recorded' ? { verdict: same ? 'same' : 'differs', basis, file: NEWEST } : v);
      const f = reached.get(m.i) ?? null, shown = hover.tips.find(([k]) => k === 'shown');
      result.controls.push({
        id: m.id, scene: m.scene, name: m.name, tag: m.tag, ...(m.role ? { role: m.role } : {}), box: rest.box, ...(m.disabled ? { disabled: true } : {}), ...(m.alike ? { alike: m.alike.length } : {}),
        cursor: { rest: rest.cursor, hover: hover.cursor, press: held.cursor }, transition,
        states: {
          rest: { ...r, name: undefined, nth: undefined },
          hover: { changes: hover.changes, frames: hover.frames, ...judged('hover', 'ground', 'ink', 'upright', 'actions', 'lights') },
          tooltip: { ours: hover.tip ? { ...hover.tip, shownMs: shown && hover.t0 !== null ? Math.round(shown[1] - hover.t0) : null, goneMs: gone } : null, ...(m.title ? { title: m.title } : {}), ...judged('tip', 'tip after') },
          press: { changes: held.changes, frames: held.frames, ...byRule(judged('press'), !Object.keys(held.changes).length && held.box.every((v, i) => v === hover.box[i]), RULE.press), ...(held.page !== signature ? { acted: 'held down, it already acts' } : {}) },
          focus: f ? { by: s.menu ? 'Down' : 'Tab', visible: f.focusVisible, changes: f.changes, ...(f.tip ? { tooltip: f.tip.words } : {}), ring: f.ring, ...(/^(input|textarea)$/.test(m.tag) || m.role === 'textbox' ? { verdict: 'not recorded' } : byRule(judged('ring'), holds({ kind: 'ring', real: { ...FEEL.ring, within: FEEL.tolerance.colour } }, f.ring), RULE.ring)) } : { by: null, note: s.menu ? 'Down does not reach it' : m.tabIndex < 0 ? 'no Tab stop of its own: arrow keys, or none' : 'Tab did not reach it', verdict: 'not recorded' },
        },
      });
    }
    if (moved) await again();
  }
  result.scenes.push(s.id);
  console.log(`  ${scale}x ${s.id}: ${list.length} controls`);
}

// ---- what opens -----------------------------------------------------------------------------------------------
const KEYS = Object.fromEntries(readJSON('traces', '2026-11-09-keys.json').observations.map((o) => [o.overlay, o]));
const OPENS = [
  { id: 'composer-menu', name: 'Composer menu', keys: 'Composer menu' }, { id: 'account-menu', name: 'Account menu' }, { id: 'language', name: 'Language picker' }, { id: 'voice', name: 'Voice picker' },
  { id: 'new-bot', name: 'New Bot dialog', keys: 'New Bot' }, { id: 'connect-apps', name: 'Connect apps', keys: 'Connect apps' }, { id: 'avatar', name: 'Avatar editor' }, { id: 'settings', name: 'Settings', keys: 'Settings (account menu > Settings)' }, { id: 'viewer', name: 'Picture viewer' },
];
const outside = () => ev((s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return [[960, 40], [8, 8], [1032, 8], [8, 752], [1032, 752]].find(([x, y]) => b && (x < b.left || x > b.right || y < b.top || y > b.bottom)) ?? null; }, '.overlay [role=dialog], .overlay [role=menu], .overlay [role=listbox], .viewer [role=dialog], .viewer');
const closes = async (sel, type, act) => { await ev((q, t) => window.__ia.watch(q, t), sel, type); await act(); await wait(450); const w = await ev(() => window.__ia.watched()); return { goneMs: w.frames.find(([, v]) => v === null)?.[0] ?? null, frames: w.frames.length > 2 ? w.frames : undefined, motion: w.motion, focus: await ev(() => window.__ia.focus()) }; };
async function opens(o) {
  const s = SCENES.find((x) => x.id === o.id);
  if (!s) return;
  const sel = o.id === 'viewer' ? '.viewer' : LAYER;
  await load(s.url);
  const before = await ev(() => { window.__ia.settle = 0; return window.__ia.page(); });
  // The last press of the way in is the one that opens it: watch from there.
  if (s.last) { await go('button[aria-label^="Open account menu"]'); await ev(() => window.__ia.watch('.overlay [role=dialog]', 'click')); const p = await at(s.last, 'Settings'); await click(...p); } else { await ev((q) => window.__ia.watch(q, 'click'), sel); await s.way(); }
  await wait(650);
  const w = await ev(() => window.__ia.watched());
  const first = w.frames.find(([, v]) => v);
  await shoot(`${o.id}.open.window`);
  const focusOnOpen = await ev(() => window.__ia.focus());
  const esc = await closes(sel, 'keydown', () => press('Escape'));
  const back = (await ev(() => window.__ia.page())) === before;
  await enter(s);
  const p = await outside();
  const out = p ? { ...await closes(sel, 'click', () => click(...p)), at: p } : null;
  if (!measuring) return;
  const k = o.keys && KEYS[o.keys];
  // The keys trace is words; overlay-keys.mjs holds each of them on the page. Here ours stands beside it.
  const file = 'traces/2026-11-09-keys.json';
  result.opens.push({ id: o.id, name: o.name, shownMs: first?.[0] ?? null, box: w.frames.at(-1)?.[1]?.box ?? null, frames: w.frames, motion: w.motion, focus: focusOnOpen, escape: { closes: back, ...esc }, outside: out,
    oracle: k ? { focus: k.on_open, escape: k.escape, outside: k.outside_click ?? null, file } : null,
    basis: { motion: RULE.motion, file: NEWEST },
    verdict: { motion: w.motion.length || w.frames.filter(([, v]) => v).length > 1 ? 'differs' : !first || first[0] > 150 ? 'not seen' : 'same', focus: k ? sameKeys(k, focusOnOpen, esc.focus, out?.focus) : 'not recorded' } });
}
// The trace's words beside ours, by the control or place each names. Case and the dialog's own name aside.
function sameKeys(k, on, esc, out) {
  const low = (s) => (s ?? '').toLowerCase().replace(/\[highlighted\]/, '').trim();
  const onOk = /the dialog itself/.test(k.on_open) ? /^dialog /.test(low(on)) : /the menu itself/.test(k.on_open) ? /^menu /.test(low(on)) : low(on) === low(k.on_open);
  const to = /back to button (.*)$/.exec(k.escape)?.[1];
  const escOk = to ? low(esc) === low(`button ${to}`) : null; // Settings' probe started from another control
  const outOk = k.outside_click ? low(out) === 'the page' : null;
  return [onOk, escOk, outOk].includes(false) ? 'differs' : 'same';
}
async function panel() {
  await load(MAIN);
  for (const [id, sel, open] of [['panel-close', 'aside.details button[aria-label="Close"]', false], ['panel-open', 'button[aria-label="View conversation details"]', true]]) {
    await ev(() => window.__ia.watch('aside.details', 'click'));
    const p = await at(sel); await click(...p); await wait(650);
    const w = await ev(() => window.__ia.watched());
    await shoot(`${id}.window`);
    const motion = `width ${parseFloat(PANEL.duration) * 1000} ms ${PANEL.easing}`;
    if (measuring) result.opens.push({ id, name: open ? 'Panel opens' : 'Panel closes', motion: w.motion, widths: w.frames.map(([t, v]) => [t, v?.box[2] ?? 0]), focus: await ev(() => window.__ia.focus()), oracle: { motion, file: 'traces/2026-11-08-feel-panel.json' }, verdict: { motion: w.motion.includes(motion) ? 'same' : 'differs', focus: 'not recorded' } });
  }
}

// ---- grey stand-ins where a bot's picture belongs -------------------------------------------------------------
const GREY = [
  { id: 'rail-main', where: 'rail, the Main Bot', sel: '.rail-main .face-main', when: 'never: the tile always draws the pixel dog (MainMark). Everywhere else the same bot goes by its shape and colour, so with none it is a dog here and a grey square there', code: 'app/src/components/Rail.tsx (.face-main)' },
  { id: 'rail-tile', where: 'rail, every other bot', sel: '.rail-list .face, .rail-list .face-looks', when: 'the bot has no colour (grey fill) and no shape (the plain tilted square)', code: 'app/src/components/Rail.tsx -> parts.tsx Face' },
  { id: 'name-pill', where: 'name pill', sel: '.bot-pill .face-picture', when: 'the bot has no colour, and no shape', code: 'app/src/components/Shell.tsx -> parts.tsx FacePicture' },
  { id: 'panel-avatar', where: 'panel, the avatar', sel: '.who-face .face, .who-face .face-looks', when: 'the bot has no colour, and no shape', code: 'app/src/components/Details.tsx -> parts.tsx Face' },
  { id: 'panel-computer', where: "panel, the Bot's computer card", sel: '.computer .face', when: 'always (Face is given no shape and no colour), unless the computer is Unreachable: then a glyph', code: 'app/src/components/Details.tsx (.thumb)' },
  { id: 'chat-preview', where: 'chat preview', sel: '.preview .preview-face, .preview .face-looks, .preview .face', hover: '.rail-list .rail-tile', when: 'the bot has neither shape nor colour: a small grey square, not the face its tile draws. The Main Bot has it whenever its record holds no looks', code: 'app/src/components/tips.tsx Preview' },
  { id: 'working-line', where: 'working line', sel: '.working .work-tilt', url: '/gate-b/2026-11-10-say-hi', when: 'always: the mark is a grey tilted square, never given the bot', code: 'app/src/components/Transcript.tsx (.work-tilt), styles/transcript.css' },
  { id: 'settings-bots', where: 'Settings > General, bots in the rail', sel: null, when: 'the bot has no colour, and no shape', code: 'app/src/components/overlays/RailBots.tsx -> parts.tsx Face', note: 'read in the code only: the rows are drawn for the live page, not a gate scene' },
  { id: 'away-card', where: 'the "while you were away" card', sel: null, when: 'the bot has no colour, and no shape', code: 'app/src/components/Away.tsx -> parts.tsx Face', note: 'read in the code only: the card needs a live fleet, which no gate scene has' },
];
async function greys() {
  let here = null;
  for (const g of GREY) {
    const out = { id: g.id, where: g.where, when: g.when, code: g.code };
    if (!g.sel) { if (measuring) result.placeholders.push({ ...out, seen: false, note: g.note }); continue; }
    const url = g.url ?? MAIN;
    if (url !== here || g.way) await load(url);
    here = g.way ? null : url;
    if (g.way) await g.way();
    if (g.hover) { const p = await at(g.hover); await mouse('mouseMoved', ...p); await wait(300); }
    if (g.url) {
      await sayHi();
      await until(() => ev((q) => !!document.querySelector(q), g.sel), 8000, 'the working line').catch(() => {});
      await wait(500);
    }
    const seen = await ev((q) => {
      const probe = document.createElement('i'); probe.style.color = 'var(--face)'; document.body.append(probe); const grey = getComputedStyle(probe).color; probe.remove();
      return [...document.querySelectorAll(q)].filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e.querySelector?.('rect, path') ?? e); const fill = e.matches('svg') ? cs.fill : cs.backgroundColor; return { box: [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10), fill, grey: fill === grey }; });
    }, g.sel);
    if (seen.length) await shoot(`grey-${g.id}`, crop(seen[0].box));
    if (measuring) result.placeholders.push({ ...out, seen: seen.length > 0, drawn: seen, ...(seen.length ? {} : { note: 'not on screen in its scene' }) });
    if (g.hover) { await mouse('mouseMoved', 1032, 752); await wait(100); }
  }
}

// ---- the same moments as the pictures of 1.11.1 ---------------------------------------------------------------
// Same window (1042x760), same names, so two folders lie side by side: h-* the pointer resting on a control (ours at
// its own middle; a point where ours has none), t-* the keyboard's stops. A stop ours has not is a picture of rest.
const POINTS = {
  rest: null, oracle: '.rail-list .rail-tile', newbot: 'button[aria-label="New Bot"]', apps: 'button[aria-label="Connect apps"]', acct: 'button[aria-label^="Open account menu"]', railedge: [87, 300],
  pill: '.bot-pill', share: '.share', gear: [752, 30], close: 'aside.details .close', avatar: '.who-face', name: '.who-name', acttab: ['aside.details [role=tab]', 'Activity'], libtab: ['aside.details [role=tab]', 'Library'],
  hide: '.section-hide', routine: ['aside.details .row', 'Create a routine'], computer: '.computer', voicerow: 'button[data-picker="voice-picker"]', plus: 'button[aria-label="Composer actions"]', prompt: '.composer [role=textbox]', mic: 'button[aria-label="Start voice input"]', voice: 'button[aria-label="Start voice chat"]',
  pic1: ['.transcript button[aria-label^="Open image"]'], pic3: ['.transcript button[aria-label^="Open the remaining"]'], card: [345, 550], lastbot: [246, 628], bottom: [400, 672], paneledge: [723, 300],
};
const STOPS = ['.composer [role=textbox]', '.rail-list .rail-tile', POINTS.newbot, POINTS.apps, POINTS.acct, null, '.bot-pill', '.share', '.details-edge', ...Array(10).fill(null)];
async function sideBySide() {
  const dir = scale === 1 ? '1.11.1' : `1.11.1@${scale}x`;
  mkdirSync(join(PICS, dir), { recursive: true });
  const shot = async (name) => { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(PICS, dir, `${name}.png`), Buffer.from(data, 'base64')); pictures++; };
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1042, height: H, deviceScaleFactor: scale, mobile: false });
  await load(MAIN);
  const park = [400, 752];
  for (const [n, where] of Object.entries(POINTS)) {
    await mouse('mouseMoved', ...park); await wait(150);
    const p = where === null ? park : typeof where === 'string' ? await at(where) : typeof where[0] === 'number' ? where : await at(...where);
    if (!p) { result.missed.push(`picture h-${n} (${scale}x): nothing of that name on ours`); continue; }
    await mouse('mouseMoved', ...p); await wait(700);
    await shot(`h-${n}`);
    if (n === 'voicerow') { await click(...p); await wait(400); await shot('h-voicerow-open'); await press('Escape'); await wait(200); await ev(() => document.activeElement?.blur()); }
  }
  // The messages on a live conversation, as a gate scene draws no actions: the pointer on the bubble, then where the
  // oracle has each action (from the bubble's edge).
  await liveMessages({ ev, wait });
  for (const [n, role, off] of [['ownmsg', 'user'], ['ownreply', 'user', -18], ['ownmore', 'user', -44], ['botmsg', 'assistant'], ['botreact', 'assistant', 18], ['botreply', 'assistant', 44], ['botmore', 'assistant', 70]]) {
    await mouse('mouseMoved', ...park); await wait(150);
    const b = await ev((q) => { const r = document.querySelector(`.bubble[data-role=${q}]`).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, role);
    const y = b[1] + b[3] / 2;
    await mouse('mouseMoved', b[0] + b[2] / 2, y); await wait(200);
    if (off) await mouse('mouseMoved', off < 0 ? b[0] + off : b[0] + b[2] + off, y);
    await wait(500); await shot(`h-${n}`);
  }
  await load(MAIN);
  // Scrolled up a little, the pointer on Jump to latest.
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 400, deltaX: 0, deltaY: -220 }); await wait(500);
  const jump = await at('.jump-latest');
  if (jump) { await mouse('mouseMoved', ...jump); await wait(400); await shot('h-jump'); } else result.missed.push(`picture h-jump (${scale}x): no such button when scrolled up in the scene`);
  await load(MAIN); await mouse('mouseMoved', ...park);
  for (const [i, sel] of STOPS.entries()) {
    await ev(() => { document.activeElement?.blur(); getSelection()?.removeAllRanges(); });
    if (sel === STOPS[0]) await ev((q) => document.querySelector(q)?.focus(), sel);
    else if (sel) for (let n = 0; n < 60 && !(await ev((q) => !!document.activeElement?.matches(q), sel)); n++) { await press('Tab'); await wait(30); }
    await wait(300);
    await shot(`t-${String(i).padStart(2, '0')}`);
  }
  await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: scale, mobile: false });
}

// ---- run ------------------------------------------------------------------------------------------------------
result.missed = []; result.absent = [];
const brief = (v) => (v?.paint ? { own: v.own, parts: v.parts, appears: v.appears } : v);
let table = null;
for (const [n, k] of SCALES.entries()) {
  scale = k; measuring = n === SCALES.length - 1;
  mkdirSync(join(PICS, `${k}x`), { recursive: true });
  PROFILE = path('.cache', `interactions-chrome-${CDP}`); mkdirSync(PROFILE, { recursive: true });
  chrome = named(startChrome(CHROME, { port: CDP, profile: PROFILE }, [`--window-size=${W},${H}`, `--force-device-scale-factor=${k}`, 'about:blank']), 'Interactions', `no Chrome at ${CHROME} (set CHROME)`);
  await chromeReady(chrome, CDP, `Interactions ${k}x`);
  page = await connect(undefined, CDP);
  await page.send('Page.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: k, mobile: false });
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `${gateVoicesScript};window.__ringOf=${ringOf};(${install})()` });
  if (!ONLY || ONLY.includes('pictures-1.11.1')) await sideBySide().catch((e) => { result.missed.push(`pictures beside 1.11.1 (${k}x): ${e.message.split('\n')[0]}`); });
  if (measuring) {
    // The recorded table first, by the rule's own hands: what the behaviour rule says of this app.
    await load(MAIN);
    read = await drive(rows, { page, ev, wait });
    table = rows.map((r) => ({ id: r.id, file: r.file, verdict: holds(r, read.get(r.id)) ? 'same' : 'differs', oracle: brief(r.real), ours: brief(read.get(r.id)) ?? null }));
  }
  for (const s of SCENES) await scene(s).catch((e) => { result.missed.push(`scene ${s.id} (${k}x): ${e.message.split('\n')[0]}`); console.error(`  ${k}x ${s.id}: ${e.message}`); });
  for (const o of OPENS) await opens(o).catch((e) => { result.missed.push(`opening ${o.id} (${k}x): ${e.message.split('\n')[0]}`); });
  if (!ONLY || ONLY.includes('panel')) await panel();
  if (!ONLY || ONLY.includes('greys')) await greys().catch((e) => { result.missed.push(`grey stand-ins (${k}x): ${e.message.split('\n')[0]}`); });
  page.close(); await stopChrome(chrome); chrome = undefined;
}

const count = (list) => list.reduce((n, v) => ({ ...n, [v]: (n[v] ?? 0) + 1 }), { same: 0, differs: 0, 'not recorded': 0 });
// Fades, icons, the composer's edge and the pill are no control's hover, press or focus: counted on their own.
const verdicts = [...result.controls.flatMap((c) => Object.values(c.states).map((s) => s.verdict)), ...result.opens.flatMap((o) => Object.values(o.verdict)), ...(table ?? []).filter((r) => /^(fade|focus|icon|widens)/.test(r.id)).map((r) => r.verdict)];
const totals = { controls: result.controls.length, alike: result.controls.reduce((n, c) => n + (c.alike ?? 0), 0), opens: result.opens.length, states: verdicts.length, ...count(verdicts) };
console.log(JSON.stringify(totals), `${pictures} pictures in ${PICS}`);
if (result.missed.length) console.log(`not driven:\n  ${result.missed.join('\n  ')}`);
for (const r of table ?? []) if (r.verdict === 'differs') console.log(`  differs: ${r.id} (${r.file})`);
if (SCENES.length && !result.controls.length) { console.error('Interactions: no control was measured: nothing to map is a failure'); process.exit(1); }
{
  const line = (list) => list.map((x) => `  ${JSON.stringify(x)}`).join(',\n'); // one row a line, so a diff names the control
  const { controls: c, opens: o, placeholders: p, missed } = result;
  const file = ONLY ? join(PICS, 'part.json') : path('parity', 'interactions.json');
  writeFileSync(file, `{\n "what": "Every control in every state on ours, beside what is recorded of the oracle (scripts/interactions.mjs). Numbers and UI labels only. Changes are [before, after]; frames are [ms from the event, changes].",\n "viewport": [${W}, ${H}, ${scale}],\n "totals": ${JSON.stringify(totals)},\n "missed": ${JSON.stringify(missed)},\n "absent": ${JSON.stringify(result.absent)},\n "atRestOnTheOracleOnly": ${JSON.stringify(FEEL.atRestOnly)},\n "recorded": [\n${line(table ?? [])}\n ],\n "opens": [\n${line(o)}\n ],\n "greyStandIns": [\n${line(p)}\n ],\n "controls": [\n${line(c)}\n ]\n}\n`);
  console.log(`wrote ${file}`);
}
process.exit(0);
