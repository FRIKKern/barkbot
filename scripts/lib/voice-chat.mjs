// Start voice chat (Prompt empty) turns on reading the bot's replies aloud: each reply that lands
// from then on is spoken at the bot's kept speed and language, as its plain words, one utterance
// per sentence (the Voice chat card; app/src/chat/speak.ts). A stub speechSynthesis counts the utterances. Control: off, a
// reply speaks nothing. Run inside the stand-in's open conversation (behaviour.mjs, after replyNotify).
const textItem = { native: { params: { item: { type: 'text' } } } };
const BUTTON = 'button[aria-label="Start voice chat"]';

// A press hides the hint. Leave and come back for a fresh one, also after switching off.
export function voiceTips({ page, ev, until, check, precondition }, label, start, stop) {
  const selector = `main button[aria-label="${label}"]`;
  const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  return async (state, press) => {
    const on = state === 'on', expected = on ? stop : start;
    const pressed = on ? 'true' : null;
    await until(() => ev(([s, value]) => document.querySelector(s)?.getAttribute('aria-pressed') === value, [selector, pressed]), 3000, `${label} ${on ? 'on' : 'off'}`);
    await move(1, 1);
    await until(() => ev(() => !document.querySelector('[role=tooltip]')), 3000, 'the last hint to go');
    const point = await ev((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    }, selector);
    await move(...point);
    let tip;
    await until(async () => {
      tip = await ev((s) => {
        const button = document.querySelector(s + ':hover'), hint = document.querySelector('.tip[role=tooltip]');
        return button && hint?.checkVisibility({ visibilityProperty: true, opacityProperty: true })
          ? { pressed: button.getAttribute('aria-pressed'), words: hint.textContent } : null;
      }, selector);
      return !!tip;
    }, 3000, `${label}'s hint`);
    precondition(`${label} is ${on ? 'on' : 'off'} under the pointer`, tip.pressed === pressed, tip);
    check(`${label} when ${state} offers ${expected}`, tip.words === expected, tip);
    if (press) await press(...point);
    else await move(1, 1);
  };
}

export async function voiceChat(context) {
  const { stub, open, base } = context;
  const fixture = { rows: [], prefs: new Map(stub.prefs), sent: [], keyed: [], to: [], idem: new Map() };
  const saved = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
  try {
    Object.assign(stub, fixture);
    await exercise(context);
  } finally {
    Object.assign(stub, saved);
    await open(`${base}/`); // Drop the speech stand-in, voice switch and sent history even on failure.
  }
}

