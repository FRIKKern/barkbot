// Spoken punctuation in English dictation (Composer.tsx with chat/dictation-words.ts). A fake
// recognizer, put in before the page loads as voice-input.mjs does, hears "hello comma" (interim) then
// "hello comma world period new line next" (final). With Language English on the Voice chat card,
// Prompt shows hello, while interim and then hello, world. and Next as a second paragraph. Control: with
// Language Danish the same words are left as heard, in one paragraph.

const SID = '00000000-0000-4000-8000-0000000005e5';
const LANGUAGE = '[role=combobox][aria-label="Language"]';

const FAKE = `(() => {
  window.__voice = { started: 0, stopped: 0 };
  const said = (final, words) => { const r = [{ transcript: words }]; r.isFinal = final; return { results: [r] }; };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; this.lang = ''; }
    start() {
      window.__voice.started++;
      setTimeout(() => this.onresult?.(said(false, 'hello comma')), 50);
      setTimeout(() => this.onresult?.(said(true, 'hello comma world period new line next')), 1200);
    }
    stop() { window.__voice.stopped++; setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
})()`;

export async function dictateMarks({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }) {
  const read = () => ev(([sel]) => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    const m = document.querySelector('main button[aria-label="Start voice input"]');
    return {
      prompt: b ? b.innerText.trim() : null,
      paragraphs: b ? [...b.querySelectorAll('p')].map((p) => p.textContent) : null,
      pressed: m ? m.getAttribute('aria-pressed') : 'missing',
      language: document.querySelector(sel)?.textContent.trim() ?? null,
      voice: window.__voice ?? null,
    };
  }, [LANGUAGE]);
  const at = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const clickOn = async (sel) => { const p = await at(sel); if (p) await click(p[0], p[1]); };
  const press = () => clickOn('main button[aria-label="Start voice input"]');
  const pick = async (name) => {
    await clickOn(LANGUAGE);
    await until(() => ev((n) => [...document.querySelectorAll('[role=option]')].some((o) => o.textContent.trim() === n), name), 5000, 'the Language list').catch(() => {});
    await ev((n) => [...document.querySelectorAll('[role=option]')].find((o) => o.textContent.trim() === n)?.click(), name);
    await until(async () => (await read()).language === name, 5000, `Language to read ${name}`).catch(() => {});
  };
  // A press starts the fake; the words are read once the final result is in, then a second press stops it.
  const dictate = async (interim) => {
    await clearPrompt();
    const before = (await read()).voice?.started ?? 0;
    await press();
    let early = null;
    if (interim) {
      await until(async () => (await read()).prompt === interim, 1000, 'the interim words').catch(() => {});
      early = (await read()).prompt;
    }
    await until(async () => /next/i.test((await read()).prompt ?? ''), 4000, 'the final words').catch(() => {});
    const got = { ...(await read()), early, began: ((await read()).voice?.started ?? 0) > before };
    await press(); await wait(200);
    return got;
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  const start = await read();
  precondition('the live page has an empty Prompt, a Start voice input button, the fake recognizer and a Language picker', start.prompt === '' && start.pressed !== 'missing' && !!start.voice && start.language !== null, start);

  await pick('English');
  const en = await dictate('hello,');
  check('Language English, the fake recognizer hearing hello comma world period new line next: Prompt shows hello, while interim, then reads hello, world. with Next on its own line',
    en.began && en.language === 'English' && en.early === 'hello,' && JSON.stringify(en.paragraphs) === JSON.stringify(['hello, world.', 'Next']), en);

  await pick('Danish');
  const da = await dictate(null);
  check('control: Language Danish, the same heard words are left as heard in one paragraph',
    da.began && da.language === 'Danish' && da.prompt === 'hello comma world period new line next' && da.paragraphs?.length === 1, da);

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
