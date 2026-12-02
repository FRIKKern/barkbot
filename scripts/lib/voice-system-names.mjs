// Each card in the Voice dialog names, under its line, the system voice its name is spoken with on
// this computer, and a name that lands on the same system voice as an earlier one says
// "sounds like <name>" (VoiceDialog.tsx, systemVoice in chat/speak.ts). A stub speechSynthesis lists
// four en-US voices, so 28 names go round four: Aurora (the 4th) reads Delta, and Iris (the 12th)
// lands on Delta too and sounds like Aurora. Control: with no speechSynthesis no card shows the line.

const SID = '00000000-0000-4000-8000-0000000005e6';
const DIALOG = '[role=dialog][aria-label=Voice]';

const FOUR = `(() => {
  const all = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  class Utterance { constructor(text) { this.text = text; this.rate = 1; this.voice = null; } }
  const synth = {
    getVoices() { return all; },
    speak() {}, cancel() {}, pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

const NONE = `(() => {
  Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true, writable: true });
})()`;

export async function voiceSystemNames({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev((d) => {
    const cards = [...document.querySelectorAll(`${d} .voice-card`)];
    const line = (n) => cards.find((c) => c.querySelector('.voice-name')?.textContent === n)?.querySelector('.voice-system')?.textContent ?? null;
    return {
      dialog: !!document.querySelector(d),
      cards: cards.length,
      lines: cards.filter((c) => c.querySelector('.voice-system')).length,
      altair: line('Altair'),
      aurora: line('Aurora'),
      iris: line('Iris'),
    };
  }, DIALOG);
  const visit = async (source) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
    await wait(1300);
    const got = await read();
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return got;
  };

  await page.send('Page.enable');
  const none = await visit(NONE);
  precondition('with no speechSynthesis the Voice dialog is open with its 28 cards', none.dialog && none.cards === 28, none);
  check('control: with no speechSynthesis no card shows a system voice line', none.lines === 0, none);

  const four = await visit(FOUR);
  precondition('with four en-US voices the Voice dialog is open with its 28 cards', four.dialog && four.cards === 28, four);
  check('with four en-US voices every card shows a system voice line', four.lines === 28, four);
  check("Aurora's card reads its system voice, Delta · en-US", four.aurora === 'Delta · en-US', four);
  check("Iris's card says it sounds like Aurora, the earlier name on the same voice", four.iris === 'sounds like Aurora', four);
  check("Altair's card reads Alpha · en-US, not a sounds-like", four.altair === 'Alpha · en-US', four);

  stub.sessions = []; freshStore();
}
