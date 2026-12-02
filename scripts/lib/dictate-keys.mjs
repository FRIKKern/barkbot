// ⌘D is Start voice input's keys (Composer.tsx): a quick press starts the recognizer as a press on the
// button does and a second quick press stops it; held 800 ms then let go, it listens until the keyup
// and stops then (push to talk). A fake recognizer is put in before the page loads, as voice-input.mjs
// does. Control: D without ⌘ starts nothing.

const SID = '00000000-0000-4000-8000-0000000005e4';

const FAKE = `(() => {
  window.__voice = { started: 0, stopped: 0 };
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

export async function dictateKeys({ check, precondition, ev, open, base, page, wait, until, stub, clearPrompt, host, session, freshStore }) {
  const read = () => ev(() => {
    const m = document.querySelector('main button[aria-label="Start voice input"]');
    return { pressed: m ? m.getAttribute('aria-pressed') : 'missing', voice: window.__voice ? { ...window.__voice } : null };
  });
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const cmdDown = async () => { await send('keyDown', CMD, META); await send('rawKeyDown', D, META); };
  const cmdUp = async () => { await send('keyUp', D, META); await send('keyUp', CMD, 0); };
  const tap = async () => { await cmdDown(); await wait(60); await cmdUp(); await wait(200); };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  const start = await read();
  precondition('the live page has a Start voice input button, unpressed, and the fake recognizer', start.pressed !== 'missing' && start.pressed !== 'true' && start.voice?.started === 0, start);

  // Control: D alone types or does nothing; it never starts listening.
  await send('rawKeyDown', D, 0); await send('keyUp', D, 0); await wait(200);
  const bare = await read();
  check('control: D without ⌘ starts no recognizer', bare.voice?.started === 0 && bare.pressed !== 'true', bare);
  await clearPrompt();

  await tap();
  const on = await read();
  check('a quick ⌘D starts the fake recognizer and marks Start voice input pressed (aria-pressed true)', on.voice?.started === 1 && on.pressed === 'true', on);
  await tap();
  const off = await read();
  check('a second quick ⌘D stops it and unpresses the button', off.voice?.stopped >= 1 && off.pressed !== 'true', off);

  await cmdDown();
  // Held: Chrome repeats the keydown; a repeat neither stops nor starts it again.
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', modifiers: META, autoRepeat: true, ...D });
  await wait(800);
  const held = await read();
  check('⌘D held 800 ms keeps listening (one start, button pressed)', held.voice?.started === 2 && held.pressed === 'true', held);
  await cmdUp(); await wait(200);
  const let_go = await read();
  check('let go after 800 ms, it stops on the keyup and unpresses the button', let_go.voice?.stopped > off.voice?.stopped && let_go.pressed !== 'true', let_go);

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
