// Each card in the Voice dialog names the computer's own voice its name is spoken with, and a name
// that lands on the same system voice as an earlier name says 'sounds like <that name>' (VoiceDialog.tsx,
// by chat/speak.ts systemVoice: a name takes the voice at its index, round the voices in the page's
// language). A stub speechSynthesis lists four en-US voices, Alpha to Delta: Aurora (index 3) reads
// Delta, and Iris (index 11, also Delta) sounds like Aurora. Control: with no speechSynthesis the
// same dialog shows no such line on any card.

const SID = '00000000-0000-4000-8000-0000000005e6';
const DIALOG = '[role=dialog][aria-label=Voice]';

const FOUR = `(() => {
  const voices = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  class Utterance { constructor(text) { this.text = text; this.rate = 1; this.voice = null; } }
  const synth = {
    getVoices: () => voices,
    speak() {}, cancel() {}, pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

const NONE = `(() => {
  Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true, writable: true });
})()`;

export async function voiceSystemNames({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev((d) => ({
    dialog: !!document.querySelector(d),
    cards: [...document.querySelectorAll(`${d} .voice-card`)].map((c) => ({
      name: c.querySelector('.voice-name')?.textContent ?? null,
      system: c.querySelector('.voice-system')?.textContent ?? null,
      alike: c.classList.contains('alike'),
    })),
  }), DIALOG);
  const scene = async (source) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
    await wait(300);
    const seen = await read();
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return seen;
  };
  const card = (seen, name) => seen.cards.find((c) => c.name === name);

  await page.send('Page.enable');
  const none = await scene(NONE);
  precondition('with no speechSynthesis the Voice dialog opens with its 28 cards', none.dialog && none.cards.length === 28, none);
  check('control: with no speechSynthesis no card shows a system voice line', none.cards.every((c) => c.system === null && !c.alike), none);

  const four = await scene(FOUR);
  precondition('with four en-US voices the Voice dialog opens with its 28 cards', four.dialog && four.cards.length === 28, four);
  const aurora = card(four, 'Aurora');
  const iris = card(four, 'Iris');
  const altair = card(four, 'Altair');
  check("with four en-US voices Aurora's card reads Delta · en-US and Altair's Alpha · en-US", aurora?.system === 'Delta · en-US' && !aurora.alike && altair?.system === 'Alpha · en-US', { aurora, altair });
  check("Iris lands on Delta too: its card says it sounds like Aurora, dimmed", iris?.system === 'sounds like Aurora' && iris.alike, { iris });

  stub.sessions = []; freshStore();
}
