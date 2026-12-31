// scripts/lib/left-dialog.mjs: a dialog a rule leaves in the way of the next page is named and answered, and only then.
// A page in Node stands in for Chrome: its Page.navigate waits, as Chrome's does, until a dialog that is up is answered.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { path } from './lib/data.mjs';
import { leftDialogs } from './lib/left-dialog.mjs';

function chrome({ asks = false } = {}) {
  const heard = [], sent = [];
  let enabled = false, answer = null;
  const open = () => { if (enabled) for (const f of heard) f({ type: 'beforeunload', message: '', url: 'http://localhost/?bot=ada' }); };
  return {
    sent, open,
    on: (method, f) => { assert.equal(method, 'Page.javascriptDialogOpening'); heard.push(f); },
    send: async (method, params) => {
      sent.push(method);
      if (method === 'Page.enable') enabled = true;
      if (method === 'Page.handleJavaScriptDialog') { assert.deepEqual(params, { accept: true }); if (!answer) throw new Error('No dialog is showing'); answer(); }
      if (method === 'Page.navigate' && asks) { await new Promise((ok) => { answer = ok; open(); }); asks = false; }
      return { frameId: 'F' };
    },
  };
}
const within = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('hung')), 500))]);

test('control: without it, a page that asks before it is left hangs the next one', async () => {
  const page = chrome({ asks: true });
  await assert.rejects(within(page.send('Page.navigate')), /hung/);
});

test('a dialog in the way is said once, by the rule that had the page, and the next page opens', async () => {
  const page = chrome({ asks: true }), said = [];
  const leave = leftDialogs(page, { owner: () => 'bot-description', fault: (words) => said.push(words) });
  assert.deepEqual(await within(leave(() => page.send('Page.navigate'))), { frameId: 'F' });
  assert.deepEqual(said, ['bot-description leaves a beforeunload dialog in the way of the next page: http://localhost/?bot=ada']);
  await within(leave(() => page.send('Page.navigate')));
  assert.equal(said.length, 1);
});

test('a rule that leaves while a message is on its way says so: the question is answered, and is no fault; the next one is', async () => {
  const said = [], fault = (words) => said.push(words);
  const page = chrome({ asks: true }), leave = leftDialogs(page, { owner: () => 'keep-words', fault });
  assert.deepEqual(await within(leave(() => page.send('Page.navigate'), { asks: true })), { frameId: 'F' });
  assert.deepEqual(said, []);
  assert.ok(page.sent.includes('Page.handleJavaScriptDialog'));
  const later = chrome({ asks: true }), again = leftDialogs(later, { owner: () => 'keep-words', fault });
  await again(async () => {}, { asks: true });
  await within(again(() => later.send('Page.navigate')));
  assert.equal(said.length, 1);
});

test('nothing in the way: nothing said, nothing answered; and a dialog a rule opens itself is left to it', async () => {
  const page = chrome(), said = [];
  const leave = leftDialogs(page, { owner: () => 'any', fault: (words) => said.push(words) });
  await leave(() => page.send('Page.navigate'));
  page.open();
  assert.deepEqual([said, page.sent], [[], ['Page.enable', 'Page.navigate']]);
});

test('after a page that fails to open, a rule\'s own dialog is still its own', async () => {
  const page = chrome(), said = [];
  const leave = leftDialogs(page, { owner: () => null, fault: (words) => said.push(words) });
  await assert.rejects(leave(async () => { throw new Error('refused'); }), /refused/);
  page.open();
  assert.deepEqual(said, []);
});

test('behaviour.mjs opens and reloads every page through it, and counts one left as a red', () => {
  const src = readFileSync(path('scripts', 'behaviour.mjs'), 'utf8');
  assert.match(src, /await leave\(\(\) => page\.send\('Page\.navigate', \{ url \}\)\.then\(\(answer\) => \{ went = answer; \}\)\);/);
  assert.match(src, /await leave\(async \(\) => \{ await page\.send\('Page\.reload', \{\}\); .*hydrated\('the reload'\); \}, \{ asks \}\);/);
  assert.equal([...src.matchAll(/(?<!leave\((?:\(\) => |async \(\) => \{ await ))page\.send\('Page\.(?:navigate|reload)'/g)].length, 0, 'none goes round it');
  assert.match(src, /fault: \(words\) => \{ failed\+\+;/);
  // Nor do the rule files. bot-description.mjs and keep-words.mjs leave their own page at their end, and answer for themselves there.
  for (const f of readdirSync(path('scripts', 'lib')).filter((x) => x.endsWith('.mjs') && !['bot-description.mjs', 'keep-words.mjs'].includes(x))) assert.doesNotMatch(readFileSync(path('scripts', 'lib', f), 'utf8'), /(?<!leave\(\(\) => )page\.send\('Page\.(?:navigate|reload)'/, `${f} opens a page itself: use leave`);
});
