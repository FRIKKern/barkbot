// What is mended for an iPhone, as far as Node can tell: the app's own code over stand-ins for the browser. In Chrome with a finger and a keyboard
// played by hand: lib/tile-menu.mjs, lib/phone-height.mjs, lib/viewer-keyboard.mjs, lib/voice-chat.mjs. That an iPhone itself then does right is not shown anywhere.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { afterEach, test } from 'node:test';

const app = new URL('../app/src/', import.meta.url).href;
registerHooks({
  // The app's own imports leave out .ts, as vite reads them.
  resolve: (name, context, next) => next(context.parentURL?.startsWith(app) && name.startsWith('.') && !/\.[a-z]+$/.test(name) ? `${name}.ts` : name, context),
});
const { aboveKeyboard } = await import('../app/src/chat/above-keyboard.ts');
const { keepMiddle, middle } = await import('../app/src/components/keepMiddle.ts');
const { firstSound } = await import('../app/src/chat/first-sound.ts');
const { longPress, PRESS, DRIFT } = await import('../app/src/components/longPress.ts');
const { landing, railLift } = await import('../app/src/components/railLift.ts');

const own = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
afterEach(() => { delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame; delete globalThis.window; delete globalThis.document; delete globalThis.SpeechSynthesisUtterance; Object.defineProperty(globalThis, 'navigator', own); });
/** The browser: Safari's own class or not, and how many fingers its screen takes. */
function browser({ safari = true, fingers = 5, ...more } = {}) {
  globalThis.window = { ...(safari && { GestureEvent: class {} }), ...more };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { maxTouchPoints: fingers } });
}
const OTHERS = [['Chrome on a computer', { safari: false, fingers: 0 }], ['Chrome with a touch screen', { safari: false }], ['Safari on a Mac', { fingers: 0 }]];

// ── The keyboard ──

function keyboard(which) {
  const view = Object.assign(new EventTarget(), { height: 700, pageTop: 0, offsetTop: 0, scale: 1 }), style = new Map();
  let on = false;
  browser({ ...which, visualViewport: view });
  const shown = [], field = { matches: () => true, closest: () => ({ scrollIntoView: (how) => shown.push(how.block) }) };
  globalThis.document = { activeElement: field, documentElement: { clientHeight: 700, toggleAttribute: (_, to) => { on = to; }, style: { setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k) } } };
  const stop = aboveKeyboard();
  return { shown, stop, now: (change, kind = 'resize') => { Object.assign(view, change); view.dispatchEvent(new Event(kind)); return [on, Object.fromEntries(style)]; } };
}
const REST = [false, {}];

test('the keyboard up: the app is told the part still seen, follows it when Safari pushes the page, and is let go when it is down', () => {
  const { now } = keyboard();
  assert.deepEqual(now({ height: 380 }), [true, { '--seen': '380px', '--seen-top': '0px', '--seen-from': '0px' }]);
  assert.deepEqual(now({ pageTop: 120, offsetTop: 90 }, 'scroll'), [true, { '--seen': '380px', '--seen-top': '120px', '--seen-from': '90px' }]);
  assert.deepEqual(now({ height: 700, pageTop: 0, offsetTop: 0 }), REST);
});

test('the field a person writes in is brought into sight as the keyboard comes, and not at each push of the page', () => {
  const { now, shown } = keyboard();
  now({ height: 380 }); assert.deepEqual(shown, ['nearest']);
  now({ pageTop: 120 }, 'scroll'); assert.equal(shown.length, 1);
  now({ height: 700, pageTop: 0 }); assert.equal(shown.length, 1);
});

test('nothing is told when nobody writes, when the page is enlarged with two fingers, or after the end', () => {
  const { now, stop } = keyboard();
  assert.deepEqual(now({ height: 350, scale: 2 }), REST);
  globalThis.document.activeElement = { matches: () => false };
  assert.deepEqual(now({ height: 380, scale: 1 }), REST);
  globalThis.document.activeElement = null;
  assert.deepEqual(now({}), REST);
  globalThis.document.activeElement = { matches: () => true };
  stop();
  assert.deepEqual(now({}), REST);
});

