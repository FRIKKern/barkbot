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

const ADA = { ...ROBO, name: 'Ada', first: '' };

async function inBrowser(run) {
  const previous = globalThis.window;
  try {
    const data = browser();
    const a = await page();
    const kept = () => JSON.parse(data.get(a.NEW_BOT_KEY) ?? 'null');
    assert.deepEqual([a.openDraft(true), kept()], [a.BLANK, null]);
    return await run(a, kept);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
}

function pressCreate(a, kept, draft, before) {
  assert.deepEqual([a.openDraft(true), kept(), a.sentNow()], [draft, before, a.UNSENT]);
  const answer = a.sendDraft();
  assert.deepEqual([a.openDraft(false), a.sentNow().creating, a.sentNow().failed], [draft, true, null]);
  return async () => {
    assert.deepEqual([a.sentNow().creating, a.sentNow().failed], [true, null]);
    answer({ unsure: false, failed: 'no room' });
    assert.deepEqual(a.sentNow(), { creating: false, unsure: false, failed: 'no room' });
    const saved = kept();
    const here = a.openDraft(false); // A live open could fetch the draft from storage and hide a lost local copy.
    assert.deepEqual(a.openDraft(true), here);
    const reload = await page();
    assert.notEqual(reload, a);
    const reloaded = reload.openDraft(true);
    assert.deepEqual(reloaded, saved);
    return [here, reloaded];
  };
}

function refused(draft, meanwhile) {
  return inBrowser(async (a, kept) => {
    a.keepDraft(draft, live);
    const refuse = pressCreate(a, kept, draft, draft);
    assert.deepEqual(kept(), draft.first ? { ...a.BLANK, first: draft.first } : null);
    await meanwhile(a, kept);
    return refuse();
  });
}

async function newerBot(draft) {
  const [here, reloaded] = await refused(draft, async (a, kept) => {
    const b = await page();
    assert.deepEqual(b.openDraft(true), { ...b.BLANK, first: draft.first });
    b.keepDraft({ name: 'Pip' }, live);
    assert.deepEqual(kept(), { ...b.BLANK, name: 'Pip', first: draft.first });
    assert.deepEqual(a.openDraft(true), draft);
  });
  assert.deepEqual(here, draft);
  assert.deepEqual(reloaded, { name: 'Pip', shape: 'hex', colour: 'Blue', first: draft.first });
}

test('a refused Create that left nothing keeps Ada here and Pip from the other tab on reload', () => newerBot(ADA));
test('a refused Create leaves Pip in the other tab even with the same opening words', () => newerBot(ROBO));

test('a refusal restores the name typed here while Create left the browser empty', async () => {
  const renamed = { ...ADA, name: 'Bo' };
  const result = await refused(ADA, (a, kept) => {
    a.keepDraft({ name: 'Bo' }, { live: true, unsure: true });
    assert.deepEqual([a.openDraft(true), kept()], [renamed, null]);
  });
  assert.deepEqual(result, [renamed, renamed]);
});

test('a refusal saves the words again if another tab emptied the browser draft', async () => {
  const result = await inBrowser(async (a, kept) => {
    const b = await page();
    assert.equal(b.openDraft(true), b.BLANK, 'B was open before A kept its words');
    a.keepDraft(ROBO, live);
    const refuse = pressCreate(a, kept, ROBO, ROBO);
    assert.deepEqual(kept(), { ...a.BLANK, first: ROBO.first });
    b.keepDraft(ADA, live);
    assert.deepEqual(kept(), ADA);
    b.keepDraft({ name: '' }, live);
    assert.deepEqual([a.openDraft(true), kept()], [ROBO, null]);
    return refuse();
  });
  assert.deepEqual(result, [ROBO, ROBO]);
});

const PIP = { ...ADA, name: 'Pip' };
const PLANNER = { name: 'Planner', shape: 'hex', colour: 'Blue', first: 'Plan the week' };

function pickPlanner(a, kept) {
  a.keepDraft(PIP, live);
  assert.deepEqual([a.openDraft(true), kept()], [PIP, PIP]);
  a.setDraft(PLANNER);
  assert.deepEqual([a.openDraft(true), kept()], [PLANNER, PIP]);
}

const NO_ROOM = { creating: false, unsure: false, failed: 'no room' };
const reloads = async () => (await page()).openDraft(true);

test('a template picked over Pip and refused stays in New Bot, and a reload finds Pip', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  const refuse = pressCreate(a, kept, PLANNER, PIP);
  assert.deepEqual(kept(), PIP);
  assert.deepEqual(await refuse(), [PLANNER, PIP]);
}));

