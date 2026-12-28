// Norwegian, listened to and read aloud. It was not in the Language list (overlays/data.ts), and on Auto-detect a
// Norwegian reply was read in the page's language: by an English voice, also on a computer with a Norwegian one
// (app/src/chat/speak.ts). Now it can be picked, for both; a computer may have the voice as nb or no; and on
// Auto-detect words that are clearly Norwegian take it. In doubt, or with no such voice, all is as it was.
// Also here, as it stands on the same stand-in: nothing is read aloud while voice input listens.
// Node only: the speech is a stand-in, so what a real voice sounds like is not tested here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { path } from './lib/data.mjs';

const source = new URL('../app/src/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    // The app's own imports leave out .ts, as vite reads them.
    if (context.parentURL?.startsWith(source) && specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier)) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
globalThis.document = { documentElement: { lang: 'en' } };
const browser = (...languages) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { language: languages[0], languages } });
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.lang = ''; this.voice = null; } };
const app = await import('../app/src/chat/speak.ts');
const { languageTags, voices } = await import('../app/src/components/overlays/data.ts');

const ENGLISH = ['Alpha', 'en-US'], BRAVO = ['Bravo', 'en-GB'], DANISH = ['Sara', 'da-DK'];
const synth = (list) => {
  const said = [], heard = new Set();
  const s = {
    said, list, getVoices: () => s.list.map(([name, lang]) => ({ name, lang, voiceURI: name })), speak: (u) => said.push([u.voice?.lang ?? null, u.lang]), cancel() {},
    addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f), arrive(l) { s.list = l; for (const f of [...heard]) f(); },
  };
  globalThis.window = { speechSynthesis: s, SpeechSynthesisUtterance: globalThis.SpeechSynthesisUtterance };
  return s;
};
/** Each sentence as [its voice's language, the language asked for]. */
const read = (text, { list, lang, voice = 'Helix', langs = ['en-US'] }) => { browser(...langs); const s = synth(list); app.speak(text, 1, lang, voice); return s.said; };

const REPLY = 'Hei! Jeg har sett på det, og alt ser bra ut. Vil du at jeg skal gjøre noe mer?';

test('Norwegian picked: a Norwegian voice reads, whether the computer calls it nb or no', () => {
  for (const tag of ['nb-NO', 'no-NO', 'nb_NO', 'no', 'nb']) {
    const said = read('Klart.', { list: [ENGLISH, BRAVO, DANISH, ['Nora', tag]], lang: languageTags.Norwegian });
    assert.deepEqual(said, [[tag, 'nb-NO']], tag);
  }
});

test('Norwegian picked: every voice name has its Norwegian voice in the Voice window too', () => {
  const s = synth([ENGLISH, ['Nora', 'no-NO'], ['Henrik', 'nb-NO']]), lines = app.voiceLines(s, languageTags.Norwegian);
  assert.equal(Object.keys(lines).length, voices.length);
  assert.deepEqual([...new Set(Object.values(lines).map((l) => l.voice))].sort(), ['Henrik · nb-NO', 'Nora · no-NO']);
});

test('Play in the Voice window greets in Norwegian, under the tag the list gives', () => {
  const dialog = readFileSync(path('app/src/components/overlays/VoiceDialog.tsx'), 'utf8');
  assert.ok(dialog.includes(`  ${languageTags.Norwegian?.split('-')[0]}: (n) => \`Hei, jeg er \${n}.\`,`));
});

test('Auto-detect: a Norwegian reply is read whole by the Norwegian voice, also in an English browser', () => {
  for (const tag of ['nb-NO', 'no-NO']) assert.deepEqual(read(REPLY, { list: [ENGLISH, BRAVO, DANISH, ['Nora', tag]] }), Array(3).fill([tag, 'nb-NO']));
  assert.deepEqual(read(REPLY, { list: [ENGLISH, ['Nora', 'nb-NO']], voice: '' }), Array(3).fill([null, 'nb-NO']));
});

