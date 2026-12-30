// ⌘D is Start voice input's keys (Composer.tsx): a quick press starts the recognizer as a press on the
// button does and a second quick press stops it; held 800 ms then let go, it listens until the keyup
// and stops then (push to talk). A fake recognizer is put in before the page loads, as voice-input.mjs
// does. Control: D without ⌘ starts nothing. With the message box inert (the bot's own page over it) it starts
// nothing either, and still stops what listens.

const SID = '00000000-0000-4000-8000-0000000005e4';

const FAKE = `(() => {
  const original = window.SpeechRecognition, webkit = window.webkitSpeechRecognition;
  window.__voice = { started: 0, stopped: 0, releases: 0 };
  const released = e => { if (e.key === 'Meta') window.__voice.releases++; };
  window.addEventListener('keyup', released);
  window.__restoreVoice = () => {
    window.removeEventListener('keyup', released);
    window.SpeechRecognition = original;
    window.webkitSpeechRecognition = webkit;
    delete window.__voice;
    delete window.__restoreVoice;
  };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
    start() { window.__voice.started++; }
    stop() { window.__voice.stopped++; setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
})()`;

const META = 4;
const D = { key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };

export async function dictateKeys(ctx) {
  const { page, ev, stub, freshStore, clearPrompt } = ctx;
  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  try {
    await exercise(ctx);
  } finally {
    stub.sessions = []; freshStore();
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await ev(() => {
      document.querySelector('.bot-page button[aria-label="Close"]')?.click();
      document.querySelector('main button[aria-label="Start voice input"][aria-pressed="true"]')?.click();
      window.__restoreVoice?.();
    });
    await clearPrompt();
  }
}

