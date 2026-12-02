// Voice chat reads a reply in the voice kept on the Voice chat card, by the rule the Voice dialog's
// Play uses (app/src/chat/speak.ts systemVoice): a name takes the system voice at its index in the
// voice list (data.ts), counted round the voices in the page's language. The stub speechSynthesis
// lists four en-US voices, so Aurora (index 3) is Delta and Helix (index 10) is Charlie.
// Control: Helix kept gives Helix's voice, not Aurora's. Run inside the stand-in's open
// conversation (behaviour.mjs, after voiceChat).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function voiceChatVoice({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const press = () => ev((s) => document.querySelector(s)?.click(), BUTTON);
  const keys = (stub.prefs.get('barkbot.bots')?.ids ?? []).map((id) => `barkbot.voice.${id}`);
  const before = new Map(keys.map((k) => [k, stub.prefs.get(k)]));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];

  // Keep `voice` on every bot, open the page, stub speech, turn voice chat on, land one reply:
  // the voice names its utterances carry.
  const heard = async (voice) => {
    keys.forEach((k) => stub.prefs.set(k, { voice, speed: 1, language: 'Auto-detect' }));
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
    await ev(() => {
      window.__spoken = [];
      const list = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
      const synth = { speak: (u) => window.__spoken.push({ text: u.text, voice: u.voice?.name ?? null }), cancel: () => {}, speaking: false, pending: false, getVoices: () => list, addEventListener() {}, removeEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; } };
    });
    await press();
    await wait(200);
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'One. Two.' } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
    return { voice, page: await ev(() => document.documentElement.lang), spoken: await ev(() => window.__spoken ?? null) };
  };

  precondition('the stand-in knows a bot whose voice can be kept', keys.length > 0, { keys: keys.length });
  const aurora = await heard('Aurora');
  const helix = await heard('Helix');
  const all = (r, name) => Array.isArray(r.spoken) && r.spoken.length === 2 && r.spoken.every((s) => s.voice === name);
  check('with voice chat on and Aurora kept, a reply\'s utterances carry the system voice Play on Aurora uses (Delta, of four en-US voices)', aurora.page === 'en' && all(aurora, 'Delta'), aurora);
  check('control: Helix kept gives Helix\'s voice (Charlie), not Aurora\'s', all(helix, 'Charlie'), helix);

  before.forEach((v, k) => (v === undefined ? stub.prefs.delete(k) : stub.prefs.set(k, v)));
  stub.rows = [];
}