test('a template picked over nothing and refused at once opens again with its words after reload', () => inBrowser(async (a, kept) => {
  a.setDraft(PLANNER);
  assert.deepEqual(await pressCreate(a, kept, PLANNER, null)(), [PLANNER, PLANNER]);
}));

test('refused over Pip and pressed again: refused, not answered or made, Pip is still the one kept, and the next New Bot once it is made', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  await pressCreate(a, kept, PLANNER, PIP)();
  a.sendDraft()({ unsure: false, failed: 'no room' });
  assert.deepEqual([a.openDraft(true), a.sentNow(), kept()], [PLANNER, NO_ROOM, PIP], 'refused twice');
  const answer = a.sendDraft();
  assert.deepEqual([a.sentNow().creating, await reloads()], [true, PIP], 'no answer yet');
  answer(null);
  assert.deepEqual([kept(), a.openDraft(true), a.sentNow()], [PIP, PIP, a.UNSENT], 'made');
  a.setDraft(PLANNER);
  a.sendDraft()({ unsure: false, failed: 'no room' });
  a.sendDraft()({ unsure: true, failed: 'did not say' });
  assert.deepEqual([a.sentNow().unsure, await reloads()], [true, PIP], 'it may be made: a reload does not offer Planner');
}));

test('a template with only its looks changed leaves Pip kept, before Create and after a refusal', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  a.keepDraft({ shape: 'star', colour: 'Blue' }, live);
  const star = { ...PLANNER, shape: 'star' };
  assert.deepEqual([a.openDraft(true), kept()], [star, PIP]);
  assert.deepEqual(await pressCreate(a, kept, star, PIP)(), [star, PIP]);
  a.keepDraft({ shape: 'star', colour: 'Red' }, live);
  assert.deepEqual([a.openDraft(true), await reloads()], [{ ...star, colour: 'Red' }, PIP]);
}));

test('a name typed on a template after its refusal is kept, as before', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  await pressCreate(a, kept, PLANNER, PIP)();
  a.keepDraft({ name: 'Kit' }, live);
  const kit = { ...PLANNER, name: 'Kit' };
  assert.deepEqual([a.openDraft(true), await reloads()], [kit, kit]);
}));

test('a name typed on a template after "Barkpark did not say" is kept when its own Create is refused, as before', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  a.sendDraft()({ unsure: true, failed: 'did not say' });
  a.keepDraft({ name: 'Kit' }, { live: true, unsure: true });
  const kit = { ...PLANNER, name: 'Kit' };
  assert.deepEqual([a.openDraft(true), kept()], [kit, PIP]);
  a.sendDraft()({ unsure: false, failed: 'no room' });
  assert.deepEqual([a.openDraft(true), a.sentNow(), await reloads()], [kit, NO_ROOM, kit]);
}));

test('a draft with the template\'s own name gives way at a refusal, so a reload after "Barkpark did not say" does not offer that name, as before', () => inBrowser(async (a, kept) => {
  const own = { ...PIP, name: PLANNER.name };
  a.keepDraft(own, live);
  a.setDraft(PLANNER);
  assert.deepEqual(await pressCreate(a, kept, PLANNER, own)(), [PLANNER, PLANNER]);
  a.sendDraft()({ unsure: true, failed: 'did not say' });
  assert.deepEqual([a.sentNow().unsure, await reloads()], [true, { ...a.BLANK, first: PLANNER.first }]);
}));

test('Pip cleared in another tab while the template waits: refused, the template is kept, as before', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  const b = await page();
  assert.deepEqual(b.openDraft(true), PIP);
  const refuse = pressCreate(a, kept, PLANNER, PIP);
  b.keepDraft({ name: '' }, live);
  assert.equal(kept(), null);
  assert.deepEqual(await refuse(), [PLANNER, PLANNER]);
}));

test('another tab gives Pip new words between the template pick and Create', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  const b = await page();
  assert.deepEqual(b.openDraft(true), PIP);
  b.setDraft(ROBO);
  assert.deepEqual([b.openDraft(true), kept()], [ROBO, PIP]);
  b.keepDraft({ name: 'Pip' }, live);
  const newer = { ...PIP, first: ROBO.first };
  const refuse = pressCreate(a, kept, PLANNER, newer);
  assert.deepEqual(kept(), newer);
  assert.deepEqual(await refuse(), [PLANNER, newer]);
}));

