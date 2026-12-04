// More spoken marks in English dictation (app/src/chat/dictation-words.ts, applied in Composer.tsx's
// Start voice input). A fake recognizer, put in before the page loads as dictate-marks.mjs does, hears
// "note colon" (interim) then "note colon open quote hi close quote new paragraph done" (final). With
// Language on English, Prompt reads note: "hi", then an empty line, then Done. Control: with Language
// on Danish the same words are left as heard, in one paragraph.

const SID = '00000000-0000-4000-8000-0000000005e5';
const LANGUAGE = '[role=combobox][aria-label="Language"]';
const SAID = 'note colon open quote hi close quote new paragraph done';

const FAKE = `(() => {
  window.__voice = { started: 0, stopped: 0 };
  const said = (final, words) => { const r = [{ transcript: words }]; r.isFinal = final; return { results: [r] }; };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; this.lang = ''; }
    start() {
      window.__voice.started++;
      setTimeout(() => this.onresult?.(said(false, 'note colon')), 50);
      setTimeout(() => this.onresult?.(said(true, ${JSON.stringify(SAID)})), 200);
    }
    stop() { window.__voice.stopped++; setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
})()`;

export async function dictateMoreMarks({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }) {
  const read = () => ev(([sel]) => {
    const b = document.querySelector('main [role=textbox][aria-label="Prompt"]');
    const m = document.querySelector('main button[aria-label="Start voice input"]');
    return {
      paragraphs: b ? [...b.children].map((c) => c.textContent) : null,
      prompt: b ? b.innerText.trim() : null,
      pressed: m ? m.getAttribute('aria-pressed') : 'missing',
      language: document.querySelector(sel)?.textContent.trim() ?? null,
      voice: window.__voice ? { ...window.__voice } : null,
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
  // A press, the final words, then a second press to stop; what Prompt held while listening.
  const dictate = async () => {
    const before = (await read()).voice?.stopped ?? 0;
    await press();
    await until(async () => ((await read()).paragraphs ?? []).join('|').length > 12, 3000, 'the heard words').catch(() => {});
    await wait(300);
    const got = await read();
    await press();
    await until(async () => ((await read()).voice?.stopped ?? 0) > before, 3000, 'the recognizer to stop').catch(() => {});
    await wait(200);
    return got;
  };

  await page.send('Page.enable');
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
  await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
  const start = await read();
  precondition('the live page has an empty Prompt, a Start voice input button, a Language card and the fake recognizer', start.prompt === '' && start.pressed !== 'missing' && !!start.language && !!start.voice, start);

  await pick('English');
  const english = await dictate();
  check('Language English, the fake hearing note colon open quote hi close quote new paragraph done: Prompt reads note: "hi", an empty line, then Done',
    english.language === 'English' && JSON.stringify(english.paragraphs) === JSON.stringify(['note: "hi"', '', 'Done']), english);
  await clearPrompt();

  await pick('Danish');
  const danish = await dictate();
  check('control: Language Danish, the same words are left as heard in one paragraph',
    danish.language === 'Danish' && JSON.stringify(danish.paragraphs) === JSON.stringify([SAID]), danish);

  await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await clearPrompt();
  stub.sessions = []; freshStore();
}
