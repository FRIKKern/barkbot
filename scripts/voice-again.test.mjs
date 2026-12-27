// A Voice chat pick Barkpark did not keep (app/src/chat/voice-again.ts, wired in
// app/src/routes/index.tsx). The card keeps the pick (a card put back may not be what Barkpark
// holds), and the line is honest: sure ("was not saved, so a reload will show …") only when nothing
// was written, else "may not have been saved". Try again saves the same pick once more. The savers
// stand above the page made for each bot (Home key={botId}), one for each bot: an answer that comes
// when another bot is open is told as its own bot's, and an overtaken one says nothing, on any page.
// Before, the saver went with its page, and nobody was told. Node only: no browser.
// The saves go through the real in-order queue (chat/in-order.ts) and saveVoice's real field-by-field
// write (keepFields), with a stand-in Barkpark whose PATCHes each wait for the test to answer them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inOrder } from '../app/src/chat/in-order.ts';
import { cardWords, focusAfterVoiceSaved, keepFields, NOT_OFFERED, refusedBeforeWrite, UNSURE, voiceSavers, voiceWords } from '../app/src/chat/voice-again.ts';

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

// The page above the part made for each bot (index.tsx's LoadedPage), its savers wired as there: save
// through inOrder, put sets the pick in `voices`, show sets or takes away that bot's line in `notes`.
// Which bot is open is nothing they know of. `said` is every line set or taken away, in order, and
// `note()` the last of them. `loaded` is what the page read per bot (loadVoice); a bot not in it
// holds its own Helix 1.0x.
function pageOf(server, loaded = {}) {
  const voices = {}, notes = {}, said = [];
  const kept = new Map();
  const card = (id) => voices[id] ?? loaded[id] ?? OWN_HELIX;
  const show = (id, note) => {
    said.push(note);
    if (note) notes[id] = note;
    else delete notes[id];
  };
  const of = voiceSavers((id, c) => inOrder(`voice:${id}`, () => server(id, c)), (id, c) => { voices[id] = c; }, show, kept);
  // Home's pickVoice: the card before the pick is the one the page shows for the bot.
  return { voices, notes, said, kept, card, of, pick: (id, c) => of(id).pick(id, c, card(id)), again: (id) => of(id).again(), note: () => said.at(-1) ?? null };
}

test('a first PATCH Barkpark refuses wrote nothing: the line is sure and, for a bot with its own record, names the card a reload shows; the card keeps the pick', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const done = page.pick(id, EVE);
  assert.deepEqual(page.card(id), EVE, 'the pick shows at once');
  await bp.answer(refuse());
  assert.equal(await done, false);
  assert.deepEqual(page.card(id), EVE, 'the card is not put back');
  assert.equal(voiceWords(page.note()), '“Eve 1.0x, Auto-detect” was not saved, so a reload will show Helix 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  assert.equal(page.note().sure, true);
});

test('sure at 3 tries: each Try again re-saves the same pick, the line says "still … after 3 tries"', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const one = page.pick(id, EVE);
  await bp.answer(refuse());
  await one;
  for (let i = 0; i < 2; i++) {
    const again = page.again(id);
    const p = await bp.answer(refuse());
    assert.deepEqual([p.id, p.field, p.item], [id, 'voice', 'Eve'], 'Try again saves the same pick, no new pick');
    await again;
  }
  assert.equal(voiceWords(page.note()), '“Eve 1.0x, Auto-detect” was still not saved after 3 tries, so a reload will show Helix 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  assert.deepEqual(page.card(id), EVE);
});

test('the validator refusing a pick is sure too: nothing was sent', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  await page.pick(botId(), { voice: 'Nobody', speed: 1, language: 'Auto-detect' });
  assert.equal(page.note().sure, true);
  assert.equal(bp.patches.length, 0);
  assert.match(voiceWords(page.note()), /^“Nobody 1\.0x, Auto-detect” was not saved, so a reload will show Helix 1\.0x, Auto-detect: that is not a voice/);
});

test('no answer within 10 s may have landed: the line is not sure and names no card, at 1 and at 3 tries', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const one = page.pick(id, EVE);
  await bp.answer(new Error(SLOW));
  await one;
  assert.equal(page.note().sure, false);
  assert.equal(voiceWords(page.note()), `“Eve 1.0x, Auto-detect” may not have been saved, so a reload may show other values: ${SLOW}`);
  assert.equal(page.kept.get(id), UNSURE);
  for (let i = 0; i < 2; i++) {
    const again = page.again(id);
    await bp.answer(new Error('Barkpark could not be reached (ECONNRESET)'));
    await again;
  }
  assert.equal(voiceWords(page.note()), '“Eve 1.0x, Auto-detect” may still not be saved after 3 tries, so a reload may show other values: Barkpark could not be reached (ECONNRESET)');
  assert.deepEqual(page.card(id), EVE);
});

