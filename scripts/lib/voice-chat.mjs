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
  // said, a code block is said as "code block" with its fence's language when known: ```sh is "Shell code block"
  // (app/src/chat/speak.ts plainWords; speak-links.mjs holds the bare-address and unknown-fence cases).
  await reply('**Done**, see [the page](https://x). Then run this:\n```sh\nnpm run go\n```\nIt takes *a minute*!');
  const md = (await spoken() ?? []).filter((s) => typeof s === 'object').slice(1);
  check('a markdown reply is spoken without its marks, one utterance per sentence: "**Done**, see [the page](https://x)" is "Done, see the page.", and its ```sh block is "Shell code block."',
    md.map((s) => s.text).join('|') === 'Done, see the page.|Then run this:|Shell code block.|It takes a minute!' && md.every((s) => s.rate === 1.5 && s.lang === 'da-DK'), { md });

  // A second press turns it off: it stops speaking, and the next reply is not read.
  await press();
  await wait(200);
  await reply('Quiet again.');
  const again = { pressed: await pressed(), spoken: await spoken() };
  const saidAgain = (again.spoken ?? []).filter((s) => typeof s === 'object');
  check('a second press on Start voice chat stops the speaking and the next reply is not read', again.pressed !== 'true' && again.spoken?.includes('cancel') && saidAgain.length === 1 + md.length, again);

  // An iPhone lets a page speak only once a press has started it (chat/first-sound.ts): there the press itself starts an utterance of no
  // words and takes it away, before any answer; the next answer is read as elsewhere. Above, not an iPhone, no such utterance was made.
  await ev(() => { window.GestureEvent = class {}; Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 }); window.__spoken = []; });
  await press();
  const first = await spoken();
  await wait(200);
  await reply('Now on a phone.');
  const phone = { first, pressed: await pressed(), spoken: await spoken() };
  check('played as an iPhone: the press on Start voice chat starts speech with no words and clears it, and the next reply is read, once',
    phone.pressed === 'true' && first?.length === 2 && first[0].text === '' && first[1] === 'cancel' && phone.spoken.length === 3 && phone.spoken[2].text === 'Now on a phone.', phone);
  await press();
  await wait(200);

  before.forEach((v, k) => (v === undefined ? stub.prefs.delete(k) : stub.prefs.set(k, v)));
  stub.rows = [];
}
