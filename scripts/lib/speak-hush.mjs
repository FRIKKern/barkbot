// Escape while voice chat reads a reply aloud stops the reading and leaves voice chat on, for the
// next reply; starting voice input while a reply is read stops it too, so the microphone never hears
// the bot's own words (routes/index.tsx, Composer.tsx startVoice). voice-chat.mjs's stub
// speechSynthesis, here also saying whether it speaks; a fake recognizer is put in after the load
// (Composer reads it at the press). Control: Escape with nothing read calls no cancel(), and the
// details panel's own Escape still closes it. Run inside the stand-in's open conversation (behaviour.mjs).
const textItem = { native: { params: { item: { type: 'text' } } } };
const CHAT = 'button[aria-label="Start voice chat"]';
const INPUT = 'main button[aria-label="Start voice input"]';
const PILL = 'button[aria-label="View conversation details"]';

export async function speakHush({ check, precondition, ev, open, base, until, wait, stub, say, key }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const look = () => ev(([chat, input, pill]) => ({
    cancels: (window.__spoken ?? []).filter((s) => s === 'cancel').length,
    said: (window.__spoken ?? []).filter((s) => typeof s === 'object').length,
    speaking: window.speechSynthesis?.speaking ?? null,
    chat: document.querySelector(chat)?.getAttribute('aria-pressed') ?? null,
    input: document.querySelector(input)?.getAttribute('aria-pressed') ?? 'missing',
    panel: document.querySelector(pill)?.getAttribute('aria-expanded') ?? null,
  }), [CHAT, INPUT, PILL]);
  const press = (sel) => ev((s) => document.querySelector(s)?.click(), sel);
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
  };
  const panelOpen = async () => {
    if ((await look()).panel !== 'true') await press(PILL);
    await until(async () => (await look()).panel === 'true', 3000, 'the details panel').catch(() => {});
    await wait(200);
  };

  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  await ev(() => {
    window.__spoken = [];
    const synth = {
      speaking: false, pending: false,
      speak: (u) => { window.__spoken.push({ text: u.text }); synth.speaking = true; },
      cancel: () => { window.__spoken.push('cancel'); synth.speaking = false; },
      getVoices: () => [{ name: 'Alpha', lang: 'en-US' }],
    };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
    window.__voice = { started: 0, stopped: 0 };
    class Fake {
      constructor() { this.onresult = null; this.onerror = null; this.onend = null; }
      start() { window.__voice.started++; }
      stop() { window.__voice.stopped++; setTimeout(() => this.onend?.(), 20); }
      abort() { this.stop(); }
    }
    window.SpeechRecognition = Fake;
    window.webkitSpeechRecognition = Fake;
  });
  await panelOpen();
  const start = await look();
  precondition('the live page shows the stored reply, Start voice chat, Start voice input and the details panel open',
    (await replies()) === 1 && start.chat !== null && start.input !== 'missing' && start.panel === 'true', start);

  // Control: nothing is read; Escape cancels nothing and the panel's own Escape closes the panel.
  await ev(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await key('Escape');
  await until(async () => (await look()).panel === 'false', 3000, 'the panel to close').catch(() => {});
  const quiet = await look();
  check('control: Escape with nothing read aloud calls no cancel() and closes the details panel as before', quiet.cancels === 0 && quiet.speaking === false && quiet.panel === 'false', quiet);

  // Voice chat on, a reply lands and is read: Escape cancels it once and voice chat stays on.
  await panelOpen();
  await press(CHAT);
  await wait(200);
  await reply('This is read aloud.');
  const reading = await look();
  await ev(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await key('Escape');
  await wait(300);
  const hushed = await look();
  check('stub speechSynthesis: Escape while a reply is read calls cancel() once and Start voice chat stays pressed (it was reading: one utterance, speaking)',
    reading.said === 1 && reading.speaking === true && reading.chat === 'true' && hushed.cancels === 1 && hushed.speaking === false && hushed.chat === 'true',
    { reading, hushed });

  // The next reply is read again (voice chat stayed on); Start voice input stops it before listening.
  await reply('The next reply.');
  const next = await look();
  await press(INPUT);
  await until(async () => (await look()).input === 'true', 3000, 'voice input to listen').catch(() => {});
  const listening = { ...(await look()), voice: await ev(() => ({ ...window.__voice })) };
  check('starting voice input while a reply is read calls cancel() before it listens (the next reply was read: voice chat stayed on)',
    next.said === 2 && next.speaking === true && listening.voice.started === 1 && listening.input === 'true' && listening.cancels === 2 && listening.speaking === false,
    { next, listening });

  await press(INPUT);
  await wait(200);
  await press(CHAT);
  await wait(200);
  stub.rows = [];
}