test('the end while the keyboard is up leaves nothing of it on the page', () => {
  const { now, stop } = keyboard();
  assert.equal(now({ height: 380 })[0], true);
  stop();
  assert.deepEqual(now({}), REST);
});

for (const [name, which] of OTHERS) test(`${name}: a part of the page out of sight changes nothing`, () => assert.deepEqual(keyboard(which).now({ height: 380, pageTop: 120 }), REST));

test('the style: the name and the message box in that part, with no room for a home bar the keys cover', () => {
  const css = readFileSync(new URL('styles/phone.css', app), 'utf8');
  assert.match(css, /:root\[data-keyboard\] \.app \{ position: relative; top: var\(--seen-top\); height: var\(--seen\); \}/);
  assert.match(css, /:root\[data-keyboard\] \.convo > \.composer-wrap \{ padding-bottom: 16px; \}/);
  // The conversation cannot be lower than its own padding. What is taken off it, 136, is the 76 over the words and the message box's 60.
  assert.match(css, /:root\[data-keyboard\] \.convo > \.transcript \{ padding-bottom: clamp\(0px, calc\(var\(--seen\) - 136px\), 52px\); \}/);
  assert.match(readFileSync(new URL('styles/transcript.css', app), 'utf8'), /^\.transcript \{[^}]*padding: 76px 16px 52px;/m, 'and these are the two it is reckoned from');
  // Go to bot is on no scene Chrome is shown, so its place is read here only.
  assert.match(css, /:root\[data-keyboard\] \.switcher \{ top: calc\(var\(--seen-from\) \+ 8px\); max-height: calc\(var\(--seen\) - 16px\); \}/);
});

// ── A picture zoomed in the viewer, as the keyboard comes and goes ──

/** A stage of 390 x 600 with a picture zoomed to 640 square, and the browser's own bounds for its scroll. */
function stage() {
  let up = false;
  globalThis.document = { documentElement: { hasAttribute: () => up } };
  const on = new Set(), size = { w: 390, h: 600 }, at = { left: 0, top: 0 }, img = { offsetWidth: 640, offsetHeight: 640 };
  const within = (v, room, picture) => Math.max(0, Math.min(Math.max(0, picture - room), v));
  const box = {
    get clientWidth() { return size.w; }, get clientHeight() { return size.h; },
    get scrollLeft() { return at.left; }, set scrollLeft(v) { at.left = within(v, size.w, img.offsetWidth); },
    get scrollTop() { return at.top; }, set scrollTop(v) { at.top = within(v, size.h, img.offsetHeight); },
    addEventListener: (_, f) => on.add(f), removeEventListener: (_, f) => on.delete(f),
  };
  const keep = keepMiddle(box);
  keep.sized(img, true);
  return {
    img, at, on, keep,
    /** A person moves the picture. */
    to: (left, top) => { box.scrollLeft = left; box.scrollTop = top; for (const f of on) f(); },
    /** The stage gets another size: the browser bounds its scroll first, and tells of it. */
    size: (w, h, keyboard, zoomed = true) => { up = keyboard; Object.assign(size, { w, h }); box.scrollLeft = at.left; box.scrollTop = at.top; keep.sized(img, zoomed); return [at.left, at.top]; },
  };
}

test('zoomed, the point in the middle stays there over the keyboard, and with the keyboard gone the picture stands where it stood', () => {
  for (const top of [0, 20, 40]) {
    const s = stage();
    s.to(125, top);
    assert.deepEqual(s.size(390, 200, true), [125, top + 200]);
    assert.deepEqual(s.size(390, 160, true), [125, top + 220], 'the keyboard grows by a row');
    assert.deepEqual(s.size(390, 600, false), [125, top]);
  }
});

test('moved by the person meanwhile, it goes on from there, also from its foot, where the browser moves it first', () => {
  const s = stage();
  s.to(125, 20); s.size(390, 200, true);
  s.to(100, 210); assert.deepEqual(s.size(390, 600, false), [100, 10]);
  s.size(390, 200, true);
  s.to(100, 440); assert.deepEqual(s.size(390, 600, false), [100, 40]);
});

test('with no keyboard, or not zoomed, it moves nothing; after the end it listens to nothing', () => {
  const s = stage();
  s.to(125, 20);
  assert.deepEqual(s.size(300, 400, false), [125, 20]);
  assert.deepEqual(s.size(390, 200, true, false), [125, 20]);
  s.keep.end(); assert.equal(s.on.size, 0);
});

