// With voice chat on, an ask heard live is read aloud once: a question card as '<bot> asks:
// <question>. A, <choice>. B, <choice>.' (app/src/chat/speak.ts askWords); the ask going hushes it.
// Control: a stored ask read on load queues nothing. A stub speechSynthesis counts the utterances,
// as in speak-emoji.mjs. Run inside the stand-in's open conversation (behaviour.mjs, after speakEmoji).
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function speakAsk({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const card = () => ev(() => document.querySelector('.ask')?.textContent ?? null);
  const spoken = () => ev(() => window.__spoken ?? null);
  const pressed = () => ev((s) => document.querySelector(s)?.getAttribute('aria-pressed') ?? null, BUTTON);
  const fleet = stub.fleet;

  stub.fleet = 'blocked';
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'please', metadata: {} }, { seq: 2, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'ask-stored', tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Which stored fruit?', multiSelect: false, options: [{ label: 'fig' }, { label: 'plum' }] }] }, approval_status: 'pending' } }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => /Which stored fruit\?/.test((await card()) ?? ''), 10000, 'the stored ask').catch(() => {});
  await ev(() => {
    window.__spoken = [];
    const synth = { speak: (u) => window.__spoken.push({ text: u.text }), cancel: () => window.__spoken.push('cancel'), speaking: false, pending: false, getVoices: () => [{ name: 'Alpha', lang: 'en-US' }] };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
  });
  await ev((s) => document.querySelector(s)?.click(), BUTTON);
  await wait(800);
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  const stored = { card: await card(), pressed: await pressed(), spoken: await spoken() };
  precondition('the page shows the stored ask with voice chat on and a stub speechSynthesis', !!bot && /Which stored fruit\?/.test(stored.card ?? '') && stored.pressed === 'true' && Array.isArray(stored.spoken), { bot, ...stored });
  check('control: with voice chat on, a stored AskUserQuestion read on load queues no utterance', stored.spoken.length === 0, stored);

  say('approval_requested', { approval_id: 'ask-live', native: { kind: 'approval_requested', approval_id: 'ask-live', tool_name: 'AskUserQuestion', input: { questions: [{ question: 'Which fruit?', multiSelect: false, options: [{ label: 'apple' }, { label: 'pear' }] }] } } });
  await until(async () => /Which fruit\?/.test((await card()) ?? ''), 5000, 'the live ask').catch(() => {});
  await wait(300);
  const words = ((await spoken()) ?? []).filter((s) => typeof s === 'object').map((s) => s.text);
  const live = { bot, card: await card(), words };
  check('with voice chat on, a live AskUserQuestion with two options queues an utterance holding the question and both choices',
    words.join(' ') === `${bot} asks: Which fruit? A, apple. B, pear.`, live);

  say('turn_completed');
  await until(async () => (await card()) === null, 5000, 'the ask card to go').catch(() => {});
  await wait(200);
  const after = await spoken();
  check('the spoken ask going (its turn ended) hushes it', Array.isArray(after) && after.at(-1) === 'cancel', { after });

  await ev((s) => document.querySelector(s)?.click(), BUTTON);
  await wait(200);
  stub.fleet = fleet;
  stub.rows = [];
}
