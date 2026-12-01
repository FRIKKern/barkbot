// Voice chat reads a reply's table as its cells and a task item as its words: before, plainWords
// kept the pipes and the |---| line, so a speech engine read "vertical bar" and dashes, and "[x]"
// as brackets (app/src/chat/speak.ts plainWords). A stub speechSynthesis counts the utterances, as
// in voice-chat.mjs. Control: a plain sentence speaks as before. Run inside the stand-in's open
// conversation (behaviour.mjs, right after voiceChat).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function speakTable({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const said = async () => ((await ev(() => window.__spoken ?? null)) ?? []).filter((s) => typeof s === 'object').map((s) => s.text);
  const pressed = () => ev((s) => document.querySelector(s)?.getAttribute('aria-pressed') ?? null, BUTTON);
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
  };

  stub.rows = [];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await ev(() => {
    window.__spoken = [];
    const synth = { speak: (u) => window.__spoken.push({ text: u.text }), cancel: () => window.__spoken.push('cancel'), speaking: false, pending: false, getVoices: () => [{ name: 'Alpha', lang: 'en-US' }] };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
  });
  await ev((s) => document.querySelector(s)?.click(), BUTTON);
  await wait(200);
  const table = '| Name | Size |\n|---|---|\n| note | 25B |\n\n- [x] done';
  precondition('the live page has voice chat on with a stub speechSynthesis, and the reply carries | --- and [x]', (await pressed()) === 'true' && /\|/.test(table) && /---/.test(table) && /\[x\]/.test(table), { pressed: await pressed() });

  await reply(table);
  const one = await said();
  check('with voice chat on, a reply holding a two-row table and - [x] done speaks utterances with no | and no [x], one holding note, 25B',
    one.length > 0 && one.every((t) => !t.includes('|') && !t.includes('[x]') && !/--/.test(t)) && one.includes('note, 25B.') && one.includes('done'), { one });

  await reply('The report is ready.');
  const two = await said();
  check('control: a plain sentence speaks as before', two.length === one.length + 1 && two.at(-1) === 'The report is ready.', { two });

  await ev((s) => document.querySelector(s)?.click(), BUTTON);
  await wait(200);
}