test('Pip written again after Create is newer if the template saw Ada at Create', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  const b = await page();
  assert.deepEqual(b.openDraft(true), PIP);
  b.keepDraft({ name: 'Ada' }, live);
  const refuse = pressCreate(a, kept, PLANNER, ADA);
  assert.deepEqual(kept(), ADA);
  b.keepDraft({ name: 'Pip' }, live);
  assert.deepEqual([a.openDraft(true), kept()], [PLANNER, PIP]);
  assert.deepEqual(await refuse(), [PLANNER, PIP]);
}));

test('a second template opens over the last edit and keeps a name typed while it waits', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  a.keepDraft({ name: 'Bo' }, live);
  const edited = { ...PLANNER, name: 'Bo' };
  assert.deepEqual([a.openDraft(true), kept()], [edited, edited]);
  a.setDraft(ROBO);
  const refuse = pressCreate(a, kept, ROBO, edited);
  assert.deepEqual(kept(), edited);
  a.keepDraft({ name: 'Kit' }, { live: true, unsure: true });
  const renamed = { ...ROBO, name: 'Kit' };
  assert.deepEqual([a.openDraft(true), kept()], [renamed, edited]);
  assert.deepEqual(await refuse(), [renamed, renamed]);
}));

const WRITER = { ...PLANNER, name: 'Writer', first: 'Draft a letter' };

test('after Planner is refused over Writer, sending the Writer template removes the saved name before any answer', () => inBrowser(async (a, kept) => {
  const own = { ...PIP, name: 'Writer' };
  a.keepDraft(own, live);
  a.setDraft(PLANNER);
  assert.deepEqual(await pressCreate(a, kept, PLANNER, own)(), [PLANNER, own]);
  a.setDraft(WRITER);
  assert.deepEqual([a.openDraft(true), kept(), a.sentNow()], [WRITER, own, a.UNSENT]);
  const answer = a.sendDraft();
  assert.deepEqual([a.sentNow().creating, a.openDraft(true)], [true, WRITER]);
  const other = await page();
  assert.deepEqual([other.openDraft(true), other.sentNow(), kept()], [other.BLANK, other.UNSENT, null], 'no Writer in another tab');
  answer({ unsure: true, failed: 'did not say' });
  assert.deepEqual([a.sentNow().unsure, await reloads()], [true, a.BLANK], 'no Writer after a lost answer either');
}));

test('even the first template Create takes the matching name off a different draft and leaves its own words and looks', () => inBrowser(async (a, kept) => {
  const own = { ...ROBO, name: ' Writer ' };
  const unnamed = { ...own, name: '' };
  a.keepDraft(own, live);
  a.setDraft(WRITER);
  assert.deepEqual([a.openDraft(true), await reloads(), a.sentNow()], [WRITER, own, a.UNSENT]);
  const answer = a.sendDraft();
  assert.deepEqual([a.sentNow().creating, await reloads(), kept()], [true, unnamed, unnamed]);
  answer({ unsure: true, failed: 'did not say' });
  assert.deepEqual([a.sentNow().unsure, await reloads()], [true, unnamed]);
}));

test('after a refusal and a lost answer, entering Planner in one change in the empty field saves it and its next colour', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  assert.deepEqual(await pressCreate(a, kept, PLANNER, PIP)(), [PLANNER, PIP]);
  const answer = a.sendDraft();
  assert.deepEqual([a.sentNow().creating, a.sentNow().failed, kept()], [true, null, PIP]);
  answer({ unsure: true, failed: 'did not say' });
  assert.deepEqual([a.sentNow().unsure, a.openDraft(false)], [true, PLANNER]);
  assert.deepEqual([a.openDraft(true), a.sentNow().unsure, kept()], [{ ...a.BLANK, first: PLANNER.first }, false, PIP]);
  a.keepDraft({ name: 'Planner', shape: 'hex', colour: 'Blue' }, live);
  const beforeColour = kept();
  assert.deepEqual(a.openDraft(true), PLANNER);
  a.keepDraft({ shape: 'hex', colour: 'Red' }, live);
  const red = { ...PLANNER, colour: 'Red' };
  assert.deepEqual([beforeColour, a.openDraft(true), await reloads()], [PLANNER, red, red]);
}));

