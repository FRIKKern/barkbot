// A voice preview that is playing shows its Play button pressed (VoiceDialog.tsx, voice.css): filled
// in ink, with a square stop mark for the play triangle. A stub speechSynthesis is put in the page
// before it loads; it holds each utterance until the rule ends it (window.__speech.end()).
// Control: before any press Aurora's button looks like the others and shows the triangle. Then Play on
// Aurora: pressed, a background unlike the other Play buttons, a square mark; the stub ends the
// utterance and it is back to the play look.

const SID = '00000000-0000-4000-8000-0000000005e6';
const DIALOG = '[role=dialog][aria-label=Voice]';
const PLAY = 'button[aria-label="Play the Aurora preview"]';
const OTHER = 'button[aria-label="Play the Helix preview"]';

const STUB = `(() => {
  const voices = ['Alpha', 'Bravo', 'Charlie'].map((name) => ({ name, lang: 'en-US', default: false, localService: true, voiceURI: name }));
  let pending = [];
  window.__speech = { said: 0, end() { const was = pending; pending = []; for (const u of was) u.onend?.({}); return was.length; } };
  class Utterance {
    constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
  }
  const synth = {
    getVoices: () => voices,
    speak(u) { pending.push(u); window.__speech.said++; },
    cancel() { const was = pending; pending = []; for (const u of was) setTimeout(() => u.onend?.({}), 0); },
    pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

export async function voicePlaying({ check, precondition, ev, open, base, page, wait, until, stub, host, session, freshStore }) {
  const read = () => ev(([d, p, o]) => {
    const look = (b) => {
      if (!b) return null;
      const box = b.querySelector('svg path')?.getBBox();
      return {
        pressed: b.getAttribute('aria-pressed'),
        bg: getComputedStyle(b).backgroundColor,
        // The stop mark is a square; the play triangle is taller than it is wide.
        square: !!box && box.width > 0 && Math.abs(box.width - box.height) < 0.5,
      };
    };
    return {
      dialog: !!document.querySelector(d),
      aurora: look(document.querySelector(p)),
      other: look(document.querySelector(o)),
      said: window.__speech?.said ?? null,
    };
  }, [DIALOG, PLAY, OTHER]);

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800);
  await ev(() => document.querySelector('button[data-picker="voice-picker"]')?.click());
  await until(() => ev((d) => !!document.querySelector(d), DIALOG), 5000, 'the Voice dialog').catch(() => {});
  await wait(200);

  const start = await read();
  precondition('the Voice dialog is open with Play on Aurora and Helix, and the stub speechSynthesis is in', start.dialog && !!start.aurora && !!start.other && start.said === 0, start);
  check('control: before any press Aurora\'s Play button is not pressed, looks like the others and shows the play triangle', start.aurora?.pressed !== 'true' && start.aurora?.bg === start.other?.bg && start.aurora?.square === false, start);

  await ev((p) => document.querySelector(p)?.click(), PLAY); await wait(250);
  const on = await read();
  check('Play on Aurora: its button is pressed, with a background unlike the other Play buttons and a square stop mark', on.said === 1 && on.aurora?.pressed === 'true' && on.aurora?.bg !== on.other?.bg && on.aurora?.square === true, on);

  const ended = await ev(() => window.__speech?.end() ?? 0); await wait(250);
  const back = await read();
  check('when the sample ends the button is back to the play look: not pressed, the others\' background, the triangle', ended === 1 && back.aurora?.pressed !== 'true' && back.aurora?.bg === back.other?.bg && back.aurora?.square === false, { ended, back });

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  stub.sessions = []; freshStore();
}