test('Auto-detect with no Norwegian voice is as before: the English voice, and no language asked for', () => {
  assert.deepEqual(read(REPLY, { list: [ENGLISH] , langs: ['nb-NO'] }), Array(3).fill(['en-US', '']));
});

test('voices that come late (Chrome): the reply waits for them and then has the Norwegian one', async () => {
  browser('en-US');
  const s = synth([]);
  app.speak(REPLY, 1, undefined, 'Helix');
  assert.deepEqual(s.said, []);
  s.arrive([ENGLISH, ['Nora', 'nb-NO']]);
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(s.said, Array(3).fill(['nb-NO', 'nb-NO']));
});

// ── While voice input listens (speak.ts listens, held by Composer.tsx) nothing is read into the microphone ──
const words = (list = [ENGLISH]) => { browser('en-US'); const s = synth(list); s.speak = (u) => s.said.push(u.text); return s; };

test('what comes while voice input listens waits, and is read in order once nobody listens', () => {
  const s = words();
  const stop = app.listens();
  app.speak('One. Two.', 1);
  app.speak('Three.', 1, undefined, 'Helix');
  assert.deepEqual(s.said, []);
  const other = app.listens();
  stop(); stop();
  assert.deepEqual(s.said, [], 'one of two stopped, and stopped twice: the other listens still');
  other();
  assert.deepEqual(s.said, ['One.', 'Two.', 'Three.']);
  app.speak('Four.', 1);
  assert.deepEqual(s.said, ['One.', 'Two.', 'Three.', 'Four.'], 'with nobody listening it is read at once, as before, and nothing twice');
});

test('what waits for voice input and is hushed is never read; what comes after the hush is', () => {
  const s = words();
  const stop = app.listens();
  app.speak('Gone.', 1);
  app.hush(); // voice chat turned off, or another bot opened
  app.speak('Here.', 1);
  stop();
  assert.deepEqual(s.said, ['Here.']);
});

test('voices that come late, while voice input listens: the reply waits for both', async () => {
  const s = words([]);
  app.speak('Late.', 1, undefined, 'Helix');
  const stop = app.listens();
  s.arrive([ENGLISH]);
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(s.said, []);
  stop();
  assert.deepEqual(s.said, ['Late.']);
});

test('the message box holds it for as long as its button is pressed', () => {
  const box = readFileSync(path('app/src/components/Composer.tsx'), 'utf8');
  assert.match(box, /useEffect\(\(\) => \(listening \? listens\(\) : undefined\), \[listening\]\)/);
  assert.match(box, /pressed=\{listening \|\| undefined\}/);
});

test('a picked language wins over what the words look like', () => {
  assert.deepEqual(read(REPLY, { list: [ENGLISH, ['Nora', 'nb-NO']], lang: 'en-US', langs: ['nb-NO'] }), Array(3).fill(['en-US', 'en-US']));
});