test('a partial write (the 2nd PATCH refused, voice already written) is not sure, and a later first-PATCH refusal stays not sure until a save is kept', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const one = page.pick(id, EVE_FAST);
  await bp.answer('ok');
  await bp.answer(refuse());
  await one;
  assert.equal(voiceWords(page.note()), '“Eve 1.5x, Auto-detect” may not have been saved, so a reload may show other values: the stand-in fails this write');
  // The first try may have landed its voice, so a refusal of the next try's first field is not sure either.
  const again = page.again(id);
  await bp.answer(refuse());
  await again;
  assert.equal(page.note().sure, false);
  assert.match(voiceWords(page.note()), /may still not be saved after 2 tries/);
  // A kept save makes it known again: the next sure refusal names that card.
  const kept = page.pick(id, EVE);
  await bp.keepAll();
  assert.equal(await kept, true);
  const two = page.pick(id, LUNA);
  await bp.answer(refuse());
  await two;
  assert.equal(voiceWords(page.note()), '“Luna 1.0x, Auto-detect” was not saved, so a reload will show Eve 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
});

test('a bot with no record of its own reads the account default, which a kept pick on another bot moves: its sure line names no card (Helix would be stale)', async () => {
  const bp = barkpark();
  const a = botId();
  const b = botId();
  const c = botId();
  // A and B have no record and read the default (Helix 1.0x); C holds its own Helix 1.0x.
  const page = pageOf(bp.server, { [a]: HELIX, [b]: HELIX, [c]: OWN_HELIX });
  // Eve on A, refused for good (Barkpark's own 429): sure, and no card named.
  const eve = page.pick(a, EVE);
  await bp.answer(refuse());
  assert.equal(await eve, false);
  assert.equal(page.note().sure, true);
  assert.equal(page.note().back, null);
  assert.equal(voiceWords(page.note()), '“Eve 1.0x, Auto-detect” was not saved: Barkpark refused it before anything was written (the stand-in fails this write)');
  // Luna 1.3x on B is kept: the account default is Luna 1.3x now, so a reload of A shows Luna 1.3x.
  const luna = page.pick(b, LUNA_13);
  await bp.keepAll();
  assert.equal(await luna, true);
  // Nova on A, refused: still sure, and it does not say a reload shows Helix 1.0x.
  const nova = page.pick(a, NOVA);
  await bp.answer(refuse());
  assert.equal(await nova, false);
  assert.equal(page.note().sure, true);
  assert.doesNotMatch(voiceWords(page.note()), /will show/);
  assert.equal(voiceWords(page.note()), '“Nova 1.0x, Auto-detect” was not saved: Barkpark refused it before anything was written (the stand-in fails this write)');
  // C holds its own record: the default moving leaves it, so its line names it.
  const onC = page.pick(c, EVE);
  await bp.answer(refuse());
  await onC;
  assert.equal(voiceWords(page.note()), '“Eve 1.0x, Auto-detect” was not saved, so a reload will show Helix 1.0x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  // A save of A kept makes A's own record known: the next sure refusal names it.
  const kept = page.pick(a, EVE_FAST);
  await bp.keepAll();
  assert.equal(await kept, true);
  const again = page.pick(a, LUNA);
  await bp.answer(refuse());
  await again;
  assert.equal(voiceWords(page.note()), '“Luna 1.0x, Auto-detect” was not saved, so a reload will show Eve 1.5x, Auto-detect: Barkpark refused it before anything was written (the stand-in fails this write)');
  assert.deepEqual(page.kept.get(a), EVE_FAST);
});

test('Try again that saves takes the line away; one press is one save while it runs', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  assert.equal(await page.again(id), false, 'no line, no Try again');
  const one = page.pick(id, EVE_FAST);
  await bp.answer(refuse());
  await one;
  const again = page.again(id);
  assert.equal(page.note().trying, true, 'Try again is marked busy while it runs');
  assert.equal(await page.again(id), false, 'a second press while it runs saves nothing');
  await bp.keepAll();
  assert.equal(await again, true);
  assert.equal(page.note(), null);
  assert.equal(bp.patches.length, 0);
  assert.deepEqual(page.card(id), EVE_FAST);
});