test('a colour alone leaves a saved Planner intact until Create, then its own words and looks survive refusal', () => inBrowser(async (a, kept) => {
  const own = { ...ROBO, name: 'Planner' };
  a.keepDraft(own, live);
  a.setDraft(PLANNER);
  assert.deepEqual([a.openDraft(true), kept()], [PLANNER, own]);
  a.keepDraft({ shape: 'hex', colour: 'Red' }, live);
  const red = { ...PLANNER, colour: 'Red' };
  assert.deepEqual([a.openDraft(true), await reloads()], [red, own]);
  const refuse = pressCreate(a, kept, red, own);
  const unnamed = { ...own, name: '' };
  assert.deepEqual(kept(), unnamed);
  assert.deepEqual(await refuse(), [red, unnamed]);
}));

test('a name changed back to the second template name while Create waits is still a typed name on refusal', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  assert.deepEqual(await pressCreate(a, kept, PLANNER, PIP)(), [PLANNER, PIP]);
  a.setDraft(WRITER);
  const refuse = pressCreate(a, kept, WRITER, PIP);
  const waiting = { live: true, unsure: true };
  a.keepDraft({ name: 'Kit' }, waiting);
  assert.deepEqual([a.openDraft(true).name, kept()], ['Kit', PIP]);
  a.keepDraft({ name: 'Writer' }, waiting);
  assert.deepEqual([a.openDraft(true), kept()], [WRITER, PIP]);
  assert.deepEqual(await refuse(), [WRITER, WRITER]);
}));

test('after the name is cleared on reopening, a colour alone saves the words, even before the next name', () => inBrowser(async (a, kept) => {
  pickPlanner(a, kept);
  assert.deepEqual(await pressCreate(a, kept, PLANNER, PIP)(), [PLANNER, PIP]);
  a.sendDraft()({ unsure: true, failed: 'did not say' });
  assert.equal(a.sentNow().unsure, true);
  const words = { ...a.BLANK, first: PLANNER.first };
  assert.deepEqual([a.openDraft(true), kept()], [words, PIP]);
  a.keepDraft({ colour: 'Red' }, live);
  const red = { ...words, colour: 'Red' };
  assert.deepEqual([kept(), await reloads()], [red, red]);
  a.setDraft(WRITER);
  assert.deepEqual([a.openDraft(true), kept()], [WRITER, red]);
  a.keepDraft({ first: WRITER.first }, live);
  assert.deepEqual([kept(), await reloads()], [WRITER, WRITER]);
}));

test('a saved Planner with the same words and different looks keeps its words when the template is made', () => inBrowser(async (a, kept) => {
  a.keepDraft(PLANNER, live);
  const picked = { ...PLANNER, shape: 'star' };
  a.setDraft(picked);
  assert.deepEqual([a.openDraft(true), kept()], [picked, PLANNER]);
  const answer = a.sendDraft();
  const unnamed = { ...PLANNER, name: '' };
  assert.deepEqual([a.sentNow().creating, kept()], [true, unnamed]);
  answer(null);
  assert.deepEqual([a.sentNow(), a.openDraft(true), await reloads()], [a.UNSENT, unnamed, unnamed]);
}));

test('another tab saves Planner after the pick, with the same words but different looks, before refusal and success', () => inBrowser(async (a, kept) => {
  a.keepDraft(PIP, live);
  const picked = { ...PLANNER, shape: 'star' };
  a.setDraft(picked);
  const b = await page();
  assert.deepEqual([a.openDraft(true), b.openDraft(true), kept()], [picked, PIP, PIP]);
  b.keepDraft(PLANNER, live);
  const refuse = pressCreate(a, kept, picked, PLANNER);
  const unnamed = { ...PLANNER, name: '' };
  assert.deepEqual(kept(), unnamed);
  assert.deepEqual(await refuse(), [picked, unnamed]);
  b.keepDraft({ name: ' Planner ' }, live);
  assert.deepEqual([a.openDraft(true), kept()], [picked, { ...PLANNER, name: ' Planner ' }]);
  const answer = a.sendDraft();
  assert.deepEqual([a.sentNow().creating, a.sentNow().failed, kept()], [true, null, unnamed]);
  answer(null);
  assert.deepEqual([a.sentNow(), await reloads()], [a.UNSENT, unnamed]);
}));

