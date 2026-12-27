// Voice chat reads a bare address as "a link to <site>" and a fenced block by its language: before,
// plainWords left bare addresses alone, so a speech engine spelled out every slash of a pasted
// pull-request link, and every fence read the same "code block" (app/src/chat/speak.ts plainWords).
// A stub speechSynthesis counts the utterances, as in voice-chat.mjs. Control: a [words](url) link
// is heard as its words. Run inside the stand-in's open conversation (behaviour.mjs, after speakTable).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function speakLinks({ check, precondition, ev, open, base, until, wait, stub, say }) {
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
  const text = 'Opened https://github.com/owner/repo/pull/12 for review. Read https://example.com/docs\u2014twice, then **http://localhost:3000**.\n\n```python\nprint(1)\n```';
  precondition('the live page has voice chat on with a stub speechSynthesis, and the reply carries a bare https address and a ```python fence', (await pressed()) === 'true' && /https:\/\//.test(text) && /```python/.test(text), { pressed: await pressed() });

  await reply(text);
  const one = await said();
  check('with voice chat on, a reply with a bare pull-request link and a ```python block speaks "a link to github.com" and "Python code block", and nothing holding https',
    one.length > 0 && one.some((t) => t.includes('a link to github.com')) && one.some((t) => t.includes('Python code block')) && one.every((t) => !t.includes('https') && !t.includes('/pull/')), { one });
  // Before, "twice" went with the address and the bold one left its opening stars: "Read a link to example.com, then **a link to localhost."
  check('the word behind a dash after an address is spoken, and a bold address leaves no stars', one.includes('Read a link to example.com\u2014twice, then a link to localhost.'), { one });

  await reply('Read [the notes](https://example.com/notes).');
  const two = await said();
  check('control: a [words](url) link is heard as its words', two.length === one.length + 1 && two.at(-1) === 'Read the notes.', { two });

  await ev((s) => document.querySelector(s)?.click(), BUTTON);
  await wait(200);
}
