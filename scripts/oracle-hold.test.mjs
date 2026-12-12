// The look-only recipe for A1's size wording (scripts/oracle/recipes.mjs file-sizes), run on a stand-in page: no
// oracle, no browser. It puts two text files of exact sizes into the composer's file input and stops there: no key
// is pressed and nothing is typed, so nothing can be sent. Like every recipe that touches the composer it refuses
// in any bot but the throwaway one (O1), before it attaches anything.
import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.ORACLE_ATTACH_MS = '0';
const { RECIPES, run, sized } = await import('./oracle/recipes.mjs');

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