test('a picture smaller than the stage stands in its middle, so it is not scrolled till the stage is smaller than it', () => {
  assert.equal(middle(0, 600, 400, 300), 0);
  assert.equal(middle(0, 600, 200, 300), 50);
  assert.equal(middle(50, 200, 600, 300), 0);
});

// ── A finger held on a bot ──

function finger(t, which, carries = true) {
  browser(which);
  const doc = globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const row = { draggable: true }, place = { top: 100 };
  let opened = 0;
  const did = [], lift = { take: (y) => did.push(`take ${y}`), to: (y) => did.push(`to ${y}`), drop: (stays) => did.push(stays ? 'drop' : 'back') };
  const press = longPress(() => opened++, () => (carries ? lift : undefined));
  const send = (kind, ...at) => {
    let kept = false;
    press.on[kind]({ touches: at.map(([clientX, clientY]) => ({ clientX, clientY })), currentTarget: { closest: () => (row.draggable ? row : null), getBoundingClientRect: () => place }, preventDefault: () => { kept = true; } });
    return kept;
  };
  /** The finger moved; whether the browser is kept from scrolling. */
  const move = (x, y, cancelable = true) => { let kept = false; press.move({ touches: [{ clientX: x, clientY: y }], cancelable, preventDefault: () => { kept = true; } }); return kept; };
  /** Another app comes over the page, or the page is back: the browser says so, and nothing of the finger. */
  const page = (visibilityState) => { doc.visibilityState = visibilityState; doc.dispatchEvent(new Event('visibilitychange')); };
  return { did, move, row, place, press, send, page, wait: (ms) => t.mock.timers.tick(ms), opened: () => opened };
}

test('held, it opens once, while the finger rests; the finger leaving presses nothing', (t) => {
  const f = finger(t);
  f.send('onTouchStart', [40, 120]);
  assert.equal(f.row.draggable, false, 'the browser does not take the finger to drag the bot itself');
  f.wait(PRESS - 1); assert.equal(f.opened(), 0);
  f.wait(1); assert.equal(f.opened(), 1);
  assert.equal(f.send('onTouchEnd'), true);
  assert.equal(f.row.draggable, true, 'a mouse can still move it');
  f.wait(PRESS * 2); assert.equal(f.opened(), 1);
  assert.deepEqual(f.did, [], 'and it moves nothing');
});

test('held and then moved, it lifts the bot from where it rested and carries it, with no scroll; the finger leaving lets it stay', (t) => {
  const f = finger(t);
  f.send('onTouchStart', [40, 120]); f.move(42, 124); f.wait(PRESS);
  assert.equal(f.move(42, 124 + DRIFT), true, 'the list is held still under a finger that trembles');
  assert.deepEqual(f.did, []);
  assert.equal(f.move(42, 160), true); f.move(42, 90);
  assert.deepEqual(f.did, ['take 124', 'to 160', 'to 90']);
  assert.equal(f.send('onTouchEnd'), true);
  assert.deepEqual(f.did.slice(3), ['drop']);
  assert.equal(f.opened(), 1);
});

test('carried, and then the browser takes the finger, a second one comes, or the bot goes away: it goes back', (t) => {
  const f = finger(t);
  for (const [why, stop] of [['taken', () => f.press.on.onTouchCancel()], ['a second finger', () => f.send('onTouchStart', [40, 160], [60, 160])], ['gone', () => f.press.end()]]) {
    f.did.length = 0;
    f.send('onTouchStart', [40, 120]); f.wait(PRESS); f.move(40, 160); stop();
    assert.deepEqual(f.did, ['take 120', 'to 160', 'back'], why);
    f.move(40, 200); f.send('onTouchEnd');
    assert.equal(f.did.length, 3, `${why}: and nothing more`);
    assert.equal(f.row.draggable, true, why);
  }
});

