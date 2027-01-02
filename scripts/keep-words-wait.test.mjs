// A wait for a message that runs out says what the page showed (scripts/lib/keep-words.mjs onItsWay). No browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hands } from './lib/keep-words.mjs';
import { keepWordsFocus } from './lib/keep-words-focus.mjs';

/** The rule's hands over a made-up page: `.prompt` holds the words and has the focus, one quiet line stands, one bubble is going. */
function rule(t, { comes, viewer = null }) {
  const said = [];
  t.mock.method(console, 'log', (line) => said.push(line));
  const box = { innerText: 'my words', matches: (s) => s === '.prompt', focus() {} };
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.document = {
    readyState: 'complete', activeElement: box,
    querySelector: (s) => (s === '.prompt' ? box : s === '.composer-quiet' ? { textContent: 'a quiet line' } : s === '[role=dialog].viewer' ? viewer : null),
    querySelectorAll: (s) => (s === '.bubble[data-sending]' ? [{}] : []),
  };
  t.after(() => (before ? Object.defineProperty(globalThis, 'document', before) : delete globalThis.document));
  const stub = { heldSends: [], sent: [], keyed: [{ content: 'an older one' }], askedAt: Date.now() - 9000, openCalls: () => ['GET /*', 'POST /_serverFn/*'], rowsBy: new Map() };
  const until = async (f, ms, what) => { if (comes) stub.heldSends.push(() => {}); if (!(await f())) throw new Error(`timed out waiting for ${what}`); };
  return { said, stub, given: { stub, until, ev: async (f, ...a) => f(...a), page: { send: async () => {}, on() {} }, open: async () => {}, reload: async () => {}, wait: async () => {}, base: '' } };
}

test('a wait that runs out prints the box, the quiet line, the send and what the stand-in got', async (t) => {
  const { said, given } = rule(t, { comes: false });
  assert.equal(await hands(given).onItsWay(0), false);
  assert.equal(said.length, 1);
  assert.match(said[0], /^  ! the wait for a message ran out: /);
  const seen = JSON.parse(said[0].slice(said[0].indexOf('{')));
  assert.match(seen.standIn.lastAgo, /^9\.\d s$/, 'longer ago than the wait: not this message');
  delete seen.standIn.lastAgo;
  assert.deepEqual(seen, {
    in: 'the page', box: 'my words', quiet: 'a quiet line', refused: null, over: null, sending: 1, focus: 'Prompt', ready: 'complete',
    pageCalls: ['GET /*', 'POST /_serverFn/*'], standIn: { asked: 1, last: 'an older one', held: 0, taken: 0 },
  });
});

test('with a picture open it reads the box and the lines of the viewer, not those of the page behind it', async (t) => {
  const inside = { '.prompt': { innerText: 'about the picture' }, '.composer-quiet': null, '.composer-refused': { textContent: 'a line in the viewer' } };
  const { said, given } = rule(t, { comes: false, viewer: { querySelector: (s) => inside[s] ?? null } });
  await hands(given).onItsWay(0);
  const seen = JSON.parse(said[0].slice(said[0].indexOf('{')));
  assert.deepEqual([seen.in, seen.box, seen.quiet, seen.refused], ['the picture viewer', 'about the picture', null, 'a line in the viewer']);
});

test('a message that comes prints nothing', async (t) => {
  const { said, given } = rule(t, { comes: true });
  assert.equal(await hands(given).onItsWay(0), true);
  assert.deepEqual(said, []);
});

test('a page that cannot be read is said, and the wait is still a no', async (t) => {
  const { said, given } = rule(t, { comes: false });
  given.ev = async () => { throw new Error('the page is gone'); };
  assert.equal(await hands(given).onItsWay(0), false);
  assert.match(said[0], /"unread":"the page is gone"/);
});

test('the focus rule still stops when the message does not come, and says what the page showed', async (t) => {
  const { said, given } = rule(t, { comes: false });
  Object.defineProperty(globalThis, 'location', { value: { search: '' }, configurable: true });
  t.after(() => delete globalThis.location);
  const bot = (name) => ({ name, id: name, session: name });
  const until = given.until;
  given.until = async (f, ms, what) => { if (what === 'the message on its way') return until(f, ms, what); };
  given.ev = async (f, ...a) => { const s = String(f); return s.includes('data-sending') ? f(...a) : s.includes('navigator.platform') ? true : undefined; };
  await assert.rejects(keepWordsFocus({ ...given, check: () => assert.fail('nothing to check'), precondition: () => {}, key: async () => {}, windowFocus: async () => {}, first: bot('Ada'), second: bot('Bea') }), /timed out waiting for the message on its way/);
  assert.equal(said.filter((l) => l.startsWith('  ! the wait for a message ran out')).length, 1);
});