async function exercise(args) {
  const { check, precondition, ev, open, base, until, stub, say, click, windowFocus } = args;
  const hover = voiceTips(args, 'Start voice chat', 'Start voice chat', 'Stop voice chat');
  const replies = () => ev(() => document.querySelectorAll('.bubble[data-role="assistant"]').length);
  const spoken = () => ev(() => window.__spoken ?? null);
  const pressed = () => ev((s) => document.querySelector(s).getAttribute('aria-pressed'), BUTTON);
  const frame = () => ev(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  const press = async (on, detail = 0, words = '', point) => {
    const before = await ev(() => {
      const box = document.querySelector('.convo > .composer-wrap'), button = box.querySelector('.round-send');
      return { words: box.querySelector('.prompt').innerText.trim(), label: button.getAttribute('aria-label'),
        pressed: button.getAttribute('aria-pressed'), enabled: !button.disabled && !button.closest('[inert]') };
    });
    precondition(`before click ${detail} on ${words ? 'Send' : 'voice chat'}`, before.enabled && before.words === words &&
      before.label === (words ? 'Send message' : 'Start voice chat') && before.pressed === (on ? 'true' : null), before);
    if (point) return click(...point);
    await ev((detail) => {
      const button = document.querySelector('.convo > .composer-wrap .round-send');
      if (detail === 0) button.click();
      else button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    }, detail);
  };
  const reply = async (words) => {
    const n0 = await replies();
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: words } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await replies()) > n0, 5000, 'the stand-in reply');
    await frame();
  };

  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read to me' }, { seq: 2, role: 'assistant', source_markdown: 'an earlier reply' }];
  const load = async () => {
    const previous = new Set(stub.streams);
    await open(`${base}/`);
    await until(() => stub.streams.some((stream) => !previous.has(stream)), 30000, 'the new page to open its stream');
    await until(async () => (await replies()) === 1, 8000, 'the stored reply');
  };
  await load();
  // Every bot the page knows keeps 1.5x in Danish, so whichever it opens speaks at that speed.
  const keys = (stub.prefs.get('barkbot.bots')?.ids ?? []).map((id) => `barkbot.voice.${id}`);
  keys.forEach((k) => stub.prefs.set(k, { voice: 'Helix', speed: 1.5, language: 'Danish' }));
  const listen = () => ev(() => {
    window.__spoken = [];
    const synth = { speak: (u) => window.__spoken.push({ text: u.text, rate: u.rate, lang: u.lang }), cancel: () => window.__spoken.push('cancel'), speaking: false, pending: false, getVoices: () => [{ name: 'Alpha', lang: 'en-US' }] };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; } };
  });
  await load();
  await listen();
  const empty = await ev(() => (document.querySelector('.prompt')?.textContent ?? '').trim() === '');
  precondition('the live page shows the stored reply, an empty Prompt and Start voice chat', (await replies()) === 1 && empty && (await ev((s) => !!document.querySelector(s), BUTTON)) && keys.length > 0, { keys: keys.length, empty });

  // Control: voice chat off, a reply lands, nothing is spoken.
  await reply('Not read aloud.');
  const off = { replies: await replies(), pressed: await pressed(), spoken: await spoken() };
  check('control: voice chat off, a stand-in reply lands and nothing is spoken', off.replies === 2 && off.pressed !== 'true' && Array.isArray(off.spoken) && off.spoken.length === 0, off);

  // On: the button shows pressed; the next reply is one utterance with its text at 1.5x in da-DK.
  await windowFocus(true);
  const sent = stub.sent.length;
  await hover('off', (...point) => press(false, 1, '', point));
  await until(async () => (await pressed()) === 'true', 5000, 'voice chat on');
  await reply('Hej, the report is ready.');
  await until(async () => (await spoken()).some((s) => s.text === 'Hej, the report is ready.'), 5000, 'the first utterance');
  const on = { replies: await replies(), pressed: await pressed(), spoken: await spoken() };
  const said = (on.spoken ?? []).filter((s) => typeof s === 'object');
  check('stub speechSynthesis: voice chat on, a stand-in reply lands and one utterance holds its text at the bot\'s rate and language',
    on.replies === 3 && on.pressed === 'true' && said.length === 1 && said[0].text === 'Hej, the report is ready.' && said[0].rate === 1.5 && said[0].lang === 'da-DK', on);

  // Markdown is read as its plain words, one utterance per sentence: marks and link targets are not
  // said, a code block is said as "code block" with its fence's language when known: ```sh is "Shell code block"
  // (app/src/chat/speak.ts plainWords; speak-links.mjs holds the bare-address and unknown-fence cases).
  await reply('**Done**, see [the page](https://x). Then run this:\n```sh\nnpm run go\n```\nIt takes *a minute*!');
  await until(async () => (await spoken()).some((s) => s.text === 'It takes a minute!'), 5000, 'the last markdown utterance');
  const md = (await spoken() ?? []).filter((s) => typeof s === 'object').slice(1);
  check('a markdown reply is spoken without its marks, one utterance per sentence: "**Done**, see [the page](https://x)" is "Done, see the page.", and its ```sh block is "Shell code block."',
    md.map((s) => s.text).join('|') === 'Done, see the page.|Then run this:|Shell code block.|It takes a minute!' && md.every((s) => s.rate === 1.5 && s.lang === 'da-DK'), { md });

  // A second press turns it off: it stops speaking, and the next reply is not read.
  await hover('on', (...point) => press(true, 1, '', point));
  await hover('off again');
  await until(async () => (await pressed()) === null, 5000, 'voice chat off');
  await reply('Quiet again.');
  const again = { pressed: await pressed(), spoken: await spoken() };
  const saidAgain = (again.spoken ?? []).filter((s) => typeof s === 'object');
  check('a second press on Start voice chat stops the speaking and the next reply is not read', again.pressed !== 'true' && again.spoken?.includes('cancel') && saidAgain.length === 1 + md.length, again);

  check('switching voice chat on and off sends nothing', stub.sent.length === sent, { sent, now: stub.sent.length });

  // Two clicks on voice itself still turn it on and back off.
  await press(false, 1);
  await until(async () => (await pressed()) === 'true', 5000, 'the first voice click');
  await press(true, 2);
  await frame();
  check('control: a double click on voice chat toggles twice', (await pressed()) === null, await pressed());

  const copies = (words) => ev((text) => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].filter((b) => b.textContent.trim() === text).length, words);
  const send = async (words, on, detail) => {
    // The previous send's turn can still be coming through its stream after the 202.
    await load();
    await listen();
    if (on) {
      await press(false, 1);
      await until(async () => (await pressed()) === 'true', 5000, 'voice on before writing');
    }
    const n = stub.sent.length;
    const shown = () => copies(words);
    precondition('empty Prompt, expected voice state and no copy of these words', (await pressed()) === (on ? 'true' : null) &&
      await ev(() => document.querySelector('.convo > .composer-wrap .prompt').innerText.trim() === '') &&
      !(await shown()) && !stub.sent.some((m) => m.content === words) && stub.keyed.length === n, { words, n });
    await ev((text) => {
      document.querySelector('.convo > .composer-wrap .prompt').focus();
      document.execCommand('insertText', false, text);
    }, words);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .round-send[aria-label="Send message"]')), 5000, 'Send in place of voice chat');
    precondition('typing sent nothing', stub.sent.length === n && stub.keyed.length === n, { words, n });
    await press(false, 1, words);
    await until(() => ev((s) => !!document.querySelector(s), BUTTON), 5000, 'voice chat in place of Send');
    await press(on, detail);
    await until(async () => stub.sent.length > n && (await shown()) > 0, 15000, 'the new message taken and shown');
    await frame();
    const now = await pressed();
    check(`"${words}" goes once`, stub.sent.length === n + 1 && stub.keyed.length === n + 1 &&
      stub.sent[n].content === words && stub.keyed[n].content === words && (await shown()) === 1, { n, sent: stub.sent, requests: stub.keyed.length });
    const expected = detail === 2 ? on : !on;
    check(detail === 2 ? `double click on Send leaves voice chat ${on ? 'on' : 'off'}` : `control: click ${detail} right after Send starts voice chat`,
      now === (expected ? 'true' : null), { now });
  };
  await send('A separate click', false, 1);
  await press(true, 1);
  await until(async () => (await pressed()) === null, 5000, 'one click to turn voice off');
  await send('Keyboard activation', false, 0);
  await send('Keep reading', true, 2);
  await send('Stay quiet', false, 2);
  const answered = (words) => ev((text) => [...document.querySelectorAll('.bubble-assistant .bubble-text')].some((b) => b.textContent.trim() === text), words);
  const fresh = () => answered('A fresh answer.');
  const count = (await spoken()).length;
  precondition('no fresh answer or speech yet', !(await fresh()) && count === 0, { count });
  await reply('A fresh answer.');
  await until(fresh, 5000, 'the new answer in the conversation');
  const last = await spoken();
  check('the next live answer stays silent and no extra send follows', (await pressed()) === null &&
    last.length === count && stub.sent.length === 4 && stub.keyed.length === 4, { last, count, sent: stub.sent.length, requests: stub.keyed.length });

  // One real press on the same button, even when its action changes under the pointer or Space.
  const { fakeRecognizer } = await import('./voice-input.mjs');
  const { page } = args;
  const draft = () => ev(() => {
    const box = document.querySelector('.convo > .composer-wrap'), prompt = box.querySelector('.prompt'), button = box.querySelector('.round-send');
    return { words: prompt.innerText.trim(), label: button.getAttribute('aria-label'), pressed: button.getAttribute('aria-pressed'),
      inPrompt: document.activeElement === prompt, onButton: document.activeElement === button };
  });
  const gesture = async (space, words, during) => {
    const point = await ev((space) => {
      const button = document.querySelector('.convo > .composer-wrap .round-send');
      if (space) button.focus();
      const r = button.getBoundingClientRect();
      const press = window.__press = { events: new AbortController() };
      const options = { capture: true, signal: press.events.signal };
      button.addEventListener(space ? 'keydown' : 'pointerdown', (e) => {
        if (e.isTrusted && !e.repeat) press.down = { label: button.getAttribute('aria-label'), pressed: button.getAttribute('aria-pressed') };
      }, options);
      button.addEventListener('keyup', (e) => { if (e.isTrusted && e.key === ' ') press.up = e; }, options);
      button.addEventListener('click', (e) => { if (e.isTrusted) press.click = true; }, options);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, space);
    const key = (type, more) => page.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32, ...more });
    const mouse = (type) => page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    try {
      try {
        if (space) await key('keyDown', { text: ' ' });
        else await mouse('mousePressed');
        const down = await ev(() => window.__press.down);
        precondition('the press reached Stop with an empty Prompt or Send with this draft',
          down?.label === (words ? 'Send message' : 'Start voice chat') && down.pressed === (words ? null : 'true') && (await draft()).words === words, { down, words });
        if (during) {
          await during();
          if (space) await key('keyDown', { text: ' ', autoRepeat: true });
        }
      } finally {
        if (space) await key('keyUp');
        else await mouse('mouseReleased');
      }
      const end = await ev(() => ({ click: !!window.__press.click, prevented: window.__press.up?.defaultPrevented }));
      precondition('the same button got the click or took the Space release', end.click || (space && !!during && end.prevented), end);
    } finally {
      await ev(() => { window.__press.events.abort(); delete window.__press; });
    }
  };
  const dictate = async (space, words) => {
    const how = space ? 'Space' : 'pointer';
    await load();
    await listen();
    await ev(fakeRecognizer);
    const n = stub.sent.length;
    await press(false, 1);
    await until(async () => (await pressed()) === 'true', 5000, 'Stop voice chat before the control');
    await gesture(space, '');
    await until(async () => (await pressed()) === null, 5000, 'the whole press to turn voice chat off');
    const off = await draft();
    check(`control: ${how} on Stop voice chat with no words turns it off`, off.words === '' && off.pressed === null &&
      stub.sent.length === n && stub.keyed.length === n, off);

    await press(false, 1);
    await until(async () => (await pressed()) === 'true', 5000, 'voice chat on before dictation');
    await ev(() => {
      window.__quiet = true;
      document.querySelector('.convo > .composer-wrap .round-mic').click();
    });
    await until(() => ev(() => window.__voice.started === 1 && !!document.querySelector('.convo > .composer-wrap .round-mic[aria-pressed=true]')), 5000, 'the quiet recognizer to start');
    const before = await draft();
    precondition('empty Prompt, voice on, no copy of these words', before.inPrompt && before.words === '' && before.pressed === 'true' &&
      !(await copies(words)) && !stub.sent.some((m) => m.content === words) && stub.keyed.length === n && stub.sent.length === n, before);
    const mark = `After the ${how} press.`;
    precondition('no later reply yet', !(await answered(mark)), { mark });
    await gesture(space, '', async () => {
      // Focusing the button stops listening. Its last result still lands while Space is held.
      await ev((text) => window.__hear([text, false]), words);
      await until(async () => (await draft()).label === 'Send message', 5000, 'Send before release');
      const held = await draft();
      precondition('first words in Prompt before release', held.words === words && (space ? held.onButton : held.inPrompt) &&
        stub.sent.length === n && stub.keyed.length === n, held);
    });
    // See a later event on this page before counting sends. The stand-in has no automatic text reply.
    await reply(mark);
    await until(() => answered(mark), 5000, mark);
    const after = await draft();
    const kept = after.words === words && after.label === 'Send message' && (space ? after.onButton : after.inPrompt) &&
      stub.sent.length === n && stub.keyed.length === n && !(await copies(words));
    check(`${how} on Stop voice chat leaves the first words in Prompt and sends nothing`, kept, { after, n, sent: stub.sent, requests: stub.keyed });
    if (!kept) return; // Already red. A fresh Send needs the draft.

    await gesture(space, words);
    await until(async () => stub.sent.length > n && (await copies(words)) > 0, 15000, 'the fresh Send taken and shown');
    const sent = await draft();
    check(`a fresh ${how} press sends the dictated words once and leaves voice chat on`, sent.inPrompt && sent.words === '' && sent.pressed === 'true' &&
      stub.sent.length === n + 1 && stub.keyed.length === n + 1 && stub.sent[n].content === words && stub.keyed[n].content === words &&
      (await copies(words)) === 1, { sent, n, taken: stub.sent, requests: stub.keyed });
  };
  await dictate(false, 'book Monday');
  await dictate(true, 'book Tuesday');
}