test('focus goes to Prompt after a saved Try again only while the button still has it', () => {
  const focused = [];
  const prompt = { focus: () => focused.push('prompt') };
  const doc = (on) => ({ activeElement: { matches: (s) => s === '.chat-error .voice-again' && on, dataset: { bot: 'uma' } }, querySelector: (s) => (s === '.convo > .composer-wrap .prompt' ? prompt : null) });
  focusAfterVoiceSaved(doc(true), 'uma');
  focusAfterVoiceSaved(doc(false), 'uma');
  assert.deepEqual(focused, ['prompt']);
  // Another bot's Try again has it: its line is not the one that goes.
  focusAfterVoiceSaved(doc(true), 'val');
  assert.deepEqual(focused, ['prompt']);
});

test('only the newest pick speaks; a newer pick takes an older line away, so its Try again cannot save the older card', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const older = page.pick(id, EVE);
  const newer = page.pick(id, EVE_FAST);
  await bp.answer(new Error(SLOW));
  await older;
  assert.ok(!page.said.some(Boolean), 'no line for the older pick');
  await bp.keepAll();
  assert.equal(await newer, true);
  assert.deepEqual(page.card(id), EVE_FAST);
  const failed = page.pick(id, LUNA);
  await bp.answer(refuse());
  await failed;
  assert.ok(page.note());
  page.pick(id, EVE);
  assert.equal(page.note(), null);
  assert.equal(await page.again(id), false);
});

test('an overtaken pick says nothing, also when another bot was opened between the two: Eve (slow), another bot and back, Luna, Eve times out: the card stays Luna, no Helix, no stray line', async () => {
  const bp = barkpark();
  const page = pageOf(bp.server);
  const id = botId();
  const eve = page.pick(id, EVE);
  assert.deepEqual(page.card(id), EVE);
  // Home key={botId}: opening another bot and this one again makes its page anew. The page asks for the bot's saver again.
  assert.equal(page.of(id), page.of(id), 'asked for again it is the same one');
  assert.notEqual(page.of(id), page.of(botId()), 'and another bot has another');
  const luna = page.pick(id, LUNA);
  assert.deepEqual(page.card(id), LUNA);
  const was = page.said.length;
  await bp.answer(new Error(SLOW)); // Eve's first PATCH: no answer within 10 s
  assert.equal(await eve, false);
  assert.deepEqual(page.card(id), LUNA, 'the card stays Luna');
  assert.notDeepEqual(page.card(id), HELIX, 'no Helix');
  assert.equal(page.said.length, was, 'an overtaken answer sets no line, takes none away and moves no focus');
  assert.ok(!page.said.some(Boolean), 'no line for Eve');
  await bp.keepAll(); // Luna, after Eve (in order)
  assert.equal(await luna, true);
  assert.deepEqual(page.card(id), LUNA);
  assert.ok(!page.said.some(Boolean));
});

test("an answer that comes when another bot is open is told as its own bot's, and another bot's pick neither silences it nor takes its line", async () => {
  const bp = barkpark();
  const uma = botId();
  const val = botId();
  const page = pageOf(bp.server);
  const eve = page.pick(uma, EVE);
  await tick();
  const held = bp.patches.shift();
  assert.deepEqual([held.id, held.field], [uma, 'voice']);
  // Val is opened, and a voice picked there and kept, before the answer for Uma is here.
  const luna = page.pick(val, LUNA);
  await bp.keepAll();
  assert.equal(await luna, true);
  assert.deepEqual(page.notes, {}, 'control: before the answer nothing is said');
  held.no(new Error(SLOW));
  assert.equal(await eve, false);
  assert.deepEqual(Object.keys(page.notes), [uma], 'a newer pick on another bot does not silence it');
  assert.equal(voiceWords(page.notes[uma], 'Uma'), `“Eve 1.0x, Auto-detect” for Uma may not have been saved, so a reload may show other values: ${SLOW}`);
  assert.equal(voiceWords(page.notes[uma]), `“Eve 1.0x, Auto-detect” may not have been saved, so a reload may show other values: ${SLOW}`, 'on its own page it names no bot');
  // One more pick on Val leaves Uma's line, and its Try again saves Uma's pick, for Uma.
  const nova = page.pick(val, NOVA);
  await bp.keepAll();
  await nova;
  assert.deepEqual(Object.keys(page.notes), [uma]);
  const again = page.again(uma);
  const p = await bp.answer('ok');
  assert.deepEqual([p.id, p.field, p.item], [uma, 'voice', 'Eve']);
  assert.equal(page.notes[uma].trying, true, 'the line stands while it runs');
  await bp.answer('ok');
  await bp.answer('ok');
  assert.equal(await again, true);
  assert.deepEqual(page.notes, {});
  assert.deepEqual([page.card(uma), page.card(val)], [EVE, NOVA]);
});

