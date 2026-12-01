// Moving Speed while a voice preview plays says that preview again at the new speed, once the slider
// settles (VoiceDialog.tsx: 250 ms with no further move). A stub speechSynthesis is put in the page
// before it loads; it keeps every utterance (text and rate) and never ends one by itself.
// Control: with nothing playing, three Right arrows on Speed make no utterance. Then back to 1.0x,
// Play the Helix preview, and three Right arrows: one new utterance, for Helix, at rate 1.3, and the
// Play button stays pressed.

const SID = '00000000-0000-4000-8000-0000000005e7';
const DIALOG = '[role=dialog][aria-label=Voice]';
const PLAY = 'button[aria-label="Play the Helix preview"]';
const SPEED = 'input[type=range][aria-label=Speed]';

const STUB = `(() => {
  window.__speech = { said: [], cancelled: 0 };
  const voices = ['Alpha', 'Bravo', 'Charlie'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  let pending = [];
  class Utterance {
    constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
  }
  const synth = {
    getVoices: () => voices,
    speak(u) { pending.push(u); window.__speech.said.push({ text: u.text, rate: u.rate }); },
    cancel() { window.__speech.cancelled++; const was = pending; pending = []; for (const u of was) setTimeout(() => u.onend?.({}), 0); },
    pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

export async function speedReplay({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev(([d, p, s]) => ({
    dialog: !!document.querySelector(d),
    pressed: document.querySelector(p)?.getAttribute('aria-pressed') ?? (document.querySelector(p) ? null : 'missing'),
    speed: document.querySelector(s)?.getAttribute('aria-valuetext') ?? null,
    speech: window.__speech ? JSON.parse(JSON.stringify(window.__speech)) : null,
  }), [DIALOG, PLAY, SPEED]);
  const key = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk }); await wait(60); };
  const arrows = async (k, code, vk, n) => {
    await ev((s) => document.querySelector(s)?.focus(), SPEED);
    for (let i = 0; i < n; i++) await key(k, code, vk);
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
  await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
  await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
  await wait(200);

  const start = await read();
  precondition('the Voice dialog is open at 1.0x with Play the Helix preview, and the stub speechSynthesis is in', start.dialog && start.pressed !== 'missing' && start.speed === '1.0x' && !!start.speech, start);

  // Control: nothing playing, the slider only moves.
  await arrows('ArrowRight', 'ArrowRight', 39, 3); await wait(600);
  const idle = await read();
  check('control: with nothing playing, three Right arrows on Speed move it to 1.3x and make no utterance', idle.speed === '1.3x' && idle.speech?.said.length === 0 && idle.pressed !== 'true', idle);

  await arrows('ArrowLeft', 'ArrowLeft', 37, 3); await wait(600);
  await ev((p) => document.querySelector(p)?.click(), PLAY); await wait(200);
  const on = await read();
  precondition('back at 1.0x, Play the Helix preview speaks one utterance at rate 1 and shows pressed', on.speed === '1.0x' && on.speech?.said.length === 1 && on.speech.said[0].rate === 1 && on.pressed === 'true', on);

  await arrows('ArrowRight', 'ArrowRight', 39, 3); await wait(600);
  const moved = await read();
  const u = moved.speech?.said ?? [];
  check('with Helix playing at 1.0x, three Right arrows on Speed lead to one new utterance, for Helix, at rate 1.3, and the Play button stays pressed', moved.speed === '1.3x' && u.length === 2 && u[1].rate === 1.3 && /Helix/.test(u[1].text) && moved.pressed === 'true', moved);

  await key('Escape', 'Escape', 27); await wait(300);
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.sessions = []; freshStore();
}
