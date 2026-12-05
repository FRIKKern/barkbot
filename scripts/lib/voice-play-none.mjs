// In a browser that cannot speak, each Play button in the Voice dialog is off (aria-disabled) and its
// description names the missing speech (VoiceDialog.tsx `mute`); a press there did nothing before,
// with no sign why. With window.speechSynthesis removed by an init script: all 28 Play buttons are
// disabled with that description, and a press on Aurora's leaves it unpressed. Control: with a stub
// speechSynthesis Play is on, has no description, and a press on Aurora shows it pressed.

const SID = '00000000-0000-4000-8000-0000000005e6';
const DIALOG = '[role=dialog][aria-label=Voice]';
const PLAY = 'button[aria-label="Play the Aurora preview"]';

const STUB = `(() => {
  const voices = ['Alpha', 'Bravo'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  class Utterance { constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; } }
  const synth = {
    getVoices: () => voices, speak() {}, cancel() {}, pause() {}, resume() {},
    speaking: false, pending: false, paused: false, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

const NONE = `(() => {
  Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true, writable: true });
})()`;

export async function voicePlayNone({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const plays = () => ev((d) => [...document.querySelectorAll(`${d} button.play`)].map((b) => ({
    label: b.getAttribute('aria-label'),
    disabled: b.getAttribute('aria-disabled'),
    description: b.getAttribute('aria-description'),
    pressed: b.getAttribute('aria-pressed'),
  })), DIALOG);
  const run = async (source) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
    await wait(300);
    const before = await plays();
    await ev((p) => document.querySelector(p)?.click(), PLAY); await wait(250);
    const after = await plays();
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return { before, aurora: after.find((b) => b.label === 'Play the Aurora preview') ?? null };
  };
  const names = (d) => typeof d === 'string' && /speech/i.test(d);

  await page.send('Page.enable');
  const on = await run(STUB);
  precondition('with a stub speechSynthesis the Voice dialog is open with its 28 Play buttons', on.before.length === 28, on.before);
  check('control: with a stub speechSynthesis every Play button is on, with no description of missing speech', on.before.every((b) => b.disabled !== 'true' && !names(b.description)), on.before);
  check('control: with a stub speechSynthesis Play on Aurora presses and shows pressed', on.aurora?.pressed === 'true', on.aurora);

  const none = await run(NONE);
  precondition('with no speechSynthesis the Voice dialog is open with its 28 Play buttons', none.before.length === 28, none.before);
  check('with no speechSynthesis every Play button is disabled with a description naming the missing speech', none.before.every((b) => b.disabled === 'true' && names(b.description)), none.before);
  check('with no speechSynthesis a press on Aurora\'s Play leaves it unpressed', none.aurora?.pressed !== 'true' && none.aurora?.disabled === 'true', none.aurora);

  stub.sessions = []; freshStore();
}