const NORWEGIAN = [
  REPLY,
  'Hva trenger du?',
  'Takk, det er notert.',
  'Kari Nordmann har ikke svart ennå. Jeg spør igjen etter lunsj.',
  'Møtet er flyttet til torsdag klokka ti. Luna sender en ny innkalling, og du får beskjed når alle har svart.',
  'Testen feilet fordi `pnpm install` ikke var kjørt. Kjør den først, så skal bygget gå gjennom uten feil.',
  'Her er tre forslag:\n\n1. **Kort tur**: gå rundt vannet, det tar en time.\n2. **Lang tur**: ta toget til Finse.\n3. Bli hjemme og les noe godt.',
  'Eg har ikkje funne noko feil, men eg kan sjå ein gong til om du vil.',
  'Neste versjon er klar til testing.',
  'Pull request #12 er merget til main, og deploy er ferdig. Si fra hvis noe ser rart ut.',
  'Luna asks: Hva vil du gjøre først? A, Rydde i bildene. B, Skrive ferdig teksten.',
];
const NOT = [
  'I looked at it, and all is well. Do you want me to do more?',
  'The Norwegian word for thanks is takk, and hei means hi.',
  'Men at work for 20 hours. Vi and vim are editors; med school is not.',
  'Jeg har kigget på det, og det hele ser godt ud. Skal jeg gøre noget mere?',
  'Hvad vil du have? Jeg kan også hente nogle flere til dig efter mødet.',
  'Jag har tittat på det och allt ser bra ut. Vill du att jag ska göra något mer?',
  'Mötet i Oslo är klart, och Kjell gör kaffe till alla.',
  'Søren og Kjeld har skrevet, at mødet bliver flyttet. De kommer efter klokken ti, og så går vi op på kontoret.',
  'I met Bjørn, Øystein and Kjersti in Tromsø, and they are well.',
  'Kan du ta det med till mötet? Säkerheten är viktig och nästa version kommer snart.',
  'Testen kører igen, og den nye version er klar til dig.',
  'Vi ses på torsdag, det är inte långt till mötet.',
  'Ich habe es mir angesehen, und alles sieht gut aus. Er kommt um zehn, und du?',
  'Ik heb er naar gekeken en het ziet er goed uit. Wat wil je dat ik nog doe?',
  "J'ai regardé et tout va bien. Tu veux que je fasse autre chose ?",
  'Ég hef skoðað það og allt er í lagi. Viltu að ég geri meira?',
  'こんにちは。', 'Python code block.', 'OK.', '', '42',
];
test('clearly Norwegian, in any browser; and what is not, also in a Norwegian browser', () => {
  assert.deepEqual(NORWEGIAN.filter((x) => !app.norwegian(app.plainWords(x), ['en-US'])), []);
  assert.deepEqual(NOT.filter((x) => app.norwegian(app.plainWords(x), ['nb-NO', 'nn', 'en'])), []);
});

test('an English line with a Norwegian name in it is not Norwegian: the letters of a name do not decide alone', () => {
  const lines = ['Ask Kjersti Sjøberg.', 'Kjell Bjørnstad called.', 'Message from Øystein Kjærvik today.', 'Done. Øyvind Gjerde has it now.', 'Call Bjørn Åsgård at noon.'];
  for (const l of ['en-US', 'nb-NO']) assert.deepEqual(lines.filter((x) => app.norwegian(app.plainWords(x), [l, 'en'])), [], l);
  assert.deepEqual(read(lines[0], { list: [ENGLISH, ['Nora', 'nb-NO']] }), [['en-US', '']], 'and the English voice reads it');
  assert.equal(app.norwegian('Spør Kjersti Sjøberg, hun har det.', ['en-US']), true, 'a Norwegian line with the same name is');
});

test('a short Norwegian answer with none of the listed words is Norwegian by the letters of its ordinary words', () => {
  const any = ['Kjør testene på nytt.', 'Kjør på!', 'Kjøkkenet må gjøres rent først.', 'Bygget går gjennom på første forsøk.'];
  const home = ['Prøv på nytt.', 'Lørdag går fint.', 'Tre møter på tirsdag.'];
  for (const l of ['en-US', 'nb-NO']) assert.deepEqual(any.filter((x) => !app.norwegian(app.plainWords(x), [l, 'en'])), [], l);
  assert.deepEqual(home.filter((x) => !app.norwegian(app.plainWords(x), ['nb-NO', 'en'])), []);
  assert.deepEqual(home.filter((x) => app.norwegian(app.plainWords(x), ['en-US'])), [], 'could be Danish: another browser leaves it');
});

test('a line that could be Danish: a browser set to Norwegian decides, another leaves it as before', () => {
  for (const x of ['Ja, det er klart.', 'Jeg har skrevet det til Kari.']) {
    for (const l of ['nb-NO', 'no', 'nn-NO']) assert.equal(app.norwegian(x, ['en-US', l]), true, `${x} ${l}`);
    for (const l of ['en-US', 'da-DK', 'sv-SE']) assert.equal(app.norwegian(x, [l]), false, `${x} ${l}`);
  }
});

test('letters written as a letter and a ring apart are read the same', () => assert.equal(app.norwegian('Nå går det på skinner.'.normalize('NFD'), ['en-US']), true));
