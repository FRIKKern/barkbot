// The look-only recipe for A1's size wording (scripts/oracle/recipes.mjs file-sizes), run on a stand-in page: no
// oracle, no browser. It puts two text files of exact sizes into the composer's file input and stops there: no key
// is pressed and nothing is typed, so nothing can be sent. Like every recipe that touches the composer it refuses
// in any bot but the throwaway one (O1), before it attaches anything.
import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.ORACLE_ATTACH_MS = '0';
process.env.ORACLE_PAUSE_MS = '0';
const { RECIPES, LOOK_KEYS, run, sized } = await import('./oracle/recipes.mjs');

// A stand-in for a DevTools page: it answers the recipe's page.evaluate calls in order and logs every command.
function standIn(bot) {
  const log = { sent: [], attached: null };
  return {
    log,
    async send(method, params) { log.sent.push({ method, params }); return {}; },
    async evaluate(fn, arg) {
      const src = String(fn);
      if (src.includes('main header [role=heading]')) return bot;
      if (src.includes('input[type=file]')) { log.attached = arg.map((m) => ({ name: m.name, type: m.type, bytes: Buffer.from(m.b64, 'base64').length })); return 'ok'; }
      if (src.includes('box.focus()')) return true;
      if (src.includes('.innerText.trim() === t')) return false; // the Prompt box is empty
      throw new Error(`the recipe asked the page something new: ${src.slice(0, 80)}`);
    },
  };
}

test('file-sizes sends nothing and is held', () => {
  assert.equal(RECIPES['file-sizes'].sends, false);
  assert.equal(RECIPES['file-sizes'].kind, 'hold');
  assert.equal(RECIPES['file-sizes'].text, undefined, 'a held recipe types nothing');
});

test('a sized file is exactly its bytes', () => {
  for (const n of [1, 17, 18, 19, 2_600, 1_300_000]) assert.equal(Buffer.byteLength(sized(n)), n);
});

test('in the Oracle bot: two text files of 2,600 and 1,300,000 bytes wait in the composer, and no key is pressed', async () => {
  const page = standIn('Oracle');
  await run(page, 'file-sizes');
  assert.deepEqual(page.log.attached, [
    { name: 'oracle-kb.txt', type: 'text/plain', bytes: 2_600 },
    { name: 'oracle-mb.txt', type: 'text/plain', bytes: 1_300_000 },
  ]);
  assert.deepEqual(page.log.sent.map((s) => s.method), [], 'no key, no text: nothing can be sent');
});

test('in any other bot it refuses before attaching anything', async () => {
  const page = standIn('Grookie');
  await assert.rejects(run(page, 'file-sizes'), /refusing.*"Grookie".*O1/);
  assert.equal(page.log.attached, null);
  assert.deepEqual(page.log.sent, []);
});

test('control: the file recipe held the old way still types its words, and sent presses Enter', async () => {
  const held = standIn('Oracle');
  process.env.ORACLE_HOLD = '1';
  try { await run(held, 'file'); } finally { delete process.env.ORACLE_HOLD; }
  assert.deepEqual(held.log.sent.map((s) => s.method), ['Input.insertText']);
  const sent = standIn('Oracle');
  await run(sent, 'file');
  assert.deepEqual(sent.log.sent.map((s) => s.params.key ?? s.method), ['Input.insertText', 'Enter', 'Enter']);
});

