// The key of a message that may have gone outlives its page (useConversation.ts, kept in this browser): after a reload the
// same words go under it, so they run once; and once any tab has its sure answer, no tab uses it for a new message.
// Node only: the real hook with a stand-in React; each `page` is the module anew over the same storage.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { test } from 'node:test';

const stubs = {
  react: 'export const useState = (v) => [v, () => {}], useRef = (v) => ({current: v}), useCallback = (f) => f, useEffect = () => {}',
  './api': 'export const answerApproval = () => { throw Error("unexpected API call") }; export const answerQuestion = answerApproval, sendMessage = answerApproval, uploadAttachment = answerApproval',
};
registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(stubs, name)) return next('data:text/javascript,' + encodeURIComponent(stubs[name]), context);
    if (context.parentURL?.includes('/app/src/') && name.startsWith('./') && !name.endsWith('.ts')) return next(name + '.ts', context);
    return next(name, context);
  },
  load(url, context, next) {
    if (!url.includes('/chat/useConversation.ts')) return next(url, context);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(url.split('?')[0]), 'utf8').replaceAll('import.meta.env.DEV', 'false')) };
  },
});
class Storage { setItem(k, v) { this[k] = String(v); } getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; } removeItem(k) { delete this[k]; } }
globalThis.window = { localStorage: new Storage() };
let n = 0;
const page = async (transport) => { const m = await import(`../app/src/chat/useConversation.ts?page=${++n}`); return { ...m, send: m.useConversation('session', transport, null).send }; };

// Barkpark, as far as a key goes: a request under a known key answers as before and runs nothing.
function barkpark() {
  const b = { keys: [], ran: [], stored: 0, answer: 'lost', held: null };
  const seen = new Set();
  b.transport = {
    events: () => '/events',
    upload: async () => ({ id: `file-${++b.stored}`, media_type: 'text/plain', byte_size: 3 }),
    send: async (_id, content, refs, key) => {
      b.keys.push(key);
      const replay = seen.has(key);
      if (!replay) { seen.add(key); b.ran.push([content, JSON.stringify(refs ?? null)]); }
      if (b.answer === 'lost') return { unsure: 'no answer', again: 'safe', key };
      if (b.answer === 'late' && !replay) await new Promise((ok) => (b.held = ok));
      return { accepted: true, key, replay };
    },
  };
  return b;
}
const NOTE = [{ data: 'bm90ZQ==', name: 'note.txt', file: true }];

test('words that may have gone, sent again after a reload, run once, also with a file', async () => {
  const b = barkpark();
  await (await page(b.transport)).send('did this go', NOTE);
  b.answer = 'yes';
  assert.equal(await (await page(b.transport)).send('did this go', NOTE), null);
  assert.deepEqual(b.ran, [['did this go', '[{"id":"file-1","name":"note.txt"}]']]);
  assert.equal(new Set(b.keys).size, 1);
});

test('the same words sent again while the first is still out, and the first arrives late: they run once', async () => {
  const b = barkpark(); b.answer = 'late';
  const one = (await page(b.transport)).send('late one');
  await new Promise((r) => setImmediate(r));
  assert.equal(await (await page(b.transport)).send('late one'), null);
  b.held(); assert.equal(await one, null);
  assert.equal(b.ran.length, 1);
});

test('answered for sure in another tab, the key is spent here too: the same words later are a new message, and it runs', async () => {
  const b = barkpark();
  const one = await page(b.transport);
  await one.send('ok');
  const two = await page(b.transport);
  b.answer = 'yes';
  await two.send('ok');
  assert.equal(b.ran.length, 1);
  await one.send('ok');
  assert.equal(b.ran.length, 2, 'the new one was not taken for the old one');
  assert.deepEqual(Object.keys(window.localStorage).filter((k) => k.startsWith('barkbot.key.')), []);
});

test('its own row seen in the conversation: the key is spent', async () => {
  const b = barkpark();
  const one = await page(b.transport);
  await one.send('seen');
  one.spent('session', 'seen');
  b.answer = 'yes';
  await one.send('seen');
  assert.equal(new Set(b.keys).size, 2);
});