test('Create is pressed again after no answer, and the bot is made: its words do not reach the next bot', () => inBrowser(async (a, kept) => {
  a.setDraft(PLANNER);
  a.keepDraft({ colour: 'Red' }, live);
  const words = { ...a.BLANK, first: PLANNER.first };
  a.sendDraft()({ unsure: false, retry: 'an-id', failed: 'no answer' });
  assert.deepEqual([kept(), a.sentNow().retry], [words, 'an-id'], 'it may be saved: only the words are left');
  a.sendDraft()(null);
  assert.deepEqual([kept(), a.sentNow(), a.openDraft(true), await reloads()], [null, a.UNSENT, a.BLANK, a.BLANK]);
}));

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

test('New Bot open as its page is made anew goes on as it stood, also when nobody knows whether the bot was made; opened again by its person it has no name', async () => {
  browser();
  const p = await page();
  p.keepDraft(ROBO, live);
  p.sendDraft()({ unsure: true, failed: 'did not say' });
  const stands = { creating: false, unsure: true, failed: 'did not say' };
  assert.deepEqual([p.openDraft(true, true), p.sentNow()], [ROBO, stands], 'the name stays, and Create stays off');
  assert.deepEqual([p.openDraft(true, true), p.sentNow()], [ROBO, stands], 'and with the next page');
  assert.deepEqual([p.openDraft(true), p.sentNow()], [{ ...p.BLANK, first: ROBO.first }, { ...stands, unsure: false }], 'control: closed and opened');
});

// ── The bot is made, and its person may have closed the window and gone on (app/src/chat/new-bot-made.ts) ──
// `at`: the bot the address names. The New Bot window and the conversation behind it are stood in for by what is asked of them.
const place = async (at) => {
  browser();
  const spoken = [], seen = { window: false, inert: false };
  const region = () => ({ dataset: { said: '0' }, setAttribute() {}, append() {}, replaceChildren(x) { if (x) spoken.push(x.textContent); } });
  const body = region();
  globalThis.document = { body, activeElement: null, getElementById: () => body, createElement: () => ({}), querySelectorAll: () => [], querySelector: (s) => (s === '.dialog.new-bot' ? seen.window || null : s === '.transcript' ? { closest: () => seen.inert || null } : null) };
  const go = (bot) => { window.location = { search: bot ? `?bot=${bot}` : '' }; };
  go(at);
  const m = await import(`${new URL('chat/new-bot-made.ts', source).href}?page=${++pages}`), draft = await import(MODULE);
  return { m, draft, go, seen, spoken };
};
const bot = (id, name = id) => ({ id, name, shape: 'star', colour: 'Red' });
const plain = (note) => note?.line.replace(/[\u2068\u2069]/g, '') ?? null;

test('a bot is made: whoever is where they were is taken to it, and whoever went on is told where they are, with the bot last in the rail', async () => {
  const { m, go } = await place('uma');
  const stays = m.pressed('uma');
  assert.equal(m.wentOn(stays, 'uma', bot('one')), false, 'the same place');
  assert.deepEqual([m.madeHere(), m.madeLine('uma')], [null, null], 'nothing is said');
  const back = m.pressed('uma'); go('val'); go('uma');
  assert.equal(m.wentOn(back, 'uma', bot('two')), false, 'gone, and back');
  const first = m.pressed('uma'); go(null);
  assert.equal(m.wentOn(first, 'uma', bot('three')), false, 'an address that names none is the first bot');
  const left = m.pressed('uma'); go('val');
  assert.equal(m.wentOn(left, 'uma', bot('pip', 'Pip')), true);
  assert.deepEqual([plain(m.madeLine('val')), m.madeLine('uma')], ['“Pip” was made. It is with your other bots.', null]);
  const list = [bot('uma'), bot('val')], [{ when }] = m.madeHere();
  assert.deepEqual(m.withMade(list, m.madeHere(), when - 1).map((b) => b.id), ['uma', 'val', 'pip'], 'a list read before it');
  assert.deepEqual(m.withMade(list, m.madeHere(), null).map((b) => b.id), ['uma', 'val', 'pip'], 'the list the page was loaded with');
  assert.equal(m.withMade(list, m.madeHere(), when + 1), list, 'one read since says itself what there is');
  assert.equal(m.withMade([...list, bot('pip')], m.madeHere(), when - 1).length, 3, 'never twice');
});

