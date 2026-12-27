// Dictation that ends on an error says why in the composer's line (Composer.tsx onerror). A fake
// recognizer put in before the page loads fires onerror with one reason, then onend, as Chrome does.
// network: the speech-service line and an unpressed mic; no-speech: the heard-nothing line;
// language-not-supported: the cannot-listen-in line. Control: aborted (a stop we asked for) says nothing.
// On that last page: no microphone, and a browser that lets no page listen, are not called refused, and an end with no error at all is said.

const SID = '00000000-0000-4000-8000-0000000005e3';

const fake = (error) => `(() => {
  window.__voice = { started: 0, error: ${JSON.stringify(error)} };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
    start() {
      window.__voice.started++;
      setTimeout(() => { const error = window.__voice.error; if (error) this.onerror?.({ error }); this.onend?.(); }, 100);
    }
    stop() { setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
})()`;

export async function voiceErrors({ check, precondition, ev, open, base, page, wait, until, stub, click, clearPrompt, host, session, freshStore }) {
  const read = () => ev(() => {
    const m = document.querySelector('main button[aria-label="Start voice input"]');
    return { pressed: m ? m.getAttribute('aria-pressed') : 'missing', line: document.querySelector('.picture-refused')?.textContent ?? null, voice: window.__voice ?? null };
  });
  const press = async () => {
    const r = await ev(() => { const m = document.querySelector('main button[aria-label="Start voice input"]')?.getBoundingClientRect(); return m ? [m.x + m.width / 2, m.y + m.height / 2] : null; });
    if (r) await click(r[0], r[1]);
  };
  // One page load with a fake that fails on `error`; a press, then what the line and mic show.
  const run = async (error) => {
    const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: fake(error) });
    stub.hosts = host(true); stub.fleet = null; stub.rows = []; freshStore(); stub.sessions = [session(SID)]; stub.failShow.clear(); stub.opened = [];
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open').catch(() => {}); await wait(800); await clearPrompt();
    const before = await read();
    await press(); await wait(500);
    const after = { ...(await read()), before };
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    return after;
  };

  await page.send('Page.enable');
  const net = await run('network');
  precondition('the live page has a Start voice input button and the fake recognizer, and it was pressed', net.before.pressed !== 'missing' && !!net.before.voice && net.voice?.started === 1, net);
  check('a recognizer that ends on network: the line says voice input could not reach the speech service and the mic is not pressed', /could not reach the speech service/i.test(net.line ?? '') && net.pressed !== 'true', net);
  const quiet = await run('no-speech');
  check('a recognizer that ends on no-speech: the line says voice input heard nothing and the mic is not pressed', /voice input heard nothing/i.test(quiet.line ?? '') && quiet.pressed !== 'true' && quiet.voice?.started === 1, quiet);
  const tongue = await run('language-not-supported');
  check('a recognizer that ends on language-not-supported: the line says voice input cannot listen in that language in this browser', /voice input cannot listen in .+ in this browser/i.test(tongue.line ?? '') && tongue.pressed !== 'true' && tongue.voice?.started === 1, tongue);
  const asked = await run('aborted');
  check('control: a recognizer that ends on aborted shows no voice line and the mic is not pressed', asked.voice?.started === 1 && !/voice input/i.test(asked.line ?? '') && asked.pressed !== 'true', asked);
  // Pressed again on the page that is open: no new load.
  const again = async (error) => {
    await ev((e) => { window.__voice.error = e; }, error);
    const was = (await read()).voice?.started;
    await press();
    await until(async () => { const r = await read(); return r.voice?.started === was + 1 && r.pressed !== 'true' && !!r.line; }, 2000, 'the line').catch(() => {});
    return { ...(await read()), was };
  };
  const ended = (r) => r.voice?.started === r.was + 1 && r.pressed !== 'true';
  const none = await again('audio-capture');
  check('a recognizer that ends on audio-capture: the line says no microphone could be opened and how to get one, and not that it was refused', ended(none) && /could not open a microphone: connect one/.test(none.line ?? '') && !/refused/.test(none.line), none);
  const barred = await again('service-not-allowed');
  check('a recognizer that ends on service-not-allowed: the line says the browser does not allow voice input, and not that the microphone was refused', ended(barred) && /not allowed by this browser/.test(barred.line ?? '') && !/refused|microphone/.test(barred.line), barred);
  const refused = await again('not-allowed');
  check('control: a recognizer that ends on not-allowed: the line says the microphone was refused', ended(refused) && /microphone, and it was refused/.test(refused.line ?? ''), refused);
  const alone = await again(null);
  check('a recognizer the browser ends with no error: the line says voice input stopped listening', ended(alone) && /voice input stopped listening/i.test(alone.line ?? ''), alone);
  await clearPrompt();
  stub.sessions = []; freshStore();
}
