// Create new Bot's half-made bot survives a reload (app/src/chat/new-bot-draft.ts). Before, the name,
// looks and words lived in a module variable only, so a reload opened the dialog empty. Each
// "page" here is a fresh import of the module over one shared localStorage, so a reload, and a second
// tab, are a second import. Node only: no browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const source = new URL('../app/src/', import.meta.url).href;
// The app's own imports leave out .ts, as vite reads them.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});

const MODULE = new URL('../app/src/chat/new-bot-draft.ts', import.meta.url).href;
let pages = 0;
const page = () => import(`${MODULE}?page=${++pages}`);

// The browser's storage: one per test, shared by every page opened in it.
function browser({ blocked = false } = {}) {
  const data = new Map();
  const no = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
  globalThis.window = {
    localStorage: blocked
      ? { getItem: no, setItem: no, removeItem: no }
      : { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) },
  };
  return data;
}

const ROBO = { name: 'Robo', shape: 'star', colour: 'Red', first: 'Say hi to the team' };
const live = { live: true };

test('a reload opens Create new Bot on the name and looks typed before it, with its words', async () => {
  const data = browser();
  const before = await page();
  assert.equal(before.openDraft(true), before.BLANK, 'a fresh browser opens blank');
  before.keepDraft({ name: 'Robo', shape: 'star', colour: 'Red' }, live);
  before.keepDraft({ first: 'Say hi to the team' }, live);
  assert.ok(data.has(before.NEW_BOT_KEY), 'kept in the browser under its key');
  assert.ok(before.NEW_BOT_KEY.startsWith('barkbot.draft.'), 'beside Prompt\'s unsent words, so a check that clears those clears this too');
  const after = await page();
  assert.deepEqual(after.openDraft(true), ROBO);
});

test('a gate scene neither keeps nor reads the browser copy', async () => {
  const data = browser();
  const scene = await page();
  scene.keepDraft({ name: 'Ghost' }, { live: false });
  assert.equal(data.size, 0, 'a scene writes nothing');
  const livePage = await page();
  livePage.keepDraft(ROBO, live);
  const nextScene = await page();
  assert.equal(nextScene.openDraft(false), nextScene.BLANK, 'a capture never shows words typed on the live page');
});

test('a tab left open keeps its own half-made bot over one typed later in another tab', async () => {
  browser();
  const old = await page();
  old.keepDraft(ROBO, live);
  const other = await page();
  other.keepDraft({ name: 'Pip', first: 'hello' }, live);
  assert.deepEqual(old.openDraft(true), ROBO);
  // The reload reads the newest one typed.
  const reloaded = await page();
  assert.equal(reloaded.openDraft(true).name, 'Pip');
});

test('a Create that lands forgets the kept draft only if it is the bot just made', async () => {
  const data = browser();
  const a = await page();
  a.keepDraft(ROBO, live);
  const b = await page();
  b.keepDraft({ name: 'Pip', first: 'hello' }, live);
  a.madeDraft();
  assert.equal(a.openDraft(true).name, 'Pip', 'the other tab\'s newer draft stays in the browser');
  assert.ok(data.has(a.NEW_BOT_KEY));
  b.madeDraft();
  assert.ok(!data.has(b.NEW_BOT_KEY), 'made: nothing is left to come back');
  const reloaded = await page();
  assert.equal(reloaded.openDraft(true), reloaded.BLANK);
});

test('a Create with no answer keeps only the words in the browser, so a reload never offers to make that bot twice', async () => {
  const data = browser();
  const p = await page();
  p.keepDraft(ROBO, live);
  p.doubtDraft();
  const left = { ...p.BLANK, first: ROBO.first };
  assert.deepEqual(JSON.parse(data.get(p.NEW_BOT_KEY)), left);
  p.keepDraft({ name: 'Robot' }, { live: true, unsure: true });
  assert.deepEqual(JSON.parse(data.get(p.NEW_BOT_KEY)), left, 'an unsure dialog keeps no name in the browser');
  assert.equal(p.openDraft(true).name, 'Robot', 'the page still holds it, as before');
  const reloaded = await page();
  assert.deepEqual(reloaded.openDraft(true), left);
  assert.ok(reloaded.wordsOnly(left) && !reloaded.wordsOnly(ROBO) && !reloaded.wordsOnly(reloaded.BLANK));
  // It was made after all (a second Create finished it): the words went with it.
  p.madeDraft();
  assert.ok(!data.has(p.NEW_BOT_KEY));
  // With no words nothing is kept.
  const q = await page();
  q.keepDraft({ ...ROBO, first: '' }, live);
  q.doubtDraft();
  assert.ok(!data.has(q.NEW_BOT_KEY));
});

test('a reload while a Create is in flight never offers that bot again; a Create that is refused keeps it again', async () => {
  const data = browser();
  const p = await page();
  p.keepDraft(ROBO, live);
  // Create pressed: sent, no answer yet (the bot may be made). Typing on while it reads Creating… keeps no name.
  p.doubtDraft();
  p.keepDraft({ name: 'Rob' }, { live: true, unsure: true });
  const reloaded = await page();
  assert.deepEqual(reloaded.openDraft(true), { ...reloaded.BLANK, first: ROBO.first }, 'a reload mid-Create opens with no name, the words kept');
  // Barkpark says it was not made: kept again, as typed since.
  p.keepDraft({}, live);
  assert.deepEqual(JSON.parse(data.get(p.NEW_BOT_KEY)), { ...ROBO, name: 'Rob' });
});

