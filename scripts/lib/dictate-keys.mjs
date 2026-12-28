// ⌘D is Start voice input's keys (Composer.tsx): a quick press starts the recognizer as a press on the
// button does and a second quick press stops it; held 800 ms then let go, it listens until the keyup
// and stops then (push to talk). A fake recognizer is put in before the page loads, as voice-input.mjs
// does. Control: D without ⌘ starts nothing. With the message box inert (the bot's own page over it) it starts
// nothing either, and still stops what listens.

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

  // Under the bot's own page the message box is inert, and its button is out of sight: before, ⌘D started listening there.
  const under = async () => ({ ...(await read()), page: !!(await ev(() => !!document.querySelector('.bot-page'))), inert: await ev(() => !!document.querySelector('main .prompt')?.closest('[inert]')) });
  await ev(() => document.querySelector('aside.details button[aria-label="Bot settings"]')?.click());
  await until(async () => { const u = await under(); return u.page && u.inert; }, 3000, "the bot's own page").catch(() => {});
  await tap();
  const covered = await under();
  await ev(() => document.querySelector('.bot-page button[aria-label="Close"]')?.click());
  await until(async () => { const u = await under(); return !u.page && !u.inert; }, 3000, 'the page to close').catch(() => {});
  await tap();
  const back = await under();
  check("⌘D with the bot's own page over the message box starts no recognizer (control: with the page closed the same keys start it)",
    covered.page && covered.inert && covered.voice?.started === 2 && covered.pressed !== 'true' && !back.page && !back.inert && back.voice?.started === 3 && back.pressed === 'true', { covered, back });
  // It listens now. The box turned inert under it: the same keys still end it, and start no other.
  await ev(() => { document.querySelector('main.convo').inert = true; });
  await tap();
  const ended = await under();
  await ev(() => { document.querySelector('main.convo').inert = false; });
  check('⌘D ends a dictation that goes on as the message box turns inert, and starts no other', ended.inert && ended.pressed !== 'true' && ended.voice?.started === 3 && ended.voice?.stopped > back.voice?.stopped, { ended, back });

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