test('carried, and then the page is hidden with no word of the finger: it goes back; a page that comes back into sight puts nothing back', (t) => {
  const f = finger(t);
  f.send('onTouchStart', [40, 120]); f.wait(PRESS); f.move(40, 160);
  f.page('visible'); assert.deepEqual(f.did, ['take 120', 'to 160'], 'control');
  f.page('hidden'); assert.deepEqual(f.did, ['take 120', 'to 160', 'back']);
  assert.equal(f.row.draggable, true);
  f.page('visible'); f.move(40, 200); f.send('onTouchEnd'); f.page('hidden');
  assert.equal(f.did.length, 3, 'and nothing more');
  f.send('onTouchStart', [40, 120]); f.wait(PRESS - 1); f.page('hidden'); f.wait(PRESS * 2);
  assert.equal(f.opened(), 1, 'nor does a finger that only rested open anything over a hidden page');
});

test('a scroll the browser has begun is left to it, and the Main Bot is not carried', (t) => {
  const f = finger(t);
  f.send('onTouchStart', [40, 120]); f.wait(PRESS);
  assert.equal(f.move(40, 160, false), false); assert.deepEqual(f.did, []);
  f.press.end(); t.mock.timers.reset();
  const main = finger(t, {}, false);
  main.send('onTouchStart', [40, 120]); main.wait(PRESS); main.move(40, 160); main.send('onTouchEnd');
  assert.equal(main.opened(), 1); assert.deepEqual(main.did, []);
});

test('a tap opens nothing here, and is left to be a tap', (t) => {
  const f = finger(t);
  f.send('onTouchStart', [40, 120]); f.wait(120);
  assert.equal(f.send('onTouchEnd'), false);
  f.wait(PRESS * 2); assert.equal(f.opened(), 0);
});

test('a scroll opens nothing: the finger goes far, the browser takes it, or the list moves under it; a small drift is no scroll', (t) => {
  const f = finger(t), none = (why) => { f.wait(PRESS * 2); assert.equal(f.opened(), 0, why); f.send('onTouchEnd'); };
  f.send('onTouchStart', [40, 120]); assert.equal(f.move(40, 120 - DRIFT - 1), false, 'a scroll is not held back'); none('far');
  f.send('onTouchStart', [40, 120]); f.move(40, 120 - DRIFT - 1); f.move(40, 120); none('far and back');
  f.send('onTouchStart', [40, 120]); f.press.on.onTouchCancel(); none('taken');
  f.send('onTouchStart', [40, 120], [60, 140]); none('two fingers');
  f.send('onTouchStart', [40, 120]); f.press.end(); none('the bot is gone');
  const top = { top: 100 };
  browser();
  const list = longPress(() => assert.fail('the list moved'));
  list.on.onTouchStart({ touches: [{ clientX: 40, clientY: 120 }], currentTarget: { closest: () => null, getBoundingClientRect: () => ({ ...top }) }, preventDefault() {} });
  top.top = 80; f.wait(PRESS);
  f.send('onTouchStart', [40, 120]); f.move(43, 125); f.wait(PRESS);
  assert.equal(f.opened(), 1, 'a small drift');
});

for (const [name, which] of OTHERS) test(`${name}: a finger held is the browser's own business`, (t) => {
  const f = finger(t, which);
  f.send('onTouchStart', [40, 120]);
  assert.equal(f.row.draggable, true);
  f.wait(PRESS * 2); assert.equal(f.opened(), 0);
  assert.equal(f.send('onTouchEnd'), false);
});

// ── The bot it carries ──

const ROWS = [0, 62, 124, 186].map((top) => ({ top, bottom: top + 54 }));

test('it lands before a bot going up, after it going down, once its edge is past that one\'s middle, 35 away; before that nowhere, and past an end at that end', () => {
  for (const [from, by, to] of [[2, 0, -1], [2, -11, -1], [2, -35, -1], [2, -36, 1], [2, -97, 1], [2, -98, 0], [2, -300, 0], [2, 11, -1], [2, 35, -1], [2, 36, 3], [2, 900, 3], [0, 35, -1], [0, 36, 1], [0, 97, 1], [0, 98, 2], [0, -50, -1], [3, 200, -1]])
    assert.equal(landing(ROWS, from, by), to, `bot ${from}, carried ${by}`);
});

