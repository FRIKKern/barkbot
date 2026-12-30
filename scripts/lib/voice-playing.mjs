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
  let previous;
  window.__speech = {
    said: 0, stopped: 0,
    held: () => pending.map((u) => u.text),
    end() { const was = pending; pending = []; for (const u of was) u.onend({}); return was.length; },
    fail(error) { const was = pending; pending = []; for (const u of was) u.onerror({ error }); return was.length; },
    late() { const old = previous; previous = null; old.onerror({ error: 'synthesis-failed' }); return old.text; },
  };
  class Utterance {
    constructor(text) { this.text = text; this.rate = 1; this.voice = null; this.onend = null; this.onerror = null; }
  }
  const synth = {
    getVoices: () => voices,
    speak(u) { pending.push(u); window.__speech.said++; },
    cancel() {
      if (!pending.length) return;
      previous = pending[0];
      window.__speech.stopped += window.__speech.fail('canceled');
    },
    pause() {}, resume() {}, speaking: false, pending: false, paused: false,
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
})()`;

export async function voicePlaying(args) {
  const { page, open, base, stub, host, session } = args;
  const scene = { hosts: host(true), fleet: null, rows: [], prefs: new Map(), sessions: [session(SID)], failShow: new Map(), opened: [] };
  const saved = Object.fromEntries(Object.keys(scene).map((k) => [k, stub[k]]));
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB });
  try {
    Object.assign(stub, scene);
    await exercise(args);
  } finally {
    try {
      await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      await open(`${base}/`); // Discard the injected speech objects and any held utterance.
    } finally {
      Object.assign(stub, saved);
    }
  }
}

async function exercise({ check, precondition, ev, open, base, until, stub }) {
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
    const dialog = document.querySelector(d);
    const line = dialog?.querySelector('[role=status]');
    const r = line?.getBoundingClientRect(), box = dialog?.getBoundingClientRect();
    return {
      dialog: !!dialog,
      line: line?.textContent ?? '',
      visible: !!r && line.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.width > 0 && r.height > 0 &&
        r.left >= Math.max(0, box.left) && r.right <= Math.min(innerWidth, box.right) &&
        r.top >= Math.max(0, box.top) && r.bottom <= Math.min(innerHeight, box.bottom) && line.scrollWidth <= line.clientWidth,
      height: box?.height, lineHeight: line && parseFloat(getComputedStyle(line).lineHeight),
      held: window.__speech.held(), stopped: window.__speech.stopped,
      aurora: look(document.querySelector(p)),
      other: look(document.querySelector(o)),
      said: window.__speech?.said ?? null,
    };
  }, [DIALOG, PLAY, OTHER]);

  const state = async (what, matches) => {
    let s;
    await until(async () => matches(s = await read()), 10000, what);
    return s;
  };
  const playing = (s, name) => s.held.length === 1 && s.held[0].includes(name) &&
    s.aurora?.pressed === (name === 'Aurora' ? 'true' : null) && s.other?.pressed === (name === 'Helix' ? 'true' : null);
  const idle = (s) => s.dialog && !s.held.length && s.aurora?.pressed === null && s.other?.pressed === null;
  const press = async (name, from = null) => {
    const before = await read();
    precondition(`before playing ${name}`, from ? playing(before, from) : idle(before), before);
    await ev((p) => document.querySelector(p).click(), name === 'Aurora' ? PLAY : OTHER);
    return state(`a new held ${name} preview`, (s) => s.said === before.said + 1 && playing(s, name));
  };
  const finish = async (name, error) => {
    const before = await read();
    precondition(`one held ${name} preview before ${error ?? 'end'}`, playing(before, name) && !before.line, before);
    const count = await ev((e) => e ? window.__speech.fail(e) : window.__speech.end(), error ?? null);
    precondition('the event reached exactly one preview', count === 1, { count });
    return state('both buttons back to Play', (s) => idle(s) && s.said === before.said);
  };

  await open(`${base}/`);
  await until(() => stub.opened.includes(SID), 15000, 'the conversation to open');
  await until(() => ev(() => !!document.querySelector('button[data-picker="voice-picker"]:enabled')), 10000, 'the Voice picker');
  await ev(() => document.querySelector('button[data-picker="voice-picker"]').click());
  const start = await state('Voice with both Play buttons', idle);
  precondition('the Voice dialog is open with Play on Aurora and Helix, and the stub speechSynthesis is in', start.dialog && !!start.aurora && !!start.other && start.said === 0, start);
  check('control: before any press Aurora\'s Play button is not pressed, looks like the others and shows the play triangle', start.aurora?.pressed !== 'true' && start.aurora?.bg === start.other?.bg && start.aurora?.square === false, start);

  const on = await press('Aurora');
  check('Play on Aurora: its button is pressed, with a background unlike the other Play buttons and a square stop mark', on.said === 1 && on.aurora?.pressed === 'true' && on.aurora?.bg !== on.other?.bg && on.aurora?.square === true, on);

  const ended = await ev(() => window.__speech.end());
  const back = await state('the first sample to end', idle);
  check('when the sample ends the button is back to the play look: not pressed, the others\' background, the triangle', ended === 1 && back.aurora?.pressed !== 'true' && back.aurora?.bg === back.other?.bg && back.aurora?.square === false, { ended, back });

  precondition('the first sample ended without a warning', ended === 1 && !back.line, back);
  const held = await press('Aurora');
  const failed = await finish('Aurora', 'synthesis-failed');
  check('a failed preview names Aurora in a visible live line, offers another try and restores Play',
    failed.line === "Can't play Aurora. Try again." && failed.visible && failed.height <= held.height + failed.lineHeight &&
    failed.aurora.square === false && failed.aurora.bg === failed.other.bg, failed);

  const beforeRetry = await read();
  const retry = await press('Aurora');
  const done = await finish('Aurora');
  check('retry clears the line while Aurora plays and a normal end leaves it clear',
    beforeRetry.line === "Can't play Aurora. Try again." && !retry.line && !done.line && idle(done), { beforeRetry, retry, done });

  for (const error of ['canceled', 'interrupted']) {
    await press('Aurora');
    const quiet = await finish('Aurora', error);
    check(`a browser reporting ${error} restores Play without a warning`, idle(quiet) && !quiet.line, quiet);
  }

  const stop = await press('Aurora');
  precondition('Aurora alone is playing without a warning before Stop', playing(stop, 'Aurora') && !stop.line, stop);
  await ev((p) => document.querySelector(p).click(), PLAY);
  const off = await state('Stop to cancel Aurora', (s) => idle(s) && s.stopped === stop.stopped + 1);
  check('stopping Aurora leaves no warning', off.said === stop.said && !off.line, off);

  const first = await press('Aurora');
  precondition('no warning before replacing Aurora', !first.line, first);
  const next = await press('Helix', 'Aurora');
  precondition('Helix replaced exactly one sample', next.stopped === first.stopped + 1 && !next.line, next);
  const old = await ev(() => window.__speech.late());
  const last = await finish('Helix');
  check('a late failure from replaced Aurora leaves Helix to finish without a warning', old.includes('Aurora') && !last.line && idle(last), { old, last });
}
