// Voice chat on Auto-detect reads words mostly in Greek or Hebrew letters in that language
// (app/src/chat/speak.ts scriptTag): each utterance of a Greek reply carries lang el-GR, of a Hebrew
// one he-IL, so the browser picks a matching voice, not its English one. Control: an English reply's
// utterances carry no lang. Run inside the stand-in's open conversation (behaviour.mjs).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function speakScriptMore({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const press = () => ev((s) => document.querySelector(s)?.click(), BUTTON);
  const keys = (stub.prefs.get('barkbot.bots')?.ids ?? []).map((id) => `barkbot.voice.${id}`);
  const before = new Map(keys.map((k) => [k, stub.prefs.get(k)]));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];

  // Keep Auto-detect on every bot, open the page, stub speech, turn voice chat on, land the reply
  // `text`: each utterance's text and lang.
  const heard = async (text) => {
    keys.forEach((k) => stub.prefs.set(k, { voice: 'Helix', speed: 1, language: 'Auto-detect' }));
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
    await ev(() => {
      window.__spoken = [];
      const list = [['Alpha', 'en-US'], ['Eleni', 'el-GR'], ['Noa', 'he-IL']].map(([name, lang]) => ({ name, lang, default: false, localService: true, voiceURI: name }));
      const synth = { speak: (u) => window.__spoken.push({ text: u.text, lang: u.lang }), cancel: () => {}, speaking: false, pending: false, getVoices: () => list, addEventListener() {}, removeEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; } };
    });
    await press();
    await wait(200);
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: text } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
    return { text, spoken: await ev(() => window.__spoken ?? null) };
  };

  precondition('the stand-in knows a bot whose voice can be kept', keys.length > 0, { keys: keys.length });
  const english = await heard('Good morning. The sky is clear.');
  const greek = await heard('Καλημέρα. Ο ουρανός είναι καθαρός.');
  const hebrew = await heard('בוקר טוב. השמיים בהירים.');
  const all = (r, lang) => Array.isArray(r.spoken) && r.spoken.length > 0 && r.spoken.every((s) => s.lang === lang);
  check('with voice chat on and Auto-detect, a Greek reply\'s stub utterance has lang el-GR', all(greek, 'el-GR'), greek);
  check('with voice chat on and Auto-detect, a Hebrew reply\'s stub utterance has lang he-IL', all(hebrew, 'he-IL'), hebrew);
  check('control: with Auto-detect, an English reply\'s utterance has no lang', all(english, ''), english);

  before.forEach((v, k) => (v === undefined ? stub.prefs.delete(k) : stub.prefs.set(k, v)));
  stub.rows = [];
}