/** Four bots in a list that shows `high` of them and starts at the window's top. */
function rail(high = 400) {
  const did = [], ids = ['ada', 'bea', 'cy', 'dan'];
  let frame = null;
  globalThis.requestAnimationFrame = (f) => { frame = f; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  const list = { at: 0, get scrollTop() { return this.at; }, set scrollTop(v) { this.at = Math.max(0, Math.min(Math.max(0, 240 - high), v)); }, getBoundingClientRect: () => ({ top: 0, bottom: high }), querySelectorAll: () => rows };
  const rows = ids.map((bot, i) => ({ dataset: { bot }, style: { transform: '' }, offsetTop: ROWS[i].top, offsetHeight: ROWS[i].bottom - ROWS[i].top, getBoundingClientRect: () => ({ top: ROWS[i].top - list.at, bottom: ROWS[i].bottom - list.at }) }));
  const lift = railLift(() => ({ list, show: (drag) => did.push(drag && `${drag.id} ${drag.over ?? '-'}`), move: (id, to) => did.push(`${id} to ${to}`) }));
  return { did, list, lift, drawn: (i) => rows[i].style.transform, frames: (n) => { for (let i = 1; i <= n; i++) { const f = frame; frame = null; f?.(performance.now() + i * 16); } }, waits: () => !!frame };
}

test('the bot follows the finger, no further than the first and the last place, and moves where it is let go', () => {
  const { did, lift, drawn, waits } = rail();
  lift.take('cy', 150); lift.to(130); assert.equal(drawn(2), 'translateY(-20px)');
  lift.to(100); lift.to(95); assert.equal(drawn(2), 'translateY(-55px)');
  lift.to(-300); assert.equal(drawn(2), 'translateY(-124px)'); lift.to(900); assert.equal(drawn(2), 'translateY(62px)');
  lift.to(100); lift.drop(true);
  assert.equal(drawn(2), ''); assert.equal(waits(), false);
  assert.deepEqual(did, ['cy -', 'cy bea', 'cy ada', 'cy dan', 'cy bea', null, 'cy to bea']);
});

test('a small movement swaps nothing, wherever on the bot the finger rests, and what the line shows is what happens', () => {
  for (const at of [126, 151, 176]) for (const [by, over] of [[-11, null], [-34, null], [-40, 'bea'], [11, null], [34, null], [40, 'dan']]) {
    const { did, lift } = rail();
    lift.take('cy', at); lift.to(at + by); lift.drop(true);
    assert.deepEqual(did, over ? ['cy -', `cy ${over}`, null, `cy to ${over}`] : ['cy -', null], `finger at ${at}, moved ${by}`);
  }
});

test('let go on its own place, or put back, it moves nowhere', () => {
  for (const [y, stays] of [[155, true], [40, false]]) {
    const { did, lift, drawn } = rail();
    lift.take('cy', 150); lift.to(y); lift.drop(stays); lift.drop(true);
    assert.equal(did.filter((d) => d?.includes(' to ')).length, 0); assert.equal(did.at(-1), null); assert.equal(drawn(2), '');
  }
});

test('near the foot of a list longer than its room the list scrolls to its end and no further, and the bot stays under the finger', () => {
  const { did, list, lift, drawn, frames } = rail(180);
  lift.take('ada', 27); lift.to(100); frames(20); assert.equal(list.at, 0, 'in the middle it stands still');
  lift.to(170); frames(60);
  assert.equal(list.at, 60); assert.equal(drawn(0), 'translateY(186px)');
  lift.drop(true); assert.equal(did.at(-1), 'ada to dan');
});

// ── Voice chat ──

const said = (which) => {
  const got = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  browser({ ...which, speechSynthesis: { speak: (u) => got.push(u.text), cancel: () => got.push('cancel') } });
  firstSound();
  return got;
};

test('an iPhone: speech is started with no words, and nothing is left standing in the queue', () => assert.deepEqual(said(), ['', 'cancel']));
for (const [name, which] of OTHERS) test(`${name}: nothing is spoken`, () => assert.deepEqual(said(which), []));
test('an iPhone that cannot speak: no fault', () => { browser(); firstSound(); });
test('it is started inside the press, before anything is waited for', () => {
  const page = readFileSync(new URL('routes/index.tsx', app), 'utf8');
  assert.match(page, /const toggleVoiceChat = \(\) => \{\s*if \(voiceChat\) hush\(\)\s*else firstSound\(\)/);
});
