// Moving the Speed slider while a voice preview plays says that preview again at the new speed once
// the slider settles (VoiceDialog.tsx, 250 ms with no further move), the Play button still pressed.
// A stub speechSynthesis is put in the page before it loads; it keeps each spoken utterance's rate.
// Play on Helix at 1.0x, then three Right arrows on Speed (100 ms apart): one new utterance, at 1.3.
// Control: with the preview ended, the same three arrows say nothing.

const SID = '00000000-0000-4000-8000-0000000005e7';
const DIALOG = '[role=dialog][aria-label=Voice]';
const PLAY = 'button[aria-label="Play the Helix preview"]';
const SLIDER = '[role=dialog][aria-label=Voice] input[type=range][aria-label=Speed]';

const STUB = `(() => {
  const voices = ['Alpha', 'Bravo', 'Charlie'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  let pending = [];
  window.__speech = { rates: [], end() { const was = pending; pending = []; for (const u of was) u.onend?.({}); return was.length; } };
  class Utterance {
    constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
  }
  const synth = {
    getVoices: () => voices,
    speak(u) { pending.push(u); window.__speech.rates.push(u.rate); },
    cancel() { const was = pending; pending = []; for (const u of was) setTimeout(() => u.onend?.({}), 0); },
    pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

export async function speedReplay({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev(([d, p]) => ({
    dialog: !!document.querySelector(d),
    pressed: document.querySelector(p)?.getAttribute('aria-pressed') ?? null,
    speed: document.querySelector(`${d} .speed-value`)?.textContent.trim() ?? null,
    rates: window.__speech ? [...window.__speech.rates] : null,
  }), [DIALOG, PLAY]);
  const right3 = async () => {
    await ev((s) => document.querySelector(s)?.focus(), SLIDER);
    for (let i = 0; i < 3; i++) {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
      await wait(100);
    }
    await wait(700);
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
  await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
  await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
  await wait(200);

  await ev((p) => document.querySelector(p)?.click(), PLAY); await wait(250);
  const start = await read();
  precondition('the Voice dialog is open at 1.0x with the Helix preview playing once at rate 1.0', start.dialog && start.speed === '1.0x' && start.pressed === 'true' && start.rates?.length === 1 && start.rates[0] === 1, start);

  await right3();
  const moved = await read();
  check('with Helix playing at 1.0x, three Right arrows on Speed lead to one new utterance at rate 1.3 and the Play button stays pressed',
    moved.speed === '1.3x' && moved.rates?.length === 2 && moved.rates[1] === 1.3 && moved.pressed === 'true', moved);

  const ended = await ev(() => window.__speech?.end() ?? 0); await wait(250);
  await right3();
  const idle = await read();
  check('control: with the preview ended, the same three arrows move Speed to 1.6x and say nothing',
    ended === 1 && idle.speed === '1.6x' && idle.rates?.length === 2 && idle.pressed !== 'true', { ended, idle });

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.sessions = []; freshStore();
}
