// Start voice chat (Prompt empty) turns on reading the bot's replies aloud: each reply that lands
// from then on is spoken at the bot's kept speed and language, as its plain words, one utterance
// per sentence (the Voice chat card; app/src/chat/speak.ts). A stub speechSynthesis counts the utterances. Control: off, a
// reply speaks nothing. Run inside the stand-in's open conversation (behaviour.mjs, after replyNotify).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

export async function voiceChat({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const spoken = () => ev(() => window.__spoken ?? null);
  const pressed = () => ev((s) => document.querySelector(s)?.getAttribute('aria-pressed') ?? null, BUTTON);
  const press = () => ev((s) => document.querySelector(s)?.click(), BUTTON);
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply').catch(() => {});
    await wait(300);
  };

  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  // Every bot the page knows keeps 1.5x in Danish, so whichever it opens speaks at that speed.
  const keys = (stub.prefs.get('barkbot.bots')?.ids ?? []).map((id) => `barkbot.voice.${id}`);
  const before = new Map(keys.map((k) => [k, stub.prefs.get(k)]));
  keys.forEach((k) => stub.prefs.set(k, { voice: 'Helix', speed: 1.5, language: 'Danish' }));
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => (await replies()) === 1, 8000, 'the stored reply').catch(() => {});
  await ev(() => {
    window.__spoken = [];
    const synth = { speak: (u) => window.__spoken.push({ text: u.text, rate: u.rate, lang: u.lang }), cancel: () => window.__spoken.push('cancel'), speaking: false, pending: false, getVoices: () => [{ name: 'Alpha', lang: 'en-US' }] };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
  });
  const empty = await ev(() => (document.querySelector('.prompt')?.textContent ?? '').trim() === '');
  precondition('the live page shows the stored reply, an empty Prompt and Start voice chat', (await replies()) === 1 && empty && (await ev((s) => !!document.querySelector(s), BUTTON)) && keys.length > 0, { keys: keys.length, empty });

  // Control: voice chat off, a reply lands, nothing is spoken.
  await reply('Not read aloud.');
  const off = { replies: await replies(), pressed: await pressed(), spoken: await spoken() };
  check('control: voice chat off, a stand-in reply lands and nothing is spoken', off.replies === 2 && off.pressed !== 'true' && Array.isArray(off.spoken) && off.spoken.length === 0, off);

  // On: the button shows pressed; the next reply is one utterance with its text at 1.5x in da-DK.
  await press();
  await wait(200);
  await reply('Hej, the report is ready.');
  const on = { replies: await replies(), pressed: await pressed(), spoken: await spoken() };
  const said = (on.spoken ?? []).filter((s) => typeof s === 'object');
  check('stub speechSynthesis: voice chat on, a stand-in reply lands and one utterance holds its text at the bot\'s rate and language',
    on.replies === 3 && on.pressed === 'true' && said.length === 1 && said[0].text === 'Hej, the report is ready.' && said[0].rate === 1.5 && said[0].lang === 'da-DK', on);

  // Markdown is read as its plain words, one utterance per sentence: marks and link targets are not
  // said, a code block is said as "code block".
  await reply('**Done**, see [the page](https://x). Then run this:\n```sh\nnpm run go\n```\nIt takes *a minute*!');
  const md = (await spoken() ?? []).filter((s) => typeof s === 'object').slice(1);
  check('a markdown reply is spoken without its marks, one utterance per sentence: "**Done**, see [the page](https://x)" is "Done, see the page."',
    md.map((s) => s.text).join('|') === 'Done, see the page.|Then run this:|code block.|It takes a minute!' && md.every((s) => s.rate === 1.5 && s.lang === 'da-DK'), { md });

  // A second press turns it off: it stops speaking, and the next reply is not read.
  await press();
  await wait(200);
  await reply('Quiet again.');
  const again = { pressed: await pressed(), spoken: await spoken() };
  const saidAgain = (again.spoken ?? []).filter((s) => typeof s === 'object');
  check('a second press on Start voice chat stops the speaking and the next reply is not read', again.pressed !== 'true' && again.spoken?.includes('cancel') && saidAgain.length === 1 + md.length, again);

  // Voices not loaded yet (Chrome's first reply after a load): getVoices lists none and this speech
  // object has no addEventListener; the reply still speaks once the wait for voices ends.
  await ev(() => {
    window.__spoken = [];
    const synth = { speak: (u) => window.__spoken.push({ text: u.text, rate: u.rate, lang: u.lang }), cancel: () => window.__spoken.push('cancel'), speaking: false, pending: false, getVoices: () => [] };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
  });
  await press();
  await wait(200);
  await reply('First reply. Before the voices.');
  await until(async () => ((await spoken()) ?? []).filter((s) => typeof s === 'object').length >= 2, 3000, 'the reply spoken after the wait for voices').catch(() => {});
  const early = { pressed: await pressed(), spoken: await spoken() };
  const saidEarly = (early.spoken ?? []).filter((s) => typeof s === 'object');
  check('voices not loaded yet and no voiceschanged listener: a reply with Helix kept is still spoken, two utterances for two sentences',
    early.pressed === 'true' && saidEarly.length === 2 && saidEarly.map((s) => s.text).join('|') === 'First reply.|Before the voices.', early);
  await press();
  await wait(200);

  before.forEach((v, k) => (v === undefined ? stub.prefs.delete(k) : stub.prefs.set(k, v)));
  stub.rows = [];
}
