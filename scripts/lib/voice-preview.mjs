// Play on a voice in the Voice dialog speaks a sample with the browser's speech voice at the dialog's
// Speed (VoiceDialog.tsx). The build carries no test hook, so a stub speechSynthesis is put in the
// page before it loads: it keeps every utterance (its text, rate and voice) and never ends one by
// itself, so the button stays pressed until a cancel. Control: before any press nothing is spoken.
// Then Speed 1.5x and Play the Helix preview: one utterance at rate 1.5, the button pressed; a second
// press cancels it; Play again then Escape: closing the dialog cancels it too.

const SID = '00000000-0000-4000-8000-0000000005e4';
const DIALOG = '[role=dialog][aria-label=Voice]';
const PLAY = 'button[aria-label="Play the Helix preview"]';

const STUB = `(() => {
  window.__speech = { said: [], cancelled: 0 };
  const voices = ['Alpha', 'Bravo', 'Charlie'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  let pending = [];
  class Utterance {
    constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
  }
  const synth = {
    getVoices: () => voices,
    speak(u) { pending.push(u); window.__speech.said.push({ text: u.text, rate: u.rate, voice: u.voice?.name ?? null }); },
    cancel() { window.__speech.cancelled++; const was = pending; pending = []; for (const u of was) setTimeout(() => u.onend?.({}), 0); },
    pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

export async function voicePreview({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev(([d, p]) => ({
    dialog: !!document.querySelector(d),
    pressed: document.querySelector(p)?.getAttribute('aria-pressed') ?? (document.querySelector(p) ? null : 'missing'),
    speed: document.querySelector('input[type=range][aria-label=Speed]')?.getAttribute('aria-valuetext') ?? null,
    speech: window.__speech ? JSON.parse(JSON.stringify(window.__speech)) : null,
  }), [DIALOG, PLAY]);
  const key = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk }); await wait(60); };
  const openDialog = async () => {
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
    await wait(200);
  };
  const play = async () => { await ev((p) => document.querySelector(p)?.click(), PLAY); await wait(200); };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
  await openDialog();
  const start = await read();
  precondition('the Voice dialog is open at 1.0x with Play the Helix preview, and the stub speechSynthesis is in', start.dialog && start.pressed !== 'missing' && start.speed === '1.0x' && !!start.speech, start);
  check('control: before any press nothing is spoken and Play the Helix preview is not pressed', start.speech?.said.length === 0 && start.pressed !== 'true', start);

  await ev(() => document.querySelector('input[type=range][aria-label=Speed]')?.focus());
  for (let i = 0; i < 5; i++) await key('ArrowRight', 'ArrowRight', 39);
  await play();
  const on = await read();
  const u = on.speech?.said ?? [];
  check('Speed 1.5x, Play the Helix preview speaks one utterance at rate 1.5 with a system voice, and the button shows pressed', on.speed === '1.5x' && u.length === 1 && u[0].rate === 1.5 && !!u[0].voice && /Helix/.test(u[0].text) && on.pressed === 'true', on);

  const c0 = on.speech?.cancelled ?? 0;
  await play();
  const off = await read();
  check('a second press cancels it: speech cancelled, nothing more spoken, the button not pressed', (off.speech?.cancelled ?? 0) > c0 && off.speech?.said.length === 1 && off.pressed !== 'true', off);

  await play();
  const again = await read();
  const c1 = again.speech?.cancelled ?? 0;
  await key('Escape', 'Escape', 27); await wait(300);
  const closed = await read();
  check('Play then closing the dialog (Escape) cancels the preview', again.pressed === 'true' && !closed.dialog && (closed.speech?.cancelled ?? 0) > c1, { again, closed });

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.sessions = []; freshStore();
}