test('the line that a bot was made stands where it was told, names each bot, and goes with the next message or the next bot', async () => {
  const { m, go } = await place('uma');
  let drawn = 0; m.hearMade(() => drawn++);
  const [a, b] = [m.pressed('uma'), m.pressed('uma')]; go('val');
  m.wentOn(a, 'uma', bot('pip', 'Pip')); const one = m.madeLine('val');
  assert.equal(m.madeLine('val'), one, 'the same one at each drawing');
  m.heading('val', null); assert.equal(m.madeLine('val'), one, "Val's page comes up after it was told");
  m.wentOn(b, 'uma', bot('bo', 'Bo'));
  assert.equal(plain(m.madeLine('val')), '“Pip” and “Bo” were made. They are with your other bots.');
  assert.equal(drawn, 2);
  m.madeSeen(); assert.deepEqual([m.madeLine('val'), drawn, m.madeHere().length], [null, 3, 2], 'the bots stay in the rail');
  const c = m.pressed('uma'); go('uma'); m.wentOn(c, 'uma', bot('kit', 'Kit')); assert.ok(m.madeLine('uma'));
  m.heading('val', null); go('val'); assert.equal(m.madeLine('uma'), null, 'another bot was opened');
});

test('a pick that waits for a first message counts as gone on, though the address has not changed', async () => {
  const { m } = await place('uma');
  const press = m.pressed('uma'), done = m.heading('uma', 'val');
  assert.equal(m.wentOn(press, 'uma', bot('pip')), true);
  assert.ok(m.madeLine('val'), "told on Val's page, as it comes up");
  done(); assert.equal(m.wentOn(m.pressed('uma'), 'uma', bot('bo')), false);
});

test('New Bot open at another bot on that Create goes to it as it is made; open on another half-made bot it does not', async () => {
  const { m, draft, go, seen } = await place('uma');
  draft.keepDraft({ name: 'Pip' }, live); draft.sendDraft();
  const press = m.pressed('uma'); go('val'); seen.window = true;
  assert.equal(m.wentOn(press, 'uma', bot('pip')), false);
  go('uma'); draft.sendDraft(); const next = m.pressed('uma'); go('val');
  draft.setDraft(ROBO);
  assert.equal(m.wentOn(next, 'uma', bot('bo')), true);
  draft.setDraft(draft.BLANK);
});

test('two Creates from one place: the page takes its person to the first, and then to the second, as they went nowhere themselves', async () => {
  const { m, go } = await place('uma');
  const [a, b, c] = [m.pressed('uma'), m.pressed('uma'), m.pressed('uma')];
  m.answered(a); assert.equal(m.wentOn(a, 'uma', bot('pip')), false); go('pip');
  m.answered(b); assert.equal(m.wentOn(b, 'uma', bot('bo')), false); go('val');
  m.answered(c); assert.equal(m.wentOn(c, 'uma', bot('kit')), true, 'then they did');
});

test('under Settings, a picture or the bot\'s page the conversation is out of reach: the line is said over it, and else only there', async () => {
  const { m, go, seen, spoken } = await place('uma');
  const say = async () => { for (let i = 0; i < 5; i++) await new Promise((ok) => setTimeout(ok, 20)); return spoken.filter(Boolean).length; };
  const [a, b] = [m.pressed('uma'), m.pressed('uma')]; go('val');
  m.wentOn(a, 'uma', bot('pip', 'Pip')); assert.equal(await say(), 0, 'a status in the conversation is heard by itself');
  seen.inert = true; m.wentOn(b, 'uma', bot('bo', 'Bo')); assert.equal(await say(), 1);
  assert.match(spoken.find(Boolean), /Bo.* were made/);
});

test('Create new Bot opens on the kept draft on the live page, forgets it once made, and keeps none while unsure', () => {
  const src = readFileSync(new URL('../app/src/components/overlays/NewBotDialog.tsx', import.meta.url), 'utf8');
  assert.match(src, /const live = !!onCreate/);
  assert.match(src, /useState\(\(\) => openDraft\(live, carried\)\)/);
  assert.match(src, /carried = false\}/, 'and opened as ever where nobody says that it was open already');
  assert.match(src, /keepDraft\(d, \{live, unsure: unsure \|\| !!retry \|\| creating\}\)/);
  // Sent before it goes, and told what came of it: what that does to the kept copy is tried above (sendDraft).
  assert.match(src, /const answer = sendDraft\(\)\n\s+try \{\n\s+await onCreate\([^\n]+\)\n\s+answer\(null\)/);
  assert.match(src, /catch \(e\) \{[^]*?answer\(\{unsure: lost, retry: e instanceof CreateRetry \? e\.retry : retry, failed: /);
  assert.doesNotMatch(src, /let draft = BLANK/, 'no second, page-only copy');
});
