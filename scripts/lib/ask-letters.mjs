// Cards.tsx QuestionCard: a choice letter stays with the question even when an answer moves focus to Prompt.
// Count repeats in capture before the card gets the first key. A run with no repeats proves nothing.
const B = { key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66 };
const X = { key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88 };

export async function askLetters({ check, precondition, ev, page, until, stub, choices, asks, say, clearPrompt }) {
  const draft = 'a draft';
  const read = () => ev(() => ({
    draft: document.querySelector('.prompt')?.innerText,
    prompt: document.activeElement.matches('.prompt'),
    focus: document.activeElement.closest('.ask-choice')?.getAttribute('aria-keyshortcuts'),
    picked: [...document.querySelectorAll('.ask-choice[aria-pressed=true]')].map((b) => b.getAttribute('aria-keyshortcuts')).join(''),
    repeats: window.__choiceKeys.repeats.map((e) => e.code),
    stopped: window.__choiceKeys.repeats.every((e) => e.defaultPrevented),
    clicks: window.__choiceKeys.clicks,
  }));
  const press = async (key, repeats = 0, afterDown) => {
    await ev(() => { window.__choiceKeys.repeats = []; window.__choiceKeys.clicks = 0; });
    const down = (autoRepeat) => page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key, text: key.key === 'Enter' ? '\r' : key.key, autoRepeat });
    try {
      await down(false);
      await afterDown?.();
      for (let i = 0; i < repeats; i++) await down(true);
    } finally {
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    }
    return read();
  };
  const card = async (id, multiSelect, run) => {
    const start = stub.choices.length;
    asks(id, 'AskUserQuestion', { questions: [{ question: multiSelect ? 'Which trees?' : 'Which tree?', multiSelect, options: ['oak', 'elm', 'ash'] }] });
    try {
      await until(async () => (await choices()).map((x) => x.letter + x.label).join() === 'Aoak,Belm,Cash', 5000, 'the tree question and its three lettered choices');
      await ev(() => document.querySelector('.prompt').focus());
      if (!multiSelect) {
        const elm = await ev(() => document.querySelectorAll('.ask .ask-choice')[1].getAttribute('aria-keyshortcuts'));
        check('the elm button exposes B as its keyboard shortcut', elm === 'B', { elm });
        await press(B);
        await until(async () => (await read()).draft === 'b', 5000, 'b typed in Prompt');
        const control = await read();
        check('b typed in Prompt while the bot asks stays there and sends no answer',
          control.prompt && control.draft === 'b' && (await choices()).length === 3 && stub.choices.length === start, control);
        await clearPrompt();
      }
      await page.send('Input.insertText', { text: draft });
      await until(async () => (await read()).draft === draft, 5000, 'the draft in Prompt');
      await ev(() => document.querySelector('.ask .ask-choice').focus());
      const before = await read();
      if (before.focus !== 'A' || before.picked || stub.choices.length !== start) throw new Error('expected focus on A with no picks or answers');
      await run(start);
    } finally {
      say('control_completed', { native: { kind: 'control_completed', operation: 'answer_approval' } });
      await clearPrompt();
      await until(() => ev(() => !document.querySelector('.turn-ask') && !document.querySelector('.prompt').innerText), 5000, 'the question gone and Prompt empty');
    }
  };

  await until(() => ev(() => !document.querySelector('.turn-ask')), 5000, 'the preceding question to be confirmed');
  precondition('Prompt is empty before the tree questions', await ev(() => document.querySelector('.prompt')?.innerText === ''), {});
  try {
    await ev(() => {
      const seen = window.__choiceKeys = { repeats: [], clicks: 0 };
      seen.picks = Object.keys(sessionStorage).filter((k) => k.startsWith('barkbot.askPicks.'));
      seen.down = (e) => { if (e.repeat) seen.repeats.push(e); };
      seen.click = (e) => { if (e.target.closest('.ask-choice')) seen.clicks++; };
      window.addEventListener('keydown', seen.down, true);
      window.addEventListener('click', seen.click, true);
    });
    await card('q-1c', false, async (start) => {
      const held = await press(B, 2, async () => {
        await until(async () => stub.choices.slice(start).some((c) => c.request_id === 'q-1c') && (await read()).prompt, 5000, 'the answer at the stand-in and focus in Prompt');
        await ev(() => { const s = getSelection(); s.selectAllChildren(document.querySelector('.prompt')); s.collapseToEnd(); });
      });
      await press(X);
      await until(async () => (await read()).draft.includes('x'), 5000, 'a fresh x in Prompt');
      const fresh = await read(), sent = stub.choices.slice(start);
      check('with focus on A, b answers once with elm', sent.length === 1 && sent[0].request_id === 'q-1c' && JSON.stringify(sent[0].answers) === '{"Which tree?":"elm"}', sent);
      check('held b leaves the draft intact when focus moves to Prompt, then x writes there',
        held.repeats.join() === 'KeyB,KeyB' && held.stopped && held.prompt && held.draft === draft && fresh.draft === draft + 'x', { held, fresh });
    });

    await card('q-held-trees', true, async (start) => {
      // One repeat exposes a second activation. Space normally clicks on release, so check the repeat itself too.
      for (const [key, code, windowsVirtualKeyCode] of [['Enter', 'Enter', 13], [' ', 'Space', 32]]) {
        const once = await press({ key, code, windowsVirtualKeyCode }, 1);
        check(`held ${code} clicks A once and leaves it picked`, once.repeats.join() === code && once.stopped && once.clicks === 1
          && once.focus === 'A' && once.picked === 'A' && once.draft === draft && stub.choices.length === start, once);
        await ev(() => document.querySelector('.ask-choice[aria-pressed=true]')?.click());
        await until(async () => { const l = await read(); return l.focus === 'A' && !l.picked; }, 5000, 'focus back on A with no picks');
      }
      const held = await press(B, 2);
      await press({ key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 });
      await until(async () => (await read()).picked.includes('A'), 5000, 'A picked after holding B');
      const both = await read();
      check('holding B then pressing A keeps focus on the card, picks both and leaves the draft alone',
        held.repeats.join() === 'KeyB,KeyB' && held.stopped && held.picked === 'B' && held.focus === 'A'
          && both.picked === 'AB' && both.focus === 'A' && both.draft === draft && stub.choices.length === start, { held, both });

      const other = await press(X, 1);
      check('control: a held letter with no choice goes to Prompt', other.repeats.join() === 'KeyX' && other.prompt && other.draft === draft + 'xx', other);
      await ev(() => document.querySelector('.ask .ask-allow:enabled').click());
      await until(() => stub.choices.slice(start).some((c) => c.request_id === 'q-held-trees'), 5000, 'the tree picks at the stand-in');
    });
  } finally {
    await ev(() => {
      window.removeEventListener('keydown', window.__choiceKeys.down, true);
      window.removeEventListener('click', window.__choiceKeys.click, true);
      for (const k of Object.keys(sessionStorage)) {
        if (k.startsWith('barkbot.askPicks.') && k.endsWith(',"q-held-trees"]') && !window.__choiceKeys.picks.includes(k)) sessionStorage.removeItem(k);
      }
      delete window.__choiceKeys;
    });
  }
}
