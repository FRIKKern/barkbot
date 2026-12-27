// Start voice input dictates into Prompt with the browser's speech recognition (Composer.tsx). The
// build carries no test hook, so a fake recognizer is put in the page before it loads
// (Page.addScriptToEvaluateOnNewDocument): pressed, it hears "hello" (interim) then "hello there"
// (final). A press shows hello there in Prompt with the button pressed; a second press stops the fake
// and leaves the words as a draft, unsent. Control: with no recognizer at all, the press puts nothing
// in Prompt and the line says voice input is not available, till a letter is written. Escape in Prompt while listening stops it as
// a second press does and is taken, so the details panel stays open; control: Escape with it off closes it.

const SID = '00000000-0000-4000-8000-0000000005e2';

const FAKE = `(() => {
  window.__voice = { started: 0, stopped: 0 };
  const said = (final, words) => { const r = [{ transcript: words }]; r.isFinal = final; return { results: [r] }; };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
    start() {
      window.__voice.started++;
      setTimeout(() => this.onresult?.(said(false, 'hello')), 50);
      setTimeout(() => this.onresult?.(said(true, 'hello there')), 200);
    }
    stop() { window.__voice.stopped++; setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
})()`;
const NONE = 'window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;';

export async function voiceInput({ check, precondition, ev, open, base, page, wait, until, stub, click, key, clearPrompt, host, session, freshStore }) {
  const read = () => ev(() => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    const m = document.querySelector('main button[aria-label="Start voice input"]');
    return { prompt: b ? b.innerText.trim() : null, pressed: m ? m.getAttribute('aria-pressed') : 'missing', line: document.querySelector('.picture-refused')?.textContent ?? null, voice: window.__voice ?? null };
  });
  const press = async () => {
    const r = await ev(() => { const m = document.querySelector('main button[aria-label="Start voice input"]')?.getBoundingClientRect(); return m ? [m.x + m.width / 2, m.y + m.height / 2] : null; });
    if (r) await click(r[0], r[1]);
  };
  const live = async (source) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    return identifier;
  };

  // Without the Page domain on, Chrome never runs a script added for new documents (turn-live.mjs).
  await page.send('Page.enable');
  const fake = await live(FAKE);
  const start = await read();
  precondition('the live page has an empty Prompt, a Start voice input button, and the fake recognizer', start.prompt === '' && start.pressed !== 'missing' && !!start.voice, start);
  const s0 = stub.sent.length;
  await press();
  await until(async () => (await read()).prompt === 'hello there', 3000, 'the heard words').catch(() => {});
  const on = await read();
  check('a fake recognizer saying hello there: a press puts hello there in Prompt and marks Start voice input pressed', on.prompt === 'hello there' && on.pressed === 'true' && on.voice?.started === 1, on);
  await press(); await wait(300);
  const off = { ...(await read()), sent: stub.sent.slice(s0).map((m) => m.content) };
  check('a second press stops the recognizer, unpresses the button and leaves hello there in Prompt as an unsent draft', off.voice?.stopped >= 1 && off.pressed !== 'true' && off.prompt === 'hello there' && off.sent.length === 0, off);
  await clearPrompt();

  // Escape in Prompt while listening: stops it, keeps the words, and the details panel stays open.
  const panel = () => ev(() => document.querySelector('.app')?.getAttribute('data-panel') ?? null);
  if ((await panel()) !== 'open') await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
  await until(async () => (await panel()) === 'open', 3000, 'the details panel').catch(() => {});
  const focusPrompt = () => ev(() => document.querySelector('main [role=textbox][aria-label="Prompt"]')?.focus());
  await focusPrompt();
  await press();
  await until(async () => (await read()).prompt === 'hello there', 3000, 'the heard words').catch(() => {});
  const heard = { ...(await read()), panel: await panel() };
  await focusPrompt(); await key('Escape'); await wait(300);
  const esc = { ...(await read()), panel: await panel(), heard };
  check('Escape in Prompt while listening stops the recognizer, unpresses Start voice input, keeps hello there and leaves the details panel open (control: it was listening with the panel open)',
    heard.pressed === 'true' && heard.panel === 'open' && esc.voice?.stopped >= 2 && esc.pressed !== 'true' && esc.prompt === 'hello there' && esc.panel === 'open', esc);
  await clearPrompt();
  await focusPrompt(); await key('Escape');
  await until(async () => (await panel()) === 'closed', 3000, 'the panel to close').catch(() => {});
  const shut = { panel: await panel(), pressed: (await read()).pressed };
  check('control: Escape in Prompt with Start voice input off closes the details panel', shut.panel === 'closed' && shut.pressed !== 'true', shut);
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fake });

  // Control: no recognizer in the browser.
  const none = await live(NONE);
  await press(); await wait(300);
  const bare = await read();
  check('control: no recognizer, a press puts nothing in Prompt and the line says voice input is not available', bare.prompt === '' && bare.pressed !== 'true' && /voice input is not available/i.test(bare.line ?? ''), bare);
  // It said so till the page was loaded again, over every message sent after it.
  await focusPrompt(); await page.send('Input.insertText', { text: 'h' });
  await until(async () => (await read()).line === null, 2000, 'the line to go').catch(() => {});
  const wrote = await read();
  check('that line is gone with the first letter written', bare.line !== null && wrote.prompt === 'h' && wrote.line === null, { ...wrote, said: bare.line });
  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: none });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
