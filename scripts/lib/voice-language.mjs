// Start voice input listens in the language picked in the Voice row's window (Composer.tsx, its lang
// prop from overlays/data.ts languageTags). A fake recognizer, put in before the page loads, keeps
// the lang it was started with. Control first: with Language on Auto-detect a press starts it with
// the page's navigator.language. Then Danish is picked in the window: a press starts it with da-DK.

import { voiceCard } from './voice-card.mjs';

const SID = '00000000-0000-4000-8000-0000000005e3';

const FAKE = `(() => {
  window.__voice = { started: 0, langs: [] };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; this.lang = ''; }
    start() { window.__voice.started++; window.__voice.langs.push(this.lang); }
    stop() { setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
})()`;

export async function voiceLanguage({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }) {
  const voice = voiceCard({ ev, until });
  let language = null; // what the window's Language row last said
  const read = async () => ({ language, ...(await ev(() => ({
    pressed: ((m) => (m ? m.getAttribute('aria-pressed') : 'missing'))(document.querySelector('main button[aria-label="Start voice input"]')),
    voice: window.__voice ?? null,
    browser: navigator.language,
  }))) });
  const at = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const clickOn = async (sel) => { const p = await at(sel); if (p) await click(p[0], p[1]); };
  const press = () => clickOn('main button[aria-label="Start voice input"]');
  // A press starts the fake; a second press stops it, so the next press starts it again.
  const listen = async () => {
    const before = (await read()).voice?.started ?? 0;
    await press();
    await until(async () => ((await read()).voice?.started ?? 0) > before, 3000, 'the recognizer to start').catch(() => {});
    const got = await read();
    await press(); await wait(200);
    return { ...got, lang: got.voice?.langs?.at(-1) ?? null };
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  language = (await voice.read()).language;
  const start = await read();
  precondition('the live page has a Start voice input button, the fake recognizer, and Language reading Auto-detect', start.pressed !== 'missing' && !!start.voice && start.language === 'Auto-detect', start);

  const auto = await listen();
  check('control: Language Auto-detect, Start voice input starts the recognizer with the page\'s navigator.language', !!auto.browser && auto.lang === auto.browser, auto);

  language = await voice.pickLanguage('Danish');
  const danish = await listen();
  check('Language Danish: Start voice input starts the recognizer with lang da-DK', danish.language === 'Danish' && danish.lang === 'da-DK', danish);

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
