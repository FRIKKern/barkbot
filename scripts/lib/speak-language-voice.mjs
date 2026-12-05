// Voice chat reads a reply in a voice of the bot's language (app/src/chat/speak.ts systemVoice): the
// kept voice name is counted round the system voices of the Voice chat card's language, not the page's.
// With Auto-detect, words mostly in one script (scriptTag) take that script's language. The stub
// speechSynthesis lists two en-US and two ja-JP voices. Control: Auto-detect with an English reply
// keeps an en-US voice. Run inside the stand-in's open conversation (behaviour.mjs, after voiceChatVoice).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function speakLanguageVoice({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const press = () => ev((s) => document.querySelector(s)?.click(), BUTTON);
  const keys = (stub.prefs.get('barkbot.bots')?.ids ?? []).map((id) => `barkbot.voice.${id}`);
  const before = new Map(keys.map((k) => [k, stub.prefs.get(k)]));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];

  // Keep Helix in `language` on every bot, open the page, stub speech, turn voice chat on, land the
  // reply `text`: each utterance's lang and its voice's name and lang.
  const heard = async (language, text) => {
    keys.forEach((k) => stub.prefs.set(k, { voice: 'Helix', speed: 1, language }));
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
    await ev(() => {
      window.__spoken = [];
      const list = [['Alpha', 'en-US'], ['Bravo', 'en-US'], ['Hana', 'ja-JP'], ['Sora', 'ja-JP']].map(([name, lang]) => ({ name, lang, default: false, localService: true, voiceURI: name }));
      const synth = { speak: (u) => window.__spoken.push({ text: u.text, lang: u.lang, voice: u.voice?.name ?? null, voiceLang: u.voice?.lang ?? null }), cancel: () => {}, speaking: false, pending: false, getVoices: () => list, addEventListener() {}, removeEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; } };
    });
    await press();
    await wait(200);
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: text } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
    return { language, text, page: await ev(() => document.documentElement.lang), spoken: await ev(() => window.__spoken ?? null) };
  };

  precondition('the stand-in knows a bot whose voice can be kept', keys.length > 0, { keys: keys.length });
  const japanese = await heard('Japanese', 'One. Two.');
  const english = await heard('Auto-detect', 'One. Two.');
  const detected = await heard('Auto-detect', 'こんにちは。 今日は晴れです。');
  const all = (r, lang) => Array.isArray(r.spoken) && r.spoken.length > 0 && r.spoken.every((s) => s.voiceLang === lang);
  check('with Japanese kept and a stub listing two en-US and two ja-JP voices, a reply\'s utterances carry a ja-JP voice', all(japanese, 'ja-JP') && japanese.spoken.every((s) => s.lang === 'ja-JP'), japanese);
  check('control: Auto-detect with an English reply keeps an en-US voice', english.page === 'en' && all(english, 'en-US'), english);
  check('Auto-detect with a reply written in Japanese takes a ja-JP voice', all(detected, 'ja-JP') && detected.spoken.every((s) => s.lang === 'ja-JP'), detected);

  before.forEach((v, k) => (v === undefined ? stub.prefs.delete(k) : stub.prefs.set(k, v)));
  stub.rows = [];
}