test('words: a pick back to the kept card names no card to go back to; a reason not given is said plainly', () => {
  const note = { id: 'x', wanted: HELIX, sure: true, back: HELIX, why: 'that is not a voice, speed or language the card offers', tries: 1, trying: false };
  assert.equal(voiceWords(note), '“Helix 1.0x, Auto-detect” was not saved: that is not a voice, speed or language the card offers');
  assert.equal(voiceWords({ ...note, back: null }), '“Helix 1.0x, Auto-detect” was not saved: that is not a voice, speed or language the card offers');
  assert.equal(cardWords(EVE_FAST), 'Eve 1.5x, Auto-detect');
});

test("the page wires it: no card put back, Shell and the Voice dialog untouched, the savers and their lines above the part made for each bot, saveVoice through keepFields", () => {
  const page = readFileSync(new URL('../app/src/routes/index.tsx', import.meta.url), 'utf8');
  const [above, home] = page.split('\nfunction Home(');
  assert.ok(home, 'the page has its two parts');
  assert.doesNotMatch(page, /The voice pick was not saved, so a reload will not keep it/);
  assert.match(above, /voiceSaves\.current \?\?= voiceSavers\(\s*\(id, card\) => inOrder\(`voice:\$\{id\}`, \(\) => saveVoice\(\{data: \{id, \.\.\.card\}\}\)\),\s*\(id, card\) => setVoices\(\(m\) => \(\{\.\.\.m, \[id\]: card\}\)\),\s*\(id, note\) => \{/);
  assert.equal(page.match(/\bsetVoices\(/g).length, 1, 'the card is shown by the saver, at the pick, and by nothing else');
  assert.match(above, /if \(!note\) focusAfterVoiceSaved\(document, id\)\n\s*setVoiceNotes\(\(\{\[id\]: _, \.\.\.rest\}\) => \(note \? \{\.\.\.rest, \[id\]: note\} : rest\)\)/);
  assert.match(above, /onVoice=\{\(id, now, before\) => void voiceSaves\.current!\(id\)\.pick\(id, now, before\)\}/);
  assert.match(above, /voiceNote=\{voiceNotes\[botId\]\}/);
  assert.match(above, /voiceElsewhere=\{chat\.bots\.map\(\(b\) => voiceNotes\[b\.id\]\)\.find\(\(n\) => n && n\.id !== botId\)\}/);
  assert.match(above, /onVoiceAgain=\{\(id\) => void voiceSaves\.current!\(id\)\.again\(\)\}/);
  assert.doesNotMatch(home, /voiceSavers?\(|saveVoice\(|setVoices\(/, "nothing of it goes with one bot's page");
  assert.match(home, /\{voiceWords\(note, of\)\}/);
  assert.match(home, /className="chat-retry voice-again" data-bot=\{note\.id\}[^>]*onClick=\{\(\) => onVoiceAgain\(note\.id\)\}>Try again<\/button>/);
  assert.match(home, /const voiceNote = useMemo\(\(\) => voiceLine\(ownVoice\) \?\? voiceUnreadNote, \[ownVoice, voiceUnreadNote\]\)/);
  assert.match(home, /const voiceAway = useMemo\(\(\) => voiceLine\(voiceElsewhere, voiceOf\), /, "another bot's line names it");
  assert.match(home, /\?\? chat\.notice \?\? offline \?\? voiceAway \?\? updateNote\}/, "and never hides that this bot's own computer is unreachable");
  const pick = home.slice(home.indexOf('const pickVoice = '), home.indexOf('// `of`: the bot'));
  const shell = readFileSync(new URL('../app/src/components/Shell.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(shell, /setVoice\(given\)/);
  const dialog = readFileSync(new URL('../app/src/components/overlays/VoiceDialog.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(dialog, /setVoice\(picked\)/);
  const voice = readFileSync(new URL('../app/src/chat/voice.ts', import.meta.url), 'utf8');
  // loadVoice says `own` only when all three fields are the bot's own, and the page passes its card as read.
  assert.match(voice, /const own = FIELDS\.every\(\(f\) => valid\[f\]\(/);
  assert.match(voice, /return \{\.\.\.readVoice\(value, await usual\), \.\.\.\(own \? \{own\} : \{\}\)\}/);
  assert.match(pick, /onVoice\(id, now, id === chat\.botId && !voiceUnread \? voice : null\)/);
  assert.match(above, /voice=\{voices\[botId\] \?\? voice\}/);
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
