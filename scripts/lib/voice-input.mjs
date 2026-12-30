// Start voice input dictates into Prompt with the browser's speech recognition (Composer.tsx). The
// build carries no test hook, so a fake recognizer is put in the page before it loads
// (Page.addScriptToEvaluateOnNewDocument): pressed, it hears "hello" (interim) then "hello there"
// (final). A press shows hello there in Prompt with the button pressed; a second press stops the fake
// and leaves the words as a draft, unsent. Control: with no recognizer at all, the press puts nothing
// in Prompt and the line says voice input is not available, till a letter is written. Escape in Prompt while listening stops it as
// a second press does and is taken, so the details panel stays open; control: Escape with it off closes it.
// Written while it listens: letters go on after the heard words, and no word heard later takes them away.
// Dictated on a line opened with Shift+Enter: the words stand on that line, with no empty one before them.

import { voiceTips } from './voice-chat.mjs';

const SID = '00000000-0000-4000-8000-0000000005e2';

export function fakeRecognizer() {
  window.__voice = { started: 0, stopped: 0 };
  const said = (final, words) => { const r = [{ transcript: words }]; r.isFinal = final; return { results: [r] }; };
  class Fake {
    constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
    start() {
      window.__voice.started++;
      window.__hear = (...all) => this.onresult?.({ results: all.map(([words, final]) => said(final, words).results[0]) }); // more, as the rule asks for it
      if (window.__lang) this.lang = window.__lang; // as if that language was picked
      if (window.__quiet) return; // it hears nothing till the rule says so
      setTimeout(() => this.onresult?.(said(false, 'hello')), 50);
      setTimeout(() => this.onresult?.(said(true, 'hello there')), 200);
    }
    stop() { window.__voice.stopped++; setTimeout(() => this.onend?.(), 20); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = Fake;
  window.webkitSpeechRecognition = Fake;
}
const NONE = 'window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;';

export async function voiceInput(args) {
  const { check, precondition, ev, open, base, page, wait, until, stub, click, windowFocus, key, clearPrompt, host, session, freshStore } = args;
  const hover = voiceTips(args, 'Start voice input', 'Click or hold ⌘D to dictate', 'Stop dictation');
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
    await open(`${base}/`); await until(() => stub.opened.includes(SID), 15000, 'the conversation to open'); await wait(800); await clearPrompt();
    return identifier;
  };

  // Without the Page domain on, Chrome never runs a script added for new documents (turn-live.mjs).
  await page.send('Page.enable');
  const fake = await live(`(${fakeRecognizer})()`);
  const start = await read();
  precondition('the live page has an empty Prompt, a Start voice input button, and the fake recognizer', start.prompt === '' && start.pressed !== 'missing' && !!start.voice, start);
  await windowFocus(true);
  const s0 = stub.sent.length;
  await hover('off', click);
  await until(async () => (await read()).prompt === 'hello there', 3000, 'the heard words');
  const on = await read();
  check('a fake recognizer saying hello there: a press puts hello there in Prompt and marks Start voice input pressed', on.prompt === 'hello there' && on.pressed === 'true' && on.voice?.started === 1, on);
  await hover('on', click);
  await hover('off again');
  const off = { ...(await read()), sent: stub.sent.slice(s0).map((m) => m.content) };
  check('a second press stops the recognizer, unpresses the button and leaves hello there in Prompt as an unsent draft', off.voice?.stopped >= 1 && off.pressed !== 'true' && off.prompt === 'hello there' && off.sent.length === 0, off);
  await clearPrompt();

  // Written with the keyboard while it listens. `hear`: every result of the session, as Chrome gives them; true: it is final.
  const hear = async (...all) => { await ev((all) => window.__hear(...all), all); return (await read()).prompt; };
  const write = async (text) => { await page.send('Input.insertText', { text }); return (await read()).prompt; };
  await press();
  await until(async () => (await read()).prompt === 'hello there', 3000, 'the heard words').catch(() => {});
  const all = [['hello there', true]], got = [], want = [];
  const step = (is, words) => { got.push(is?.replaceAll('\u00a0', ' ')); want.push(words); }; // a space at the end of the box is a hard one
  step(await write(' please'), 'hello there please');
  all.push([' my friend', true]); step(await hear(...all), 'hello there please my friend');
  step(await write('!'), 'hello there please my friend!');
  check('letters typed while it listens go on after the heard words, stay when more is heard, and what is heard then goes after them', JSON.stringify(got) === JSON.stringify(want), { got, want });
  // Typed, and rubbed out, while a word is still being heard: Chrome gives that result again, longer, till it is final.
  got.length = want.length = 0;
  await hear(...all, [' and', false]); step(await write(' really'), 'hello there please my friend! and really');
  all.push([' and so on', true]); step(await hear(...all), 'hello there please my friend! and so on really');
  await hear(...all, [' one too', false]); await ev(() => { for (let i = 0; i < 4; i++) document.execCommand('delete'); });
  step((await read()).prompt, 'hello there please my friend! and so on really one');
  all.push([' one two three', true]); step(await hear(...all), 'hello there please my friend! and so on really one two three');
  check('typed or rubbed out in the middle of a word still being heard: the rest of it comes, nothing twice, and nothing typed goes', JSON.stringify(got) === JSON.stringify(want), { got, want });
  // A caret put first in the box stays there; one at the end follows the words, also past the box's foot.
  got.length = want.length = 0;
  await ev(() => { const p = document.querySelector('main .prompt'), first = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode(); getSelection().collapse(first, 0); });
  all.push([' four', true]); await hear(...all); step(await write('Oh '), 'Oh hello there please my friend! and so on really one two three four');
  check('a caret in front of the words stays there as more is heard', JSON.stringify(got) === JSON.stringify(want), { got, want });
  await ev(() => { const s = getSelection(); s.selectAllChildren(document.querySelector('main .prompt')); s.collapseToEnd(); });
  for (let i = 0; i < 2; i++) { all.push([' and a word'.repeat(300), true]); await hear(...all); }
  const foot = await ev(() => { const p = document.querySelector('main .prompt'), s = getSelection(); return { over: p.scrollHeight - p.clientHeight, left: p.scrollHeight - p.clientHeight - p.scrollTop, before: s.focusNode?.data?.slice(0, s.focusOffset).slice(-6) }; });
  check('more words than the box shows: the last heard is in sight, and the caret after it', foot.over > 40 && foot.left <= 4 && foot.before === 'a word', foot);
  // All taken out while it listens: what was heard is not back, and what is heard next comes.
  got.length = want.length = 0;
  await ev(() => { document.execCommand('selectAll'); document.execCommand('delete'); }); step((await read()).prompt, '');
  all.push([' anew', true]); step(await hear(...all), 'anew');
  const still = await read();
  check('everything taken out while it listens: only what is heard after that comes', still.pressed === 'true' && JSON.stringify(got) === JSON.stringify(want), { got, want, still });
  // Stopped, and the box emptied (as a send does): a word that comes late stays out, also when what was heard last has been written on.
  await write('!'); const before = await hear(...all);
  await press(); await wait(100); await clearPrompt();
  const late = await hear(...all, [' late', true]);
  check('stopped and the box emptied: a word heard late does not come into it (control: the words before stood there)', before === 'anew!' && late === '', { before, late });
  await clearPrompt();

  // Stopped by going on to a button: the last words still come, and the focus stays on the button.
  await press();
  await until(async () => (await read()).prompt === 'hello there', 3000, 'the heard words').catch(() => {});
  const away = await ev(() => {
    const s = getSelection(), was = { inBox: document.activeElement === document.querySelector('main .prompt'), caret: s.focusNode?.data?.slice(0, s.focusOffset) ?? null };
    document.querySelector('main button[aria-label="Start voice input"]').focus();
    return was;
  });
  await until(async () => (await read()).pressed !== 'true', 2000, 'the listening to stop').catch(() => {});
  const last = await hear(['hello there', true], [' again', true]);
  const gone = { ...(await read()), focus: await ev(() => document.activeElement?.getAttribute('aria-label') ?? null) };
  check('gone on to a button with words still to come: they come into Prompt, and the focus stays on the button (control: the caret stood after the words, in Prompt)',
    away.inBox && away.caret === 'hello there' && gone.pressed !== 'true' && last === 'hello there again' && gone.focus === 'Start voice input', { away, last, gone });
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
    heard.pressed === 'true' && heard.panel === 'open' && esc.voice?.stopped > heard.voice?.stopped && esc.pressed !== 'true' && esc.prompt === 'hello there' && esc.panel === 'open', esc);
  await clearPrompt();
  await focusPrompt(); await key('Escape');
  await until(async () => (await panel()) === 'closed', 3000, 'the panel to close').catch(() => {});
  const shut = { panel: await panel(), pressed: (await read()).pressed };
  check('control: Escape in Prompt with Start voice input off closes the details panel', shut.panel === 'closed' && shut.pressed !== 'true', shut);

  // Stopped before anything was heard, and sent at once: the word that then comes is in neither the emptied box nor the next message.
  await ev(() => { window.__quiet = true; document.querySelector('main .prompt').focus(); });
  await write('foo');
  const s1 = stub.sent.length, v1 = (await read()).voice;
  // Pressed itself, not at a point: the details panel may still be sliding shut, and the button with it.
  await ev(() => document.querySelector('main button[aria-label="Start voice input"]').click());
  const listened = (await read()).pressed === 'true';
  await key('Escape'); await key('Enter');
  await until(() => stub.sent.length > s1, 3000, 'the message to go').catch(() => {});
  const went = stub.sent.slice(s1).map((m) => m.content), v2 = (await read()).voice;
  const emptied = await hear([' hello', true]);
  await ev(() => document.querySelector('main .prompt').focus()); await write('next');
  const next = await hear([' hello', true], [' you', true]);
  check('stopped before a word was heard, and sent: what is heard late comes neither into the empty box nor into the next message (control: it listened, stopped, and foo went)',
    listened && v2?.started === v1?.started + 1 && v2?.stopped > v1?.stopped && went.length === 1 && went[0] === 'foo' && emptied === '' && next === 'next', { listened, v1, v2, went, emptied, next });
  // On a line opened with Shift+Enter. The box keeps white space (composer.css), so that line end is a "\n" in it and no BR, and the
  // two the browser puts at the end must still open one line, not two. The same for what a recognizer puts between words.
  const raw = () => ev(() => document.querySelector('main .prompt').innerText);
  const mic = async (on) => {
    const was = (await read()).pressed;
    precondition(`it ${on ? 'does not listen' : 'listens'} right before the press`, was !== 'missing' && (was === 'true') !== on, { was });
    await ev(() => document.querySelector('main button[aria-label="Start voice input"]').click());
    await until(async () => ((await read()).pressed === 'true') === on, 5000, on ? 'the listening to start' : 'the listening to stop');
  };
  const onNewLine = async (lang, words) => {
    await clearPrompt(); await focusPrompt();
    precondition('the box is empty and nothing listens', (await raw()) === '' && (await read()).pressed !== 'true', await read());
    await write('hello');
    const before = { box: await raw(), inBox: await ev(() => document.activeElement === document.querySelector('main .prompt')), pressed: (await read()).pressed };
    precondition('the box holds hello and has the focus right before Shift+Enter, and nothing listens', before.box === 'hello' && before.inBox && before.pressed !== 'true', before);
    const press = (type, k, code, modifiers, windowsVirtualKeyCode, more) => page.send('Input.dispatchKeyEvent', { type, key: k, code, modifiers, windowsVirtualKeyCode, ...more });
    try {
      await press('rawKeyDown', 'Shift', 'ShiftLeft', 8, 16);
      await press('rawKeyDown', 'Enter', 'Enter', 8, 13);
      await press('char', 'Enter', 'Enter', 8, 13, { text: '\r' });
    } finally {
      await press('keyUp', 'Enter', 'Enter', 8, 13);
      await press('keyUp', 'Shift', 'ShiftLeft', 0, 16);
    }
    await until(async () => /^hello\n+$/.test(await raw()), 5000, 'the line Shift+Enter opens');
    await ev((lang) => { window.__quiet = true; window.__lang = lang; }, lang);
    try {
      await mic(true);
      const spoken = await hear([words, true]), then = (await write(' now'))?.replaceAll('\u00a0', ' ');
      await mic(false);
      return [spoken, then];
    } finally {
      await ev(() => document.querySelector('main button[aria-label="Start voice input"][aria-pressed="true"]')?.click()); // only if it stopped short above
    }
  };
  try {
    const lines = { english: await onNewLine('en-US', 'there'), danish: await onNewLine('da-DK', 'en  to\ntre') };
    check('control: words dictated on a line opened with Shift+Enter stand on it with no empty line before them, one space between them, and what is typed then goes on after them',
      JSON.stringify(lines) === JSON.stringify({ english: ['hello\nthere', 'hello\nthere now'], danish: ['hello\nen to tre', 'hello\nen to tre now'] }), lines);
  } finally {
    // First, whatever of the page still answers: no later page gets the fake.
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: fake });
    await ev(() => { window.__quiet = false; delete window.__lang; });
    await clearPrompt();
  }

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