// The three look-only recipes for the owner card's other looks (F5 top-bar-hover, A2 viewer-arrows, F4 computer-card),
// on a stand-in page as above: no oracle, no browser. Each answers the recipe's page.evaluate calls by the in-page
// function's name and logs every command the recipe sends to the page.
const LOOKS = ['top-bar-hover', 'viewer-arrows', 'computer-card'];
function lookPage(bot, answers) {
  const log = { sent: [], asked: [] };
  return {
    log,
    async send(method, params) { log.sent.push({ method, params }); return {}; },
    async evaluate(fn, ...args) {
      const src = String(fn);
      if (src.includes('main header [role=heading]')) return bot;
      const name = src.match(/^function (\w+)/)?.[1];
      log.asked.push(name);
      if (!name || !(name in answers)) throw new Error(`the recipe asked the page something new: ${src.slice(0, 80)}`);
      return answers[name](...args);
    },
  };
}
const keysOf = (log) => log.sent.filter((s) => s.method === 'Input.dispatchKeyEvent').map((s) => s.params.key);
// Nothing a look sends to the page could send a message: no Enter, no typed text, no click by pointer.
function sentNothing(log) {
  assert.ok(!log.sent.some((s) => s.method === 'Input.insertText'), 'no text typed');
  assert.ok(!keysOf(log).includes('Enter'), 'Enter never pressed');
  assert.ok(!log.sent.some((s) => s.method === 'Input.dispatchMouseEvent' && s.params.type !== 'mouseMoved'), 'the pointer only moves');
}

test('the looks send nothing, type nothing, and each has a fixed time', () => {
  for (const name of LOOKS) {
    const r = RECIPES[name];
    assert.equal(r.sends, false, name);
    assert.equal(r.look, true, name);
    assert.equal(r.text, undefined, `${name} types nothing`);
    assert.ok(Number.isFinite(r.maxMs) && r.maxMs > 0 && r.maxMs <= 30_000, `${name} stops after a fixed time`);
  }
  assert.deepEqual(Object.keys(LOOK_KEYS).sort(), ['ArrowLeft', 'ArrowRight', 'Escape'], 'Enter is not a key a look may press');
  for (const k of RECIPES['viewer-arrows'].keys) assert.ok(['ArrowLeft', 'ArrowRight'].includes(k));
});

test('in any other bot every look refuses before it touches the page', async () => {
  for (const name of LOOKS) {
    const page = lookPage('Grookie', {});
    await assert.rejects(run(page, name), /refusing to look.*"Grookie".*O1/, name);
    assert.deepEqual(page.log.sent, [], name);
    assert.deepEqual(page.log.asked, [], name);
  }
});

// The top bar: two rail points, then three in the top bar; the second top-bar point is a button and is skipped.
// A control shows while the pointer rests at x = appearAt (null: never).
function scanPage(appearAt) {
  let x = null;
  const page = lookPage('Oracle', {
    topBarPoints: () => [[12, 22], [28, 22], [96, 30], [120, 30], [144, 30]],
    restIsSafe: (px) => px !== 120,
    topControls: () => ['Grookie, Main Bot', 'Oracle', 'Share', ...(x !== null && x === appearAt ? ['Toggle sidebar'] : [])],
  });
  const send = page.send;
  page.send = async (method, params) => { if (method === 'Input.dispatchMouseEvent') x = params.x; return send.call(page, method, params); };
  return page;
}

test('top-bar-hover: rests on the safe points in order and stops where a control appears, pointer left there', async () => {
  const page = scanPage(96);
  const got = await run(page, 'top-bar-hover');
  const moves = page.log.sent.filter((s) => s.method === 'Input.dispatchMouseEvent').map((s) => [s.params.x, s.params.y]);
  assert.deepEqual(moves, [[12, 22], [28, 22], [96, 30]]);
  assert.deepEqual(got, { at: [96, 30], shown: ['Toggle sidebar'], rested: 3 });
  assert.deepEqual(keysOf(page.log), [], 'no key');
  sentNothing(page.log);
});

test('top-bar-hover: when nothing appears it rests on every safe point once, never on a control, and ends', async () => {
  const page = scanPage(null);
  const got = await run(page, 'top-bar-hover');
  const xs = page.log.sent.filter((s) => s.method === 'Input.dispatchMouseEvent').map((s) => s.params.x);
  assert.deepEqual(xs, [12, 28, 96, 144], 'the button at 120 is skipped');
  assert.deepEqual(got, { at: null, shown: [], rested: 4 });
  sentNothing(page.log);
});

