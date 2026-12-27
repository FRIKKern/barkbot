// Escape while a reply is read aloud stops it (one cancel()) and leaves voice chat on for the next
// reply; starting voice input while speaking stops it first, and a reply that comes while voice input
// listens is read after, so the microphone never hears the bot
// (index.tsx, Composer.tsx startVoice, chat/speak.ts listens). The same for Test beside the Microphone in Settings (MicTest.tsx), which would say it hears you.
// A stub speechSynthesis is speaking from speak() to cancel().
// Control: Escape with nothing speaking cancels nothing and the details panel's own Escape closes it.
// Run inside the stand-in's open conversation (behaviour.mjs, after voice-chat).
const textItem = { native: { params: { item: { type: 'text' } } } };
const CHAT = 'button[aria-label="Start voice chat"]';
const MIC = 'main button[aria-label="Start voice input"]';

export async function speakHush({ check, precondition, ev, open, base, until, wait, stub, say, key }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const read = () => ev(([c, m]) => ({
    spoken: (window.__spoken ?? []).filter((s) => s !== 'cancel').length,
    cancels: (window.__spoken ?? []).filter((s) => s === 'cancel').length,
    speaking: !!window.speechSynthesis?.speaking,
    chat: document.querySelector(c)?.getAttribute('aria-pressed') ?? null,
    mic: document.querySelector(m)?.getAttribute('aria-pressed') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
    started: window.__heard ?? 0,
  }), [CHAT, MIC]);
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
  };
  const openPanel = async () => {
    const shut = () => ev(() => document.querySelector('.app')?.getAttribute('data-panel') !== 'open');
    if (await shut()) await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
    await until(async () => !(await shut()), 3000, 'the details panel').catch(() => {});
  };
  const blur = () => ev(() => document.activeElement?.blur?.());

  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  await ev(() => {
    window.__spoken = [];
    const synth = { speaking: false, pending: false, speak(u) { window.__spoken.push({ text: u.text }); this.speaking = true; }, cancel() { window.__spoken.push('cancel'); this.speaking = false; }, getVoices: () => [{ name: 'Alpha', lang: 'en-US' }] };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
    window.__heard = 0;
    class Fake { start() { window.__heard++; } stop() { setTimeout(() => this.onend?.(), 20); } abort() { this.stop(); } }
    window.SpeechRecognition = Fake;
    window.webkitSpeechRecognition = Fake;
  });
  await ev((c) => document.querySelector(c)?.click(), CHAT);
  await wait(200);
  await reply('This reply is read aloud.');
  await openPanel();
  await blur();
  const before = await read();
  precondition('voice chat on, a stand-in reply is being read aloud, the details panel open and voice input off',
    before.chat === 'true' && before.spoken === 1 && before.speaking && before.cancels === 0 && before.panel === 'open' && before.mic !== 'true', before);

  // Escape while speaking: one cancel(), voice chat stays pressed, and the Escape closes nothing else.
  await key('Escape'); await wait(300);
  const esc = await read();
  check('stub speechSynthesis: Escape while a reply is read aloud calls cancel() once, Voice chat stays pressed and the details panel stays open',
    esc.cancels === 1 && !esc.speaking && esc.chat === 'true' && esc.panel === 'open', esc);

  // Voice chat is still on: the next reply is read; starting voice input then stops it before listening.
  await reply('The next reply is read too.');
  const next = await read();
  await ev((m) => document.querySelector(m)?.click(), MIC);
  await until(async () => (await read()).mic === 'true', 3000, 'voice input to listen').catch(() => {});
  const mic = { ...(await read()), next };
  check('the next reply is read aloud, and starting voice input while it speaks calls cancel() before listening',
    next.spoken === 2 && next.speaking && next.cancels === 1 && mic.started === 1 && mic.mic === 'true' && mic.cancels === 2 && !mic.speaking && mic.chat === 'true', mic);
  // A reply that comes while voice input listens waits, and is read once it stops. Before, it was read into the microphone.
  await reply('This one waits for voice input.');
  const during = { ...(await read()), replies: await replies() };
  await ev((m) => document.querySelector(m)?.click(), MIC);
  await until(async () => { const r = await read(); return r.mic !== 'true' && r.spoken > during.spoken; }, 3000, 'voice input to stop and the reply to be read').catch(() => {});
  await wait(100); // once, not twice
  const after = { ...(await read()), said: await ev(() => window.__spoken.filter((s) => s !== 'cancel').map((s) => s.text)), during };
  check('a reply that comes while voice input listens is not read into the microphone: it is read aloud once voice input stops, once, and nothing is cancelled (control: the reply stood in the conversation while voice input listened)',
    during.mic === 'true' && during.started === 1 && during.replies === 4 && during.spoken === 2 && !during.speaking && after.mic !== 'true' && after.cancels === 2 && after.speaking && JSON.stringify(after.said) === JSON.stringify(['This reply is read aloud.', 'The next reply is read too.', 'This one waits for voice input.']), after);
  await ev(() => window.speechSynthesis.cancel()); // the stand-in reads on till it is told to stop

  // The microphone test in Settings is the same: what is read stops as Test is pressed, and what comes is read after.
  const test = () => ev(() => { const b = document.querySelector('.overlay .set-mic-controls > button.set-pill'); return { button: b?.textContent.trim() ?? null, listens: !!document.querySelector('.overlay [role=meter][aria-label="Microphone level"]') }; });
  const pressTest = () => ev(() => document.querySelector('.overlay .set-mic-controls > button.set-pill')?.click());
  await ev(() => { navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream; });
  await ev(() => document.querySelector('button[aria-label^="Open account menu"]')?.click());
  await until(() => ev(() => { const s = [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings')); s?.click(); return !!s; }), 3000, 'the Settings item').catch(() => {});
  await until(async () => (await test()).button === 'Test', 5000, 'Test in Settings').catch(() => {});
  await reply('This one is being read as Test is pressed.');
  const reads = { ...(await read()), ...(await test()) };
  await pressTest();
  await until(async () => (await test()).listens, 3000, 'the test to listen').catch(() => {});
  await reply('This one waits for the test.');
  const tests = { ...(await read()), ...(await test()), replies: await replies() };
  await pressTest();
  await until(async () => (await read()).spoken > tests.spoken, 3000, 'the reply to be read').catch(() => {});
  await wait(100); // once, not twice
  const tested = { ...(await read()), ...(await test()), last: await ev(() => window.__spoken.filter((s) => s !== 'cancel').at(-1)?.text), reads, tests };
  check('the microphone test in Settings does not hear the bot: a reply being read aloud stops as Test is pressed, and one that comes while it listens is read once after Stop (control: the first is read with Settings open, and the second stood in the conversation while the test listened)',
    reads.button === 'Test' && reads.speaking && reads.spoken === 4 && tests.listens && tests.button === 'Stop' && !tests.speaking && tests.cancels === reads.cancels + 1 && tests.spoken === 4 && tests.replies === 6 && tested.button === 'Test' && tested.speaking && tested.spoken === 5 && tested.cancels === tests.cancels && tested.last === 'This one waits for the test.', tested);
  await ev(() => { window.speechSynthesis.cancel(); document.querySelector('.overlay button[aria-label="Close dialog"]')?.click(); });
  await until(() => ev(() => !document.querySelector('.overlay [role=dialog]')), 3000, 'Settings to close').catch(() => {});

  // Control: nothing speaking, Escape cancels nothing and the details panel's own Escape closes it.
  await openPanel();
  await blur();
  const quiet = await read();
  await key('Escape');
  await until(async () => (await read()).panel === 'closed', 3000, 'the panel to close').catch(() => {});
  const ctl = { ...(await read()), quiet };
  check('control: Escape with nothing speaking calls no cancel() and closes the details panel as before',
    quiet.panel === 'open' && !quiet.speaking && quiet.mic !== 'true' && ctl.cancels === quiet.cancels && ctl.panel === 'closed' && ctl.chat === 'true', ctl);

  await ev((c) => document.querySelector(c)?.click(), CHAT);
  stub.rows = [];
}