test('Create pressed: the browser keeps no name until it is answered; refused, it has it all again; made, or perhaps made, it does not', async () => {
  const data = browser();
  const p = await page();
  const kept = () => JSON.parse(data.get(p.NEW_BOT_KEY) ?? 'null');
  const words = { ...p.BLANK, first: ROBO.first };
  p.keepDraft(ROBO, live);
  p.sendDraft()({ unsure: false, failed: 'no room' });
  assert.deepEqual([kept(), p.sentNow()], [ROBO, { creating: false, unsure: false, failed: 'no room' }], 'refused');
  const answer = p.sendDraft();
  assert.deepEqual([kept(), p.sentNow().creating, p.sentNow().failed], [words, true, null], 'sent: the last line is gone');
  answer({ unsure: false, retry: 'an-id', failed: 'no answer' });
  assert.deepEqual([kept(), p.sentNow().retry], [words, 'an-id'], 'it may be saved: no name in the browser');
  const again = p.sendDraft();
  assert.equal(p.sentNow().retry, 'an-id', 'the next Create finishes that same bot');
  again({ unsure: false, retry: 'an-id', failed: 'no computer' });
  assert.deepEqual(kept(), words, 'refused with an id still to finish: no name in the browser');
  p.sendDraft()(null);
  assert.deepEqual([kept(), p.sentNow(), p.openDraft(true)], [null, p.UNSENT, p.BLANK], 'made');
});

test('looks alone, or a cleared name with no words, keep nothing', async () => {
  const data = browser();
  const p = await page();
  p.keepDraft({ shape: 'star', colour: 'Red' }, live);
  assert.equal(data.size, 0);
  p.keepDraft({ name: 'Robo' }, live);
  assert.equal(data.size, 1);
  p.keepDraft({ name: '   ' }, live);
  assert.equal(data.size, 0, 'emptied: the kept copy goes');
});

test('a kept value that is not a half-made bot opens blank', async () => {
  const data = browser();
  const p = await page();
  for (const bad of ['{', '"Robo"', '[]', JSON.stringify({ name: 1, shape: 'star', colour: 'Red', first: '' })]) {
    data.set(p.NEW_BOT_KEY, bad);
    const q = await page();
    assert.equal(q.openDraft(true), q.BLANK, bad);
  }
});

test('a kept shape or colour the dialog does not offer opens on the usual one, the name and words kept', async () => {
  // Before, the dialog opened on the unknown look: no swatch picked, no preview, and Create refused
  // it ('that shape is not one of the shapes'), so the kept bot could not be made as it opened.
  const data = browser();
  const p = await page();
  for (const [shape, colour, want] of [
    ['triangle', 'Red', { shape: 'hex', colour: 'Red' }],
    ['star', 'Teal', { shape: 'star', colour: 'Blue' }],
    ['', '', { shape: 'hex', colour: 'Blue' }],
    ['constructor', '__proto__', { shape: 'hex', colour: 'Blue' }],
  ]) {
    data.set(p.NEW_BOT_KEY, JSON.stringify({ name: 'Robo', shape, colour, first: 'Say hi' }));
    const q = await page();
    assert.deepEqual(q.openDraft(true), { name: 'Robo', ...want, first: 'Say hi' }, `${shape} ${colour}`);
  }
  // Every look the dialog offers is kept as it is.
  const { colours, shapeRows } = await import(new URL('components/overlays/data.ts', source).href);
  for (const shape of shapeRows.flat()) for (const [colour] of colours) {
    data.set(p.NEW_BOT_KEY, JSON.stringify({ name: 'Robo', shape, colour, first: '' }));
    const q = await page();
    assert.deepEqual(q.openDraft(true), { name: 'Robo', shape, colour, first: '' });
  }
});

test('blocked storage keeps the half-made bot for the page\'s life, as before', async () => {
  browser({ blocked: true });
  const p = await page();
  assert.doesNotThrow(() => p.keepDraft(ROBO, live));
  assert.deepEqual(p.openDraft(true), ROBO);
  assert.doesNotThrow(() => p.madeDraft());
  assert.equal(p.openDraft(true), p.BLANK);
});

test('Create new Bot opens on the kept draft on the live page, forgets it once made, and keeps none while unsure', () => {
  const src = readFileSync(new URL('../app/src/components/overlays/NewBotDialog.tsx', import.meta.url), 'utf8');
  assert.match(src, /const live = !!onCreate/);
  assert.match(src, /useState\(\(\) => openDraft\(live\)\)/);
  assert.match(src, /keepDraft\(d, \{live, unsure: unsure \|\| !!retry \|\| creating\}\)/);
  // Sent before it goes, and told what came of it: what that does to the kept copy is tried above (sendDraft).
  assert.match(src, /const answer = sendDraft\(\)\n\s+try \{\n\s+await onCreate\([^\n]+\)\n\s+answer\(null\)/);
  assert.match(src, /catch \(e\) \{[^]*?answer\(\{unsure: lost, retry: e instanceof CreateRetry \? e\.retry : retry, failed: /);
  assert.doesNotMatch(src, /let draft = BLANK/, 'no second, page-only copy');
});
