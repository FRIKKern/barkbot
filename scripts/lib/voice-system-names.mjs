// Each voice card in the Voice window names, in its hint (the card's title, which a screen reader reads as its
// description), the system voice its name is spoken with on this computer, and a name that lands on the same system voice as an earlier one reads
// 'sounds like <that name>' (VoiceDialog.tsx, systemVoice in chat/speak.ts). A stub speechSynthesis
// lists four en-US voices, Alpha to Delta: 28 names counted round four, Aurora (the 4th) takes
// Delta and Iris (the 12th) Delta too, after Aurora. Control: with no speechSynthesis no card
// has one. Until 1.11.1 (decision 0014) this was a third line on the card; the cards now hold a name and two
// words, as the oracle's, so the rule also holds that nothing else is written on them.

const SID = '00000000-0000-4000-8000-0000000005e6';
const DIALOG = '[role=dialog][aria-label=Voice]';

const FOUR = `(() => {
  const voices = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  class Utterance { constructor(text) { this.text = text; this.rate = 1; this.voice = null; } }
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

export async function voiceSystemNames({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const cards = () => ev((d) => [...document.querySelectorAll(`${d} .voice`)].map((v) => ({
    name: v.querySelector('.voice-name')?.textContent ?? null,
    system: v.querySelector('.voice-card')?.getAttribute('title') ?? null,
    lines: [...(v.querySelector('.voice-card')?.children ?? [])].map((x) => x.className),
  })), DIALOG);
  const run = async (source) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
    await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
    await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
    await wait(300);
    const got = await cards();
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return got;
  };
  const of = (list, name) => list.find((c) => c.name === name);

  await page.send('Page.enable');
  const none = await run(NONE);
  precondition('with no speechSynthesis the Voice dialog is open with its 28 voice cards', none.length === 28, none);
  check('control: with no speechSynthesis no voice card names a system voice', none.every((c) => c.system === null), none);

  const four = await run(FOUR);
  precondition('with four en-US voices the Voice dialog is open with its 28 voice cards', four.length === 28, four);
  check("with four en-US voices Aurora's card reads its system voice, Delta · en-US", of(four, 'Aurora')?.system === 'Delta · en-US', of(four, 'Aurora'));
  check('no card writes it out: a name and two words each', four.every((c) => c.lines.join() === 'voice-name,voice-line'), four.slice(0, 2));
  check("Iris lands on Delta after Aurora, so Iris's card says it sounds like Aurora", of(four, 'Iris')?.system === 'sounds like Aurora', of(four, 'Iris'));
  check('the first four names read the four voices, each its own', ['Altair', 'Ara', 'Atlas', 'Aurora'].map((n) => of(four, n)?.system).join() === 'Alpha · en-US,Bravo · en-US,Charlie · en-US,Delta · en-US', four.slice(0, 4));

  stub.sessions = []; freshStore();
}