async function exercise({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }) {
  const read = () => ev(() => {
    const m = document.querySelector('main button[aria-label="Start voice input"]');
    const focused = document.activeElement === document.querySelector('main .prompt');
    return { pressed: m ? m.getAttribute('aria-pressed') : 'missing', focused, voice: window.__voice ? { ...window.__voice } : null };
  });
  const matches = (s, starts, stops) => s.voice?.started === starts && s.voice.stopped === stops && s.pressed === (starts === stops ? null : 'true');
  const before = async (action, starts, stops) => {
    let state;
    await until(async () => {
      state = await read();
      return matches(state, starts, stops);
    }, 5000, action);
    return state;
  };
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdDown = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', D, META); };
  const cmdUp = async () => { await send('keyUp', D, META); await send('keyUp', CMD, 0); };
  const tap = async () => {
    try { await cmdDown(); await wait(60); } finally { await cmdUp(); }
    await wait(200);
  };

  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open'); await wait(800); await clearPrompt();
  const start = await read();
  precondition('the live page has a Start voice input button, unpressed, and the fake recognizer', start.pressed !== 'missing' && start.pressed !== 'true' && start.voice?.started === 0, start);

  // Control: D alone types or does nothing; it never starts listening.
  await send('rawKeyDown', D, 0); await send('keyUp', D, 0); await wait(200);
  const bare = await read();
  check('control: D without ⌘ starts no recognizer', bare.voice?.started === 0 && bare.pressed !== 'true', bare);
  await clearPrompt();

  await before('idle before the first tap', 0, 0);
  await tap();
  const on = await read();
  check('a quick ⌘D starts the fake recognizer and marks Start voice input pressed (aria-pressed true)', on.voice?.started === 1 && on.pressed === 'true', on);
  await before('listening before the second tap', 1, 0);
  await tap();
  const off = await read();
  check('a second quick ⌘D stops it and unpresses the button', off.voice?.stopped >= 1 && off.pressed !== 'true', off);

  await before('idle before holding ⌘D', 1, 1);
  try {
    await cmdDown();
    // Held: Chrome repeats the keydown; a repeat neither stops nor starts it again.
    await before('listening before the repeat', 2, 1);
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: META, autoRepeat: true, ...D });
    await wait(800);
    const held = await read();
    check('⌘D held 800 ms keeps listening (one start, button pressed)', held.voice?.started === 2 && held.pressed === 'true', held);
  } finally {
    await cmdUp();
  }
  await wait(200);
  const let_go = await read();
  check('let go after 800 ms, it stops on the keyup and unpresses the button', let_go.voice?.stopped > off.voice?.stopped && let_go.pressed !== 'true', let_go);

  // Under the bot's own page the message box is inert, and its button is out of sight: before, ⌘D started listening there.
  const under = async () => ({ ...(await read()), page: !!(await ev(() => !!document.querySelector('.bot-page'))), inert: await ev(() => !!document.querySelector('main .prompt')?.closest('[inert]')) });
  await ev(() => document.querySelector('aside.details button[aria-label="Bot settings"]')?.click());
  await until(async () => { const u = await under(); return u.page && u.inert; }, 3000, "the bot's own page");
  await before('idle under the bot page', 2, 2);
  await tap();
  const covered = await under();
  await ev(() => document.querySelector('.bot-page button[aria-label="Close"]')?.click());
  await until(async () => { const u = await under(); return !u.page && !u.inert; }, 3000, 'the page to close');
  await before('still idle after closing the bot page', 2, 2);
  await tap();
  const back = await under();
  check("⌘D with the bot's own page over the message box starts no recognizer (control: with the page closed the same keys start it)",
    covered.page && covered.inert && covered.voice?.started === 2 && covered.pressed !== 'true' && !back.page && !back.inert && back.voice?.started === 3 && back.pressed === 'true', { covered, back });
  // It listens now. The box turned inert under it: the same keys still end it, and start no other.
  await before('listening before making the box inert', 3, 2);
  try {
    await ev(() => { document.querySelector('main.convo').inert = true; });
    await tap();
    const ended = await under();
    check('⌘D ends a dictation that goes on as the message box turns inert, and starts no other', ended.inert && ended.pressed !== 'true' && ended.voice?.started === 3 && ended.voice?.stopped > back.voice?.stopped, { ended, back });
  } finally {
    await ev(() => { document.querySelector('main.convo').inert = false; });
  }

  // On a Mac the first release can be Meta alone. The microphone can stop and restart while both keys are down.
  const mic = () => ev(() => document.querySelector('main button[aria-label="Start voice input"]').click());
  const releaseMeta = async (n, restart) => {
    const idle = await before('idle before holding ⌘D again', n, n);
    try {
      try {
        await cmdDown();
        const downAt = await ev(() => performance.now());
        await until(async () => (await ev(() => performance.now())) - downAt >= 800, 5000, 'an 800 ms hold in the page');
        if (restart) {
          await before('the shortcut is listening before clicking stop', n + 1, n);
          await mic();
          await before('idle before clicking start', n + 1, n + 1);
          await mic();
        }
        const stops = restart ? n + 1 : n;
        const next = await before('listening before releasing ⌘', stops + 1, stops);
        precondition('Prompt has focus and ⌘ is still down', next.focused && next.voice.releases === idle.voice.releases, next);
      } finally {
        await send('keyUp', CMD, 0);
      }
      // The fake counts stop synchronously. Observe this keyup before reading the count, with D still down.
      await until(async () => (await read()).voice?.releases === idle.voice.releases + 1, 5000, 'Meta keyup');
      return restart ? await read() : await before('the button to turn off before releasing D', n + 1, n + 1);
    } finally {
      await send('keyUp', D, 0);
    }
  };
  const normal = await releaseMeta(3, false);
  check('releasing ⌘ alone ends the held recording', matches(normal, 4, 4) && normal.focused, normal);
  const restarted = await releaseMeta(4, true);
  check('releasing ⌘ leaves the button recording and Prompt focused', matches(restarted, 6, 5) && restarted.focused, restarted);
}
