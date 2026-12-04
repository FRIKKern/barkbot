// Voice chat reads an ask heard live aloud: a question card as '<bot> asks: <question>. A, <choice>.
// B, <choice>.' (app/src/chat/speak.ts askWords, routes/index.tsx). Before, it read only replies, so
// a person listening never heard the bot stop for them. A stub speechSynthesis records the utterances,
// as in speak-emoji.mjs. Control: the same ask stored and read on load queues nothing.
const BUTTON = 'button[aria-label="Start voice chat"]';
const QUESTION = { question: 'Which fruit?', multiSelect: false, options: [{ label: 'apple' }, { label: 'pear' }] };

export async function speakAsk({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const card = () => ev(() => document.querySelector('.ask')?.textContent ?? null);
  const said = async () => ((await ev(() => window.__spoken ?? null)) ?? []).filter((s) => typeof s === 'object').map((s) => s.text);
  const pressed = () => ev((s) => document.querySelector(s)?.getAttribute('aria-pressed') ?? null, BUTTON);
  const start = async () => {
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await ev(() => {
      window.__spoken = [];
      const synth = { speak: (u) => window.__spoken.push({ text: u.text }), cancel: () => window.__spoken.push('cancel'), speaking: false, pending: false, getVoices: () => [{ name: 'Alpha', lang: 'en-US' }] };
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
    });
    await ev((s) => document.querySelector(s)?.click(), BUTTON);
    await wait(200);
  };
  const fleet = stub.fleet;

  // Control: the ask stored and read on load (the bot waits on the person), voice chat then on: nothing is said.
  stub.fleet = 'blocked';
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'please', metadata: {} }, { seq: 2, role: 'question', source_markdown: 'AskUserQuestion', metadata: { request_id: 'q-stored', tool_name: 'AskUserQuestion', approval_status: 'pending', input: { questions: [QUESTION] } } }];
  await open(`${base}/`);
  await until(async () => /Which fruit\?/.test((await card()) ?? ''), 10000, 'the stored ask').catch(() => {});
  await start();
  await wait(800);
  const stored = { card: await card(), pressed: await pressed(), said: await said() };
  precondition('a page with a stored question card and voice chat on', /Which fruit\?/.test(stored.card ?? '') && stored.pressed === 'true', stored);
  check('control: with voice chat on, a stored AskUserQuestion read on load queues no utterance', stored.said.length === 0, stored);

  // A live ask with two options: one utterance per sentence, holding the question and both choices.
  stub.fleet = fleet;
  stub.rows = [];
  await open(`${base}/`);
  await start();
  const bot = await ev(() => document.querySelector('.bot-pill [role=heading]')?.textContent ?? '');
  precondition('the live page has voice chat on with a stub speechSynthesis', (await pressed()) === 'true' && !!bot, { bot, pressed: await pressed() });
  say('approval_requested', { approval_id: 'q-live', native: { kind: 'approval_requested', approval_id: 'q-live', tool_name: 'AskUserQuestion', input: { questions: [QUESTION] } } });
  await until(async () => /Which fruit\?/.test((await card()) ?? ''), 5000, 'the live ask').catch(() => {});
  await wait(300);
  const live = { bot, card: await card(), said: await said() };
  check('with voice chat on, a live AskUserQuestion with two options queues an utterance holding the question and both choices',
    live.said.join(' ') === `${bot} asks: Which fruit? A, apple. B, pear.`, live);

  say('turn_completed');
  await ev((s) => document.querySelector(s)?.click(), BUTTON);
  await wait(200);
}
