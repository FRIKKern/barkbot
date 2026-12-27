// Answering the bot's question card from the keyboard leaves the focus in Prompt (Cards.tsx
// QuestionCard). Before it, the pressed choice went (a one-question card turns into its answered
// card) or was disabled with Send's fieldsets, and the focus fell to the page. Control: Up and Down
// before answering keep the focus on the choices. Runs in behaviour.mjs's question section, the live
// page against the stand-in Barkpark, with its helpers passed in.

const LETTER_B = { key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 };

export async function askAnswerFocus({ check, precondition, ev, page, wait, until, key, stub, choices, asks, say }) {
  const where = () => ev(() => {
    const f = document.activeElement;
    if (f?.matches('.find-field')) return 'find';
    return f?.classList.contains('ask-choice') ? 'choice:' + (f.querySelector('.ask-label')?.textContent ?? '') : f?.closest('.prompt') ? 'prompt' : f?.className || f?.tagName || null;
  });
  const mouse = async ([x, y]) => {
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  const gone = async (what) => {
    say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
    await until(async () => (await choices()).length === 0, 5000, what).catch(() => {});
  };

  // A card left up by an earlier rule goes first.
  if ((await choices()).length) await gone('a card left from a first try to go');

  // One question: the focus on its first choice, Down and Up stay on the choices, then b answers.
  asks('q-1f', 'AskUserQuestion', { questions: [{ question: 'Which bird?', multiSelect: false, options: ['crow', 'wren', 'tern'] }] });
  await until(async () => (await choices()).length === 3, 5000, 'the bird question card').catch(() => {});
  await wait(300);
  const ch0 = stub.choices.length;
  const start = await ev(() => { const b = document.querySelector('.ask .ask-choice'); b?.focus(); return document.activeElement === b; });
  precondition('the bird question shows its three choices, the focus on A', start && (await choices()).length === 3, { start });
  await key('ArrowDown'); await wait(150);
  const down = await where();
  await key('ArrowUp'); await wait(150);
  const up = await where();
  check('control: Down and Up before answering keep the focus on the choices, nothing sent', down === 'choice:wren' && up === 'choice:crow' && stub.choices.length === ch0, { down, up, sent: stub.choices.slice(ch0) });
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...LETTER_B, text: 'b' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...LETTER_B });
  await until(() => stub.choices.length > ch0, 5000, 'the bird answer to reach the stand-in').catch(() => {});
  await wait(300);
  const one = { sent: stub.choices.slice(ch0), at: await where() };
  check('b pressed on a one-question card answers it and the focus is in Prompt', one.sent.length === 1 && JSON.stringify(one.sent[0].answers) === '{"Which bird?":"wren"}' && one.at === 'prompt', one);
  await gone('the bird card to go');

  // Two questions: a pick in each, then Enter on the focused Send.
  asks('q-1g', 'AskUserQuestion', { questions: [{ question: 'Which boat?', multiSelect: false, options: ['skiff', 'yawl'] }, { question: 'Which oar?', multiSelect: false, options: ['long', 'short'] }] });
  await until(async () => (await choices()).length === 4, 5000, 'the two-question card').catch(() => {});
  await wait(300);
  const ch1 = stub.choices.length;
  const ready = await ev(() => {
    const cs = [...document.querySelectorAll('.ask .ask-choice')];
    cs[0]?.click(); cs[3]?.click();
    return true;
  });
  await wait(200);
  const onSend = await ev(() => { const s = document.querySelector('.ask .ask-allow'); s?.focus(); return !!s && !s.disabled && document.activeElement === s; });
  precondition('the two-question card has a pick in each and the focus on its Send', ready && onSend, { onSend });
  await key('Enter');
  await until(() => stub.choices.length > ch1, 5000, 'the two answers to reach the stand-in').catch(() => {});
  await wait(300);
  const two = { sent: stub.choices.slice(ch1), at: await where() };
  check('Send pressed from the keyboard on a two-question card answers both and the focus is in Prompt', two.sent.length === 1 && JSON.stringify(two.sent[0].answers) === '{"Which boat?":"skiff","Which oar?":"short"}' && two.at === 'prompt', two);
  await gone('the two-question card to go');

  // A real mouse press has detail 1. A scripted click would exercise the keyboard path.
  const fruit = async (id, multiSelect) => {
    asks(id, 'AskUserQuestion', { questions: [{ question: 'Fruit?', multiSelect, options: ['plum', 'pear'] }] });
    await until(async () => (await choices()).length === 2, 5000, 'the fruit choices');
    await wait(300);
    await ev(() => document.querySelector('.ask .ask-choice')?.focus());
    precondition('the fruit card starts with focus on plum', (await where()) === 'choice:plum', { id });
  };
  for (const multi of [false, true]) {
    const id = multi ? 'q-mouse-send' : 'q-mouse-choice', from = stub.choices.length;
    if (multi) {
      await ev(() => window.dispatchEvent(new Event('barkbot:find')));
      await until(async () => (await where()) === 'find', 3000, 'Find to open');
    }
    await fruit(id, multi);
    await mouse((await choices())[1].at);
    if (multi) {
      await wait(200);
      const spot = await ev(() => {
        const r = document.querySelector('.ask .ask-allow:enabled')?.getBoundingClientRect();
        return r && [r.x + r.width / 2, r.y + r.height / 2];
      });
      precondition('the pick enables Send with the focus still on pear', !!spot && (await where()) === 'choice:pear' && stub.choices.length === from, { spot });
      await mouse(spot);
    }
    await until(() => stub.choices.length > from, 5000, 'the pointer answer');
    await wait(200);
    const sent = stub.choices.slice(from), at = await where();
    check(`a mouse press on ${multi ? 'Send with Find open' : 'a direct choice'} answers once without focusing Prompt or Find`,
      sent.length === 1 && sent[0].request_id === id && JSON.stringify(sent[0].answers) === JSON.stringify({ 'Fruit?': multi ? ['pear'] : 'pear' }) && at !== 'prompt' && at !== 'find', { sent, at });
    await gone('the pointer card to go');
  }
  // Find is still open. A key returns there even though the pointer did not.
  const fromSpace = stub.choices.length;
  await fruit('q-space', false);
  const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...space, text: ' ' });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...space });
  await until(() => stub.choices.length > fromSpace, 5000, 'the Space answer');
  const bySpace = { sent: stub.choices.slice(fromSpace), at: await where() };
  check('Space on plum submits once and returns focus to Find', bySpace.sent.length === 1 && bySpace.sent[0].answers['Fruit?'] === 'plum' && bySpace.at === 'find', bySpace);
  await gone('the keyboard card to go');
  await ev(() => document.querySelector('.find-close')?.click());
  await until(() => ev(() => !document.querySelector('.find-field')), 3000, 'Find to close');

  // Allow and Deny (Transcript.tsx answerAsk) go the same way: disabled at the press, then gone with their card.
  const leave = () => ev(() => { const c = document.querySelector('.ask-leave'); const b = c?.querySelector('.ask-allow'); const r = b?.getBoundingClientRect(); return { what: c?.querySelector('.ask-detail')?.textContent ?? null, locked: b?.disabled ?? null, at: r ? [r.x + r.width / 2, r.y + r.height / 2] : null }; });
  const standOn = (button) => ev((q) => { const b = document.querySelector('.ask-leave ' + q); b?.focus(); return !!b && !b.disabled && document.activeElement === b; }, button);
  const errorLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? '');
  const confirmed = () => say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
  const comes = async (id, command) => {
    asks(id, 'Bash', { command });
    await until(async () => (await leave()).what === command, 5000, `the card for ${command}`).catch(() => {});
  };
  const a0 = stub.answers.length;
  await comes('l-1', 'heron');
  const onAllow = await standOn('.ask-allow');
  precondition('the card asks leave for heron and the focus is on its Allow', onAllow && (await leave()).what === 'heron' && stub.answers.length === a0, { onAllow });
  await key('Enter');
  await until(() => stub.answers.length > a0, 5000, 'the Allow to reach the stand-in').catch(() => {});
  await wait(200);
  const allowed = { sent: stub.answers.slice(a0), card: await leave(), at: await where() };
  // Another card right behind it: the focus stays in Prompt, and nothing answers the new one.
  confirmed();
  await comes('l-2', 'linnet');
  await wait(200);
  const behind = { sent: stub.answers.length - a0, card: await leave(), at: await where() };
  check('Enter on Allow answers that ask once and the focus is in Prompt, also when another card comes in its place, which nothing answers',
    allowed.sent.length === 1 && allowed.sent[0].request_id === 'l-1' && allowed.sent[0].decision === 'allow' && allowed.card.locked === true && allowed.at === 'prompt'
      && behind.sent === 1 && behind.card.what === 'linnet' && behind.card.locked === false && behind.at === 'prompt',
    { allowed, behind });

  // Refused: the card stays, can be answered again, and the focus is in Prompt all the same.
  stub.failApproval = 403;
  const onDeny = await standOn('.ask-deny');
  await key('Enter');
  await until(async () => /did not reach/.test(await errorLine()), 5000, 'the line on the refused answer').catch(() => {});
  await wait(200);
  stub.failApproval = 0;
  const refused = { line: await errorLine(), sent: stub.answers.length - a0, card: await leave(), at: await where() };
  const again = await standOn('.ask-deny');
  await key('Enter');
  await until(() => stub.answers.length > a0 + 1, 5000, 'the Deny to reach the stand-in').catch(() => {});
  await wait(200);
  const denied = { sent: stub.answers.slice(a0 + 1), at: await where() };
  check('Enter on Deny whose answer is refused leaves the card, its buttons alive, and the focus in Prompt; pressed again it answers, the focus in Prompt',
    onDeny && /did not reach/.test(refused.line) && refused.sent === 1 && refused.card.what === 'linnet' && refused.card.locked === false && refused.at === 'prompt'
      && again && denied.sent.length === 1 && denied.sent[0].request_id === 'l-2' && denied.sent[0].decision === 'deny' && denied.at === 'prompt',
    { onDeny, refused, again, denied });
  confirmed();

  // Control: a press of the mouse gives Prompt no focus (as a finger's: on a phone the keyboard would come up over the conversation).
  await comes('l-3', 'plover');
  await wait(300);
  const spot = (await leave()).at;
  await standOn('.ask-allow');
  if (spot) await mouse(spot);
  await until(() => stub.answers.length > a0 + 2, 5000, 'the pressed Allow to reach the stand-in').catch(() => {});
  await wait(200);
  const pressed = { sent: stub.answers.slice(a0 + 2), at: await where() };
  check('control: Allow pressed with the mouse answers and does not put the focus in Prompt', pressed.sent.length === 1 && pressed.sent[0].request_id === 'l-3' && pressed.sent[0].decision === 'allow' && pressed.at !== 'prompt', pressed);
  confirmed();
  await until(async () => (await leave()).what === null, 5000, 'the last card to go').catch(() => {});

  // Enter held on Allow, a draft in Prompt: the repeats come where the focus is now, and are not Prompt's Enter. After it is let go, one is.
  const box = () => ev(() => ({ draft: document.querySelector('.convo > .composer-wrap .prompt')?.innerText.trim() ?? null, quiet: document.querySelector('.convo > .composer-wrap .composer-quiet')?.textContent ?? null }));
  await comes('l-4', 'teal');
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.focus());
  await page.send('Input.insertText', { text: 'a draft that waits' });
  const onHeld = await standOn('.ask-allow'), before = await box(), a1 = stub.answers.length, s1 = stub.sent.length;
  precondition('a card asks leave for teal, a draft waits in Prompt with no line over it, and the focus is on Allow', onHeld && before.draft === 'a draft that waits' && before.quiet === '', { onHeld, before });
  const ENTER = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  for (const autoRepeat of [false, true, true]) { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...ENTER, text: '\r', autoRepeat }); await wait(50); }
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...ENTER });
  await until(() => stub.answers.length > a1, 5000, 'the held Allow to reach the stand-in').catch(() => {});
  await wait(300);
  const heldOn = { answers: stub.answers.slice(a1).map((x) => [x.request_id, x.decision]), sent: stub.sent.length - s1, at: await where(), ...(await box()) };
  await key('Enter');
  await until(async () => /still answering/.test((await box()).quiet ?? ''), 3000, 'the line on a new Enter').catch(() => {});
  const fresh = { sent: stub.sent.length - s1, ...(await box()) };
  check('Enter held on Allow answers once, and its repeats do nothing to the draft in Prompt: not sent, not changed, no line over it (control: let go and pressed anew, Enter is Prompt\'s, and the line says the bot is still answering)',
    JSON.stringify(heldOn.answers) === '[["l-4","allow"]]' && heldOn.sent === 0 && heldOn.at === 'prompt' && heldOn.draft === 'a draft that waits' && heldOn.quiet === ''
      && fresh.sent === 0 && fresh.draft === 'a draft that waits' && /still answering/.test(fresh.quiet ?? ''),
    { heldOn, fresh });
  await ev(() => { const p = document.querySelector('.convo > .composer-wrap .prompt'); if (p) { p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); } });
  confirmed();
  await until(async () => (await leave()).what === null, 5000, 'the held card to go').catch(() => {});

  // Two asks at once: the first keeps its place and the focus on its Allow; answered, the second comes, and waits for an answer of its own.
  const a2 = stub.answers.length;
  await comes('l-5', 'curlew');
  const onFirst = await standOn('.ask-allow');
  asks('l-6', 'Bash', { command: 'dunlin' });
  await wait(300);
  const both = { card: (await leave()).what, on: await ev(() => document.activeElement?.closest('.ask-leave')?.querySelector('.ask-detail')?.textContent ?? null) };
  await key('Enter');
  await until(() => stub.answers.length > a2, 5000, 'the first Allow to reach the stand-in').catch(() => {});
  confirmed();
  await until(async () => (await leave()).what === 'dunlin', 5000, 'the second card').catch(() => {});
  const second = { ...(await leave()), at: await where(), sent: stub.answers.slice(a2).map((x) => [x.request_id, x.decision]) };
  await wait(600); // a press right after the first card's is not for this one
  await ev(() => document.querySelector('.ask-leave .ask-deny')?.click());
  await until(() => stub.answers.length > a2 + 1, 5000, 'the second answer to reach the stand-in').catch(() => {});
  const last = stub.answers.slice(a2).map((x) => [x.request_id, x.decision]);
  confirmed();
  await until(async () => (await leave()).what === null, 5000, 'the second card to go').catch(() => {});
  check('a second ask while one waits: the first card stays with the focus on its Allow, Enter allows that one, and the second then stands there with its own answer to give (Deny)',
    onFirst && both.card === 'curlew' && both.on === 'curlew' && JSON.stringify(second.sent) === '[["l-5","allow"]]' && second.what === 'dunlin' && second.locked === false && second.at === 'prompt'
      && JSON.stringify(last) === '[["l-5","allow"],["l-6","deny"]]' && (await leave()).what === null,
    { onFirst, both, second, last });

  // A card answered in another tab goes by itself, the focus on its Allow, a draft in Prompt: the Enter that was on its way does nothing.
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.focus());
  await page.send('Input.insertText', { text: 'a draft that waits' });
  await comes('l-7', 'whimbrel');
  const onLast = await standOn('.ask-allow'), a3 = stub.answers.length, s3 = stub.sent.length;
  confirmed();
  await until(async () => (await leave()).what === null, 5000, 'the card answered elsewhere to go').catch(() => {});
  const left = { card: (await leave()).what, at: await ev(() => document.activeElement?.matches('.transcript') ? 'conversation' : document.activeElement?.tagName ?? null) };
  await key('Enter');
  await wait(200);
  const late = { answers: stub.answers.length - a3, sent: stub.sent.length - s3, ...(await box()) };
  check('a card answered in another tab goes with the focus on its Allow: the focus is on the conversation, and the Enter that was on its way answers nothing, sends nothing and leaves the draft',
    onLast && left.card === null && left.at === 'conversation' && late.answers === 0 && late.sent === 0 && late.draft === 'a draft that waits' && late.quiet === '',
    { onLast, left, late });
  await ev(() => { const p = document.querySelector('.convo > .composer-wrap .prompt'); if (p) { p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); } });
  stub.answers.splice(a0);
}