// The viewer: opens at "Media 1 of 5"; each ArrowRight moves on, ArrowLeft back, and it stops at the ends.
function viewerPage({ opens = true, closesAfter = Infinity, stuck = false } = {}) {
  let open = false, at = 1, keys = 0;
  const page = lookPage('Oracle', {
    openFirstPicture: (label) => { assert.equal(label, 'Open image full screen'); open = opens; return 'ok'; },
    viewerReady: () => (open ? { open: true, stuck, place: `Media ${at} of 5`, left: null } : { open: false }),
  });
  const send = page.send;
  page.send = async (method, params) => {
    if (method === 'Input.dispatchKeyEvent' && params.type === 'rawKeyDown') {
      if (params.key === 'ArrowRight') at = Math.min(5, at + 1);
      if (params.key === 'ArrowLeft') at = Math.max(1, at - 1);
      if (params.key === 'Escape') open = false;
      if (++keys >= closesAfter) open = false;
    }
    return send.call(page, method, params);
  };
  return page;
}

test('viewer-arrows: opens the viewer, presses only the fixed arrow keys, reads each place, and closes with Escape', async () => {
  const page = viewerPage();
  const got = await run(page, 'viewer-arrows');
  const downs = page.log.sent.filter((s) => s.method === 'Input.dispatchKeyEvent' && s.params.type === 'rawKeyDown').map((s) => s.params.key);
  assert.deepEqual(downs, [...RECIPES['viewer-arrows'].keys, 'Escape']);
  assert.deepEqual(got.places, ['Media 1 of 5', 'Media 1 of 5', 'Media 2 of 5', 'Media 3 of 5', 'Media 4 of 5', 'Media 5 of 5', 'Media 5 of 5', 'Media 4 of 5']);
  assert.ok(!page.log.sent.some((s) => s.method === 'Input.dispatchMouseEvent'), 'the opener is pressed in the page, the pointer never moves');
  sentNothing(page.log);
});

test('viewer-arrows: a viewer that never opens stops it in its fixed tries, with no key pressed', async () => {
  const page = viewerPage({ opens: false });
  await assert.rejects(run(page, 'viewer-arrows'), /did not open.*no key pressed/);
  assert.deepEqual(keysOf(page.log), []);
});

test('viewer-arrows: a viewer that closes mid-way stops it there; Escape is not pressed outside the viewer', async () => {
  const page = viewerPage({ closesAfter: 2 });
  await assert.rejects(run(page, 'viewer-arrows'), /viewer closed before ArrowRight/);
  assert.deepEqual(keysOf(page.log).filter((_, i) => i % 2 === 0), ['ArrowLeft', 'ArrowRight']);
  assert.ok(!keysOf(page.log).includes('Escape'));
});

test('viewer-arrows: focus held in a field stops it before the first key', async () => {
  const page = viewerPage({ stuck: true });
  await assert.rejects(run(page, 'viewer-arrows'), /focus stays in a field/);
  assert.deepEqual(keysOf(page.log), []);
});

test('computer-card: reads the card and does nothing else; with no card on screen it refuses', async () => {
  const page = lookPage('Oracle', { computerStatus: () => ({ card: true, status: 'Asleep' }) });
  assert.deepEqual(await run(page, 'computer-card'), { card: true, status: 'Asleep' });
  assert.deepEqual(page.log.sent.map((s) => s.method), ['Page.bringToFront'], 'no key, no pointer, no text');
  const none = lookPage('Oracle', { computerStatus: () => ({ card: false }) });
  await assert.rejects(run(none, 'computer-card'), /not on screen/);
});

test('a look past its fixed time stops at the next step', async () => {
  const r = RECIPES['viewer-arrows'];
  const was = r.maxMs;
  r.maxMs = 1;
  try {
    const page = viewerPage();
    const slow = page.evaluate;
    page.evaluate = async (...a) => { await new Promise((ok) => setTimeout(ok, 5)); return slow.apply(page, a); };
    await assert.rejects(run(page, 'viewer-arrows'), /stopped after its fixed/);
    assert.deepEqual(keysOf(page.log), []);
  } finally { r.maxMs = was; }
});
