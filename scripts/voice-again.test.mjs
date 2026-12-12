// A Voice chat pick Barkpark did not keep (app/src/chat/voice-again.ts, wired in
// app/src/routes/index.tsx). The card keeps the pick (a card put back may not be what Barkpark
// holds), and the line is honest: sure ("was not saved, so a reload will show …") only when nothing
// was written, else "may not have been saved". Try again saves the same pick once more. A page that
// remounted (Home key={botId}) hears nothing from its old saver. Node only: no browser.
// The saves go through the real in-order queue (chat/in-order.ts) and saveVoice's real field-by-field
// write (keepFields), with a stand-in Barkpark whose PATCHes each wait for the test to answer them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inOrder } from '../app/src/chat/in-order.ts';
import { cardWords, focusAfterVoiceSaved, keepFields, NOT_OFFERED, refusedBeforeWrite, UNSURE, voiceSaver, voiceWords } from '../app/src/chat/voice-again.ts';

const HELIX = { voice: 'Helix', speed: 1, language: 'Auto-detect' };
const EVE = { voice: 'Eve', speed: 1, language: 'Auto-detect' };
const EVE_FAST = { voice: 'Eve', speed: 1.5, language: 'Auto-detect' };
const LUNA = { voice: 'Luna', speed: 1, language: 'Auto-detect' };
const LUNA_13 = { voice: 'Luna', speed: 1.3, language: 'Auto-detect' };
const NOVA = { voice: 'Nova', speed: 1, language: 'Auto-detect' };
// As loadVoice reads a bot whose own record holds all three fields: `own`, so a pick on another bot
// (which moves the account default) cannot change what a reload shows.
const OWN_HELIX = { ...HELIX, own: true };
const FIELDS = ['voice', 'speed', 'language'];
let n = 0;
const botId = () => `b0000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const SLOW = 'Barkpark did not answer the save within 10 s. Reload to see what was kept.';
const tick = () => new Promise((r) => setImmediate(r));

// Barkpark's own refusal of a PATCH (bp's BarkparkError with a code: barkparkRefused).
class Refusal extends Error {}
const refuse = () => new Refusal('the stand-in fails this write');

// The stand-in Barkpark: each PATCH waits in `patches` until the test answers it (`ok()` or
// `no(error)`). `server(id, card)` is saveVoice: the validator, then keepFields over the bot's pref.
function barkpark() {
  const patches = [];
  const server = async (id, card) => {
    if (card.voice === 'Nobody') throw new Error(NOT_OFFERED);
    await keepFields(FIELDS, (f) => new Promise((ok, no) => patches.push({ id, field: f, item: card[f], ok, no })), (e) => e instanceof Refusal);
  };
  // Answers the next PATCH, and lets the in-order queue move on.
  const answer = async (how) => {
    for (let i = 0; i < 20 && !patches.length; i++) await tick();
    const p = patches.shift();
    assert.ok(p, 'a PATCH waits to be answered');
    if (how === 'ok') p.ok(); else p.no(how);
    await tick(); await tick();
    return p;
  };
  // The whole card written.
  const keepAll = async () => { for (const _ of FIELDS) await answer('ok'); };
  return { patches, server, answer, keepAll };
}

// The page above the remounts (index.tsx's Route: `voices`, by bot id, and onVoice) and one Home
// mount of it: its saver wired as Home wires it (save through inOrder; put is onVoice; show sets
// its line and, on null, moves the focus as focusAfterVoiceSaved does), with the page-wide `kept`.
// `loaded` is what the page read per bot (loadVoice); a bot not in it holds its own Helix 1.0x.
function pageOf(server, loaded = {}) {
  const voices = {};
  const kept = new Map();
  const card = (id) => voices[id] ?? loaded[id] ?? OWN_HELIX;
  const mount = () => {
    const lines = [];
    const saver = voiceSaver((id, c) => inOrder(`voice:${id}`, () => server(id, c)), (id, c) => { voices[id] = c; }, (note) => lines.push(note), kept);
    const unmount = saver.mount();
    // Home's pickVoice: the card before the pick is the one this page shows for the bot.
    const pick = (id, c) => saver.pick(id, c, card(id));
    return { saver, lines, unmount, pick, note: () => lines.at(-1) ?? null };
  };
  return { voices, kept, card, mount };
}

test('a first PATCH Barkpark refuses wrote nothing: the line is sure and, for a bot with its own record, names the card a reload shows; the card keeps the pick', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  const id = botId();
  const done = home.pick(id, EVE);
  assert.deepEqual(page.card(id), EVE, 'the pick shows at once');
  await bp.answer(refuse());
  assert.equal(await done, false);
  assert.deepEqual(page.card(id), EVE, 'the card is not put back');
  assert.equal(voiceWords(home.note()), '“Eve 1.0x, Auto-detect” was not saved, so a reload will show Helix 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  assert.equal(home.note().sure, true);
});

test('sure at 3 tries: each Try again re-saves the same pick, the line says "still … after 3 tries"', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  const id = botId();
  const one = home.pick(id, EVE);
  await bp.answer(refuse());
  await one;
  for (let i = 0; i < 2; i++) {
    const again = home.saver.again();
    const p = await bp.answer(refuse());
    assert.deepEqual([p.id, p.field, p.item], [id, 'voice', 'Eve'], 'Try again saves the same pick, no new pick');
    await again;
  }
  assert.equal(voiceWords(home.note()), '“Eve 1.0x, Auto-detect” was still not saved after 3 tries, so a reload will show Helix 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  assert.deepEqual(page.card(id), EVE);
});

test('the validator refusing a pick is sure too: nothing was sent', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  await home.pick(botId(), { voice: 'Nobody', speed: 1, language: 'Auto-detect' });
  assert.equal(home.note().sure, true);
  assert.equal(bp.patches.length, 0);
  assert.match(voiceWords(home.note()), /^“Nobody 1\.0x, Auto-detect” was not saved, so a reload will show Helix 1\.0x, Auto-detect: that is not a voice/);
});

test('no answer within 10 s may have landed: the line is not sure and names no card, at 1 and at 3 tries', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  const id = botId();
  const one = home.pick(id, EVE);
  await bp.answer(new Error(SLOW));
  await one;
  assert.equal(home.note().sure, false);
  assert.equal(voiceWords(home.note()), `“Eve 1.0x, Auto-detect” may not have been saved, so a reload may show other values: ${SLOW}`);
  assert.equal(page.kept.get(id), UNSURE);
  for (let i = 0; i < 2; i++) {
    const again = home.saver.again();
    await bp.answer(new Error('Barkpark could not be reached (ECONNRESET)'));
    await again;
  }
  assert.equal(voiceWords(home.note()), '“Eve 1.0x, Auto-detect” may still not be saved after 3 tries, so a reload may show other values: Barkpark could not be reached (ECONNRESET)');
  assert.deepEqual(page.card(id), EVE);
});

test('a partial write (the 2nd PATCH refused, voice already written) is not sure, and a later first-PATCH refusal stays not sure until a save is kept', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  const id = botId();
  const one = home.pick(id, EVE_FAST);
  await bp.answer('ok');
  await bp.answer(refuse());
  await one;
  assert.equal(voiceWords(home.note()), '“Eve 1.5x, Auto-detect” may not have been saved, so a reload may show other values: the stand-in fails this write');
  // The first try may have landed its voice, so a refusal of the next try's first field is not sure either.
  const again = home.saver.again();
  await bp.answer(refuse());
  await again;
  assert.equal(home.note().sure, false);
  assert.match(voiceWords(home.note()), /may still not be saved after 2 tries/);
  // A kept save makes it known again: the next sure refusal names that card.
  const kept = home.pick(id, EVE);
  await bp.keepAll();
  assert.equal(await kept, true);
  const two = home.pick(id, LUNA);
  await bp.answer(refuse());
  await two;
  assert.equal(voiceWords(home.note()), '“Luna 1.0x, Auto-detect” was not saved, so a reload will show Eve 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
});

test('a bot with no record of its own reads the account default, which a kept pick on another bot moves: its sure line names no card (Helix would be stale)', async () => {
  const bp = barkpark();
  const a = botId();
  const b = botId();
  const c = botId();
  // A and B have no record and read the default (Helix 1.0x); C holds its own Helix 1.0x.
  const page = pageOf(bp.server, { [a]: HELIX, [b]: HELIX, [c]: OWN_HELIX });
  const home = page.mount();
  // Eve on A, refused for good (Barkpark's own 429): sure, and no card named.
  const eve = home.pick(a, EVE);
  await bp.answer(refuse());
  assert.equal(await eve, false);
  assert.equal(home.note().sure, true);
  assert.equal(home.note().back, null);
  assert.equal(voiceWords(home.note()), '“Eve 1.0x, Auto-detect” was not saved: Barkpark refused it before anything was written (the stand-in fails this write)');
  // Luna 1.3x on B is kept: the account default is Luna 1.3x now, so a reload of A shows Luna 1.3x.
  const luna = home.pick(b, LUNA_13);
  await bp.keepAll();
  assert.equal(await luna, true);
  // Nova on A, refused: still sure, and it does not say a reload shows Helix 1.0x.
  const nova = home.pick(a, NOVA);
  await bp.answer(refuse());
  assert.equal(await nova, false);
  assert.equal(home.note().sure, true);
  assert.doesNotMatch(voiceWords(home.note()), /will show/);
  assert.equal(voiceWords(home.note()), '“Nova 1.0x, Auto-detect” was not saved: Barkpark refused it before anything was written (the stand-in fails this write)');
  // C holds its own record: the default moving leaves it, so its line names it.
  const onC = home.pick(c, EVE);
  await bp.answer(refuse());
  await onC;
  assert.equal(voiceWords(home.note()), '“Eve 1.0x, Auto-detect” was not saved, so a reload will show Helix 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  // A save of A kept makes A's own record known: the next sure refusal names it.
  const kept = home.pick(a, EVE_FAST);
  await bp.keepAll();
  assert.equal(await kept, true);
  const again = home.pick(a, LUNA);
  await bp.answer(refuse());
  await again;
  assert.equal(voiceWords(home.note()), '“Luna 1.0x, Auto-detect” was not saved, so a reload will show Eve 1.5x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  assert.deepEqual(page.kept.get(a), EVE_FAST);
});

test('Try again that saves takes the line away; one press is one save while it runs', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  const id = botId();
  assert.equal(await home.saver.again(), false, 'no line, no Try again');
  const one = home.pick(id, EVE_FAST);
  await bp.answer(refuse());
  await one;
  const again = home.saver.again();
  assert.equal(home.note().trying, true, 'Try again is marked busy while it runs');
  assert.equal(await home.saver.again(), false, 'a second press while it runs saves nothing');
  await bp.keepAll();
  assert.equal(await again, true);
  assert.equal(home.note(), null);
  assert.equal(bp.patches.length, 0);
  assert.deepEqual(page.card(id), EVE_FAST);
});

test('focus goes to Prompt after a saved Try again only while the button still has it', () => {
  const focused = [];
  const prompt = { focus: () => focused.push('prompt') };
  const doc = (on) => ({ activeElement: { matches: (s) => s === '.chat-error .voice-again' && on }, querySelector: (s) => (s === '.convo > .composer-wrap .prompt' ? prompt : null) });
  focusAfterVoiceSaved(doc(true));
  focusAfterVoiceSaved(doc(false));
  assert.deepEqual(focused, ['prompt']);
});

test('only the newest pick speaks; a newer pick takes an older line away, so its Try again cannot save the older card', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const home = page.mount();
  const id = botId();
  const older = home.pick(id, EVE);
  const newer = home.pick(id, EVE_FAST);
  await bp.answer(new Error(SLOW));
  await older;
  assert.ok(!home.lines.some(Boolean), 'no line for the older pick');
  await bp.keepAll();
  assert.equal(await newer, true);
  assert.deepEqual(page.card(id), EVE_FAST);
  const failed = home.pick(id, LUNA);
  await bp.answer(refuse());
  await failed;
  assert.ok(home.note());
  home.pick(id, EVE);
  assert.equal(home.note(), null);
  assert.equal(await home.saver.again(), false);
});

test('a page that remounted hears nothing from its old saver: Eve (slow), remount, Luna, Eve times out: the card stays Luna, no Helix, no stray line', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const first = page.mount();
  const eve = first.pick(id, EVE);
  assert.deepEqual(page.card(id), EVE);
  // Home key={botId}: picking away and back (or a rail pick) unmounts this page and mounts a new one.
  first.unmount();
  const was = first.lines.length;
  const second = page.mount();
  const luna = second.pick(id, LUNA);
  assert.deepEqual(page.card(id), LUNA);
  await bp.answer(new Error(SLOW)); // Eve's first PATCH: no answer within 10 s
  assert.equal(await eve, false);
  assert.deepEqual(page.card(id), LUNA, 'the card stays Luna');
  assert.notDeepEqual(page.card(id), HELIX, 'no Helix');
  assert.equal(first.lines.length, was, 'the old page sets no line and moves no focus');
  assert.ok(!second.lines.some(Boolean), 'the new page shows no line for Eve');
  await bp.keepAll(); // Luna, after Eve (in order)
  assert.equal(await luna, true);
  assert.deepEqual(page.card(id), LUNA);
  assert.ok(!second.lines.some(Boolean));
  // An old page's save that is kept after the remount moves no focus either (its show is silent).
  const third = page.mount();
  const late = third.pick(id, EVE);
  third.unmount();
  await bp.keepAll();
  assert.equal(await late, true);
  assert.equal(third.lines.length, 0);
});

test('words: a pick back to the kept card names no card to go back to; a reason not given is said plainly', () => {
  const note = { id: 'x', wanted: HELIX, sure: true, back: HELIX, why: 'that is not a voice, speed or language the card offers', tries: 1, trying: false };
  assert.equal(voiceWords(note), '“Helix 1.0x, Auto-detect” was not saved: that is not a voice, speed or language the card offers');
  assert.equal(voiceWords({ ...note, back: null }), '“Helix 1.0x, Auto-detect” was not saved: that is not a voice, speed or language the card offers');
  assert.equal(cardWords(EVE_FAST), 'Eve 1.5x, Auto-detect');
});

test('the page wires it: no card put back, Shell and the Voice dialog untouched, the saver silenced on unmount, saveVoice through keepFields', () => {
  const home = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /The voice pick was not saved, so a reload will not keep it/);
  assert.match(home, /voiceSaver\(\s*\(id, card\) => inOrder\(`voice:\$\{id\}`, \(\) => saveVoice\(\{data: \{id, \.\.\.card\}\}\)\),\s*\(id, card\) => onVoice\(id, card\),/);
  assert.match(home, /useEffect\(\(\) => voiceSaves\.current!\.mount\(\), \[\]\)/);
  assert.match(home, /className="chat-retry voice-again".*voiceSaves\.current!\.again\(\)\}>Try again<\/button>/);
  const pick = home.slice(home.indexOf('const pickVoice = '), home.indexOf('// One note per answer'));
  assert.doesNotMatch(pick, /onVoice\(/, 'the card is shown by the saver, at the pick');
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /setVoice\(given\)/);
  const dialog = readFileSync(new URL('../app/src/components/overlays/VoiceDialog.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(dialog, /setVoice\(picked\)/);
  const voice = readFileSync(new URL('../app/src/chat/voice.ts', import.meta.url), 'utf8');
  // loadVoice says `own` only when all three fields are the bot's own, and the page passes its card as read.
  assert.match(voice, /const own = FIELDS\.every\(\(f\) => valid\[f\]\(/);
  assert.match(voice, /return \{\.\.\.readVoice\(value, await usual\), \.\.\.\(own \? \{own\} : \{\}\)\}/);
  assert.match(pick, /voiceSaves\.current!\.pick\(id, now, id === chat\.botId && !voiceUnread \? voice : null\)/);
  assert.match(home, /voice=\{voices\[botId\] \?\? voice\}/);
  assert.match(voice, /keepFields\(FIELDS, keep\(voiceKey\(data\.id\)\), \(e\) => barkparkRefused\(e\) && refusedBeforeWrite\(e\.status\)\)/);
});

test("Barkpark's own 408/502/503/504 on the first field may have come after the write: not «refused before anything was written»", async () => {
  for (const status of [408, 502, 503, 504]) assert.equal(refusedBeforeWrite(status), false, `${status} may have landed`);
  for (const status of [400, 403, 404, 409, 422, 500]) assert.equal(refusedBeforeWrite(status), true, `${status} is a refusal`);
  // Through keepFields as saveVoice wires it: Barkpark's own 504 on the first PATCH keeps its words (hedged), a 400 turns sure.
  const own = (status) => Object.assign(new Error(`barkpark ${status}`), { status, own: true });
  const refused = (e) => e.own === true && refusedBeforeWrite(e.status);
  await assert.rejects(keepFields(['voice'], () => Promise.reject(own(504)), refused), (e) => !/before anything was written/.test(e.message));
  await assert.rejects(keepFields(['voice'], () => Promise.reject(own(400)), refused), /before anything was written/);
});
