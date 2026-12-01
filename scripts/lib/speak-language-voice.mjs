// Voice chat reads a reply in a voice of the bot's language, not the page's (app/src/chat/speak.ts
// systemVoice): the stub speechSynthesis lists two en-US and two ja-JP voices; with Japanese kept, a
// reply's utterances carry a ja-JP voice. Auto-detect takes the reply's script: an English reply keeps
// an en-US voice (control), a Japanese one takes ja-JP. Run inside the stand-in's open conversation
// (behaviour.mjs, after voiceChatVoice).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function speakLanguageVoice({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const press = () => ev((s) => document.querySelector(s)?.click(), BUTTON);
  const keys = (stub.prefs.get('barkbot.bots')?.ids ?? []).map((id) => `barkbot.voice.${id}`);
  const before = new Map(keys.map((k) => [k, stub.prefs.get(k)]));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];

  // Keep `language` on every bot, open the page, stub speech, turn voice chat on, land `words`:
  // the voices (name and language) its utterances carry.
  const heard = async (language, words) => {
    keys.forEach((k) => stub.prefs.set(k, { voice: 'Helix', speed: 1, language }));
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
    await ev(() => {
      window.__spoken = [];
      const list = [['Alpha', 'en-US'], ['Bravo', 'en-US'], ['Kyoko', 'ja-JP'], ['Otoya', 'ja-JP']].map(([name, lang]) => ({ name, lang, default: false, localService: true, voiceURI: name }));
      const synth = { speak: (u) => window.__spoken.push({ text: u.text, lang: u.lang, voice: u.voice?.lang ?? null }), cancel: () => {}, speaking: false, pending: false, getVoices: () => list, addEventListener() {}, removeEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; } };
    });
    await press();
    await wait(200);
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
    return { language, page: await ev(() => document.documentElement.lang), spoken: await ev(() => window.__spoken ?? null) };
  };

  precondition('the stand-in knows a bot whose language can be kept', keys.length > 0, { keys: keys.length });
  const ja = await heard('Japanese', 'One. Two.');
  const autoEn = await heard('Auto-detect', 'The report is ready. It took a minute.');
  const autoJa = await heard('Auto-detect', '報告書ができました。\n\n一分かかりました。');
  const all = (r, lang) => Array.isArray(r.spoken) && r.spoken.length === 2 && r.spoken.every((s) => s.voice === lang);
  check('with voice chat on and Japanese kept, a reply\'s utterances carry a ja-JP voice (of two en-US and two ja-JP), on an English page', ja.page === 'en' && all(ja, 'ja-JP') && ja.spoken.every((s) => s.lang === 'ja-JP'), ja);
  check('control: Auto-detect with an English reply keeps an en-US voice', all(autoEn, 'en-US'), autoEn);
  check('Auto-detect with a reply written in Japanese takes a ja-JP voice', all(autoJa, 'ja-JP') && autoJa.spoken.every((s) => s.lang === 'ja-JP'), autoJa);

  before.forEach((v, k) => (v === undefined ? stub.prefs.delete(k) : stub.prefs.set(k, v)));
  stub.rows = [];
}
