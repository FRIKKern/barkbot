// The first Play in the Voice dialog after a page load speaks in the same system voice as later
// presses (VoiceDialog.tsx). Chrome lists no voices until its first voiceschanged, so the stub
// speechSynthesis here starts with an empty list and loads it 600 ms after the first getVoices (the
// dialog asks on open, for its system-voice lines), then fires voiceschanged; Play is pressed before
// that. Control: before any press nothing is spoken. Play the Helix preview:
// one utterance with a voice; stop it and Play again: the same voice.
// Then played as an iPhone, whose browser says nothing until a press has started speech (chat/first-sound.ts): the stub keeps in
// `aloud` only what such a phone would say. The press comes before the voices do, and the greeting is still heard, once.
// Control: words the page says with no press before it are not heard there.

const SID = '00000000-0000-4000-8000-0000000005e5';
const DIALOG = '[role=dialog][aria-label=Voice]';
const PLAY = 'button[aria-label="Play the Helix preview"]';

const STUB = `(() => {
  window.__speech = { said: [], aloud: [], asked: 0, loaded: false, locked: false, press: false };
  const all = ['Alpha', 'Bravo', 'Charlie'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  let voices = [];
  const heard = new Set();
  let pending = [];
  class Utterance {
    constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
  }
  const synth = {
    getVoices() {
      if (!window.__speech.asked++) setTimeout(() => { voices = all; window.__speech.loaded = true; for (const f of [...heard]) f({ type: 'voiceschanged' }); }, 600);
      return voices;
    },
    speak(u) {
      const s = window.__speech, one = { text: u.text, voice: u.voice?.name ?? null };
      s.said.push(one);
      if (s.locked && !s.press) return;
      s.locked = false;
      s.aloud.push(one);
      pending.push(u);
    },
    cancel() { const was = pending; pending = []; for (const u of was) setTimeout(() => u.onend?.({}), 0); },
    pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener(type, f) { if (type === 'voiceschanged') heard.add(f); },
    removeEventListener(type, f) { heard.delete(f); },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

/** After STUB: an iPhone, as far as the app asks, that keeps still until a press has started speech. */
const PHONE = `(() => {
  window.GestureEvent = class {};
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
  window.__speech.locked = true;
})()`;

export async function voicePreviewVoice({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev(([d, p]) => ({
    dialog: !!document.querySelector(d),
    pressed: document.querySelector(p)?.getAttribute('aria-pressed') ?? (document.querySelector(p) ? null : 'missing'),
    speech: window.__speech ? JSON.parse(JSON.stringify(window.__speech)) : null,
  }), [DIALOG, PLAY]);
  const play = async () => { await ev((p) => document.querySelector(p)?.click(), PLAY); await wait(200); };

  const dialog = async () => {
    stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
    return read();
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear();
  const start = await dialog();
  precondition('the Voice dialog is open with Play the Helix preview, and the stub speechSynthesis lists no voices yet', start.dialog && start.pressed !== 'missing' && !!start.speech && !start.speech.loaded, start);
  check('control: before any press nothing is spoken', start.speech?.said.length === 0, start);

  await play(); await wait(1000);
  const first = await read();
  await play(); await wait(200);
  await play(); await wait(400);
  const second = await read();
  const [a, b] = second.speech?.said ?? [];
  check('the first Play on Helix after a load speaks with a system voice, the same one as the next Play', first.speech?.said.length === 1 && !!a?.voice && second.speech?.said.length === 2 && a.voice === b?.voice, { first, second });

  const phone = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: PHONE });
  try {
    const there = await dialog();
    precondition('played as an iPhone: the Voice dialog is open with Play the Helix preview, no voices are listed yet, and speech waits for a press',
      there.dialog && there.pressed !== 'missing' && there.speech?.loaded === false && there.speech.locked, there);
    const unasked = await ev(() => { window.speechSynthesis.speak(new window.SpeechSynthesisUtterance('Unasked.')); return window.__speech.aloud.length; });
    // The press lasts as long as its own handlers: what waits for the voices comes after it.
    const inPress = await ev((p) => { const s = window.__speech; s.press = true; document.querySelector(p)?.click(); s.press = false; return { loaded: s.loaded, locked: s.locked }; }, PLAY);
    await wait(1200);
    const heard = await read();
    const words = (heard.speech?.aloud ?? []).filter((s) => s.text);
    check('played as an iPhone: the first Play, pressed before the voices are listed, starts speech inside the press, and the greeting is heard, once and in its voice; words with no press before them are not heard (control)',
      unasked === 0 && !inPress.loaded && !inPress.locked && words.length === 1 && words[0].text.includes('Helix') && !!words[0].voice && heard.pressed === 'true', { unasked, inPress, heard });
  } finally {
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: phone.identifier });
  }

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.sessions = []; freshStore();
}
