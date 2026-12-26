// The rule touch-copy (lib/touch-copy.mjs) on a machine with no mouse: contrast and size are measured all the same, and the missing
// mouse is still a red that says it is the machine. The rule's own code against a made-up page; no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { touchCopy } from './lib/touch-copy.mjs';

const INK = { dark: 'rgb(245, 245, 245)', light: 'rgb(17, 17, 17)' }, GROUND = { dark: 'rgb(30, 30, 30)', light: 'rgb(255, 255, 255)' };
const SIZE = 'at 390 px Copy is at least 24 by 24 and stands above the code';
const SEEN = 'at 390 px on touch, Copy is visible and hittable above the long code line, which still scrolls sideways';
const CONTROL = "control: with a mouse and no hover, a code block's Copy is at opacity 0";
const ratio = (theme) => `in ${theme} mode Copy and its feedback reach 4.5:1, and its border reaches 3:1 against the toolbar`;
const ALL = [CONTROL, SIZE, ratio('dark'), ratio('light'), SEEN];

/** `mouse`: the machine has one. `touches`: touch emulation works. `rest`: Copy's opacity at rest with a mouse. `edge`: its border in light. */
async function run({ mouse = true, touches = true, hovered = false, rest = '0', edge = INK.light, high = 24, reply = true } = {}) {
  let touch = false, width = 1040, theme = null;
  const none = () => touch || !mouse, now = () => theme ?? 'dark';
  const rect = (y, h) => ({ x: 20, y, left: 20, top: y, right: 80, bottom: y + h, width: 60, height: h });
  const toolbar = {}, status = {}, pre = { scrollWidth: 900, clientWidth: 300, getBoundingClientRect: () => rect(140, 60) };
  const box = { querySelector: (s) => ({ pre, '.code-status': status })[s], matches: () => hovered, scrollIntoView() {} };
  const button = { closest: (s) => ({ '.code-box': box, '.code-toolbar': toolbar })[s], getBoundingClientRect: () => rect(100, high), contains: (x) => x === button };
  const style = (el) => el === button
    ? { opacity: none() ? '1' : rest, color: INK[now()], backgroundColor: 'rgba(0, 0, 0, 0)', borderTopStyle: 'solid', borderTopWidth: '1px', borderTopColor: now() === 'light' ? edge : INK.dark }
    : { color: INK[now()], backgroundColor: GROUND[now()] };
  const names = {
    document: {
      querySelector: (s) => (!reply ? null : s === '.code-box' ? box : button), elementFromPoint: () => button, activeElement: null,
      documentElement: { getAttribute: () => theme, setAttribute: (_, t) => { theme = t; }, removeAttribute: () => { theme = null; } },
    },
    getComputedStyle: style, matchMedia: (q) => { assert.equal(q, '(hover: none)'); return { matches: none() }; }, innerHeight: 800,
  };
  // As in the browser: each function runs from its source, with the page's names and nothing of the rule's own.
  const ev = async (f, ...args) => new Function(...Object.keys(names), 'innerWidth', `return (${f})`)(...Object.values(names), width)(...args);
  const page = { send: async (method, p) => {
    if (method === 'Emulation.setTouchEmulationEnabled') touch = p.enabled && touches;
    if (method === 'Emulation.setDeviceMetricsOverride') width = p.width;
    if (method === 'Emulation.clearDeviceMetricsOverride') width = 1040;
  } };
  const checked = [], reds = [], stub = {};
  let stopped = null;
  try {
    await touchCopy({ ev, page, stub, base: '', open: async () => {}, wait: async () => {}, until: async (ok) => { if (!await ok()) throw new Error('late'); },
      check: (rule, ok) => { checked.push(rule); if (!ok) reds.push(rule); },
      precondition: (what, ok) => { if (!ok) throw Object.assign(new Error(what), { unmet: true }); } });
  } catch (e) { if (!e.unmet) throw e; stopped = e.message; }
  assert.deepEqual({ touch, width, theme, rows: stub.rows }, { touch: false, width: 1040, theme: null, rows: [] }, 'the page is put back');
  return { checked, reds, stopped };
}

test('control: with a mouse all five are measured, and hold', async () => {
  assert.deepEqual(await run(), { checked: ALL, reds: [], stopped: null });
});

test('with no mouse, contrast in both themes, the size and the finger are measured, and the missing mouse is a red that names the machine', async () => {
  const { checked, reds, stopped } = await run({ mouse: false });
  assert.deepEqual({ checked, reds }, { checked: ALL.slice(1), reds: [] });
  assert.match(stopped, /^this machine has no mouse: .*the machine, not the app/);
});

test("with no mouse, a light edge too faint on Copy is seen (the soft one of 15% ink that was missed), and so is a target too low", async () => {
  assert.deepEqual((await run({ mouse: false, edge: 'rgba(17, 17, 17, 0.15)' })).reds, [ratio('light')]);
  assert.deepEqual((await run({ mouse: false, high: 23 })).reds, [SIZE, SEEN]);
});

test('where touch cannot be emulated either, contrast and size are still measured first', async () => {
  const { checked, reds, stopped } = await run({ touches: false });
  assert.deepEqual({ checked, reds }, { checked: ALL.slice(0, 4), reds: [] });
  assert.match(stopped, /^hover: none is emulated/);
});

test('with a mouse, a Copy that shows at rest is a red, and something hovering the block stops the rule', async () => {
  assert.deepEqual(await run({ rest: '1' }), { checked: ALL, reds: [CONTROL], stopped: null });
  const { checked, stopped } = await run({ hovered: true });
  assert.deepEqual(checked, ALL.slice(1, 4));
  assert.match(stopped, /nothing hovers the block/);
});

test('with no reply on the page nothing is measured, and the rule stops', async () => {
  assert.deepEqual(await run({ reply: false }), { checked: [], reds: [], stopped: 'the live page shows the stored reply with a code block' });
});
