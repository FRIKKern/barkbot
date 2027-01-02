// Words that come back to the open box, their send having failed (Composer.tsx, Box.put): with nothing done since the bot was
// opened the box has the focus, and Enter sends them once. Whatever a person is at meanwhile keeps the focus: Find, a dialog, a
// message they are on, the page they scroll by keyboard, and on a phone, where the focus would bring the keyboard up.
// Nor is it taken while the person is in another window.
// Two bots with a conversation each, `first` and `second`, against the stand-in Barkpark; each case: a message on its way,
// `second` picked and `first` again, then the case, then the send fails.
import { hands } from './keep-words.mjs';

export async function keepWordsFocus(rule) {
  const { check, precondition, ev, until, wait, key, page, stub, first, second, windowFocus } = rule;
  const kept = [first, second].map((b) => [b.session, stub.rowsBy.get(b.session)]);
  const { state, own, go, pick, write, letGo, onItsWay, clear, forget } = hands(rule);
  const on = () => ev(() => { const a = document.activeElement; return a?.matches('.prompt') ? 'Prompt' : a?.matches('.find-field') ? 'Find' : a?.closest('[role=dialog]') ? 'dialog' : a?.closest('.transcript') ? 'message' : a === document.body ? 'page' : a?.getAttribute('aria-label') ?? a?.tagName ?? null; });
  const press = async (k, code, vk, modifiers = 0) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers }); await wait(150); };
  const touch = (enabled) => page.send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: enabled ? 5 : 1 });
  /** A message fails after its bot is open again and `meanwhile` is done; where the focus was, and is once its words are back. */
  const back = async (words, meanwhile) => {
    await go(first);
    const h = stub.heldSends.length;
    stub.holdSend = true;
    await write(words); await key('Enter');
    const away = await onItsWay(h);
    if (!away) throw new Error('timed out waiting for the message on its way');
    // A scripted tile click leaves focus where it was. Start on the page before
    // either pick, or the waiting box rightly carries Prompt's focus both ways.
    const sending = await on();
    precondition('the send is held with Prompt focused', away && sending === 'Prompt', { away, sending });
    await ev(() => document.activeElement.blur());
    precondition('the page has focus before either pick', await on() === 'page', {});
    for (const bot of [second, first]) {
      const picked = await pick(bot);
      precondition('the conversation opened for ' + bot.name, own(bot, picked), picked);
    }
    await until(async () => /still on its way/.test((await state()).over ?? ''), 5000, 'the pending send on return');
    const opened = await on(), pending = await state();
    precondition('the page has focus and the words have not returned', opened === 'page' && pending.prompt === '', { opened, pending });
    await meanwhile?.();
    const before = await on();
    letGo(false);
    await until(async () => (await state()).prompt === words, 8000, 'the failed words back in Prompt');
    await wait(300);
    return { away, before, after: await on(), prompt: (await state()).prompt };
  };
  const stays = (r, words, at) => r.away && r.prompt === words && r.before === at && r.after === at;

  try {
    first.says = 'apples are for Ada'; second.says = 'bananas are for Bea';
    for (const b of [first, second]) stub.rowsBy.set(b.session, [{ seq: 1, role: 'user', source_markdown: b.says }]);
    const mod = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;

    const none = await back('nothing done since'), s0 = stub.sent.length;
    await key('Enter'); await until(() => stub.sent.length > s0, 5000, 'the words'); await wait(500);
    const sent = stub.sent.slice(s0).map((m) => m.content), empty = (await state()).prompt === '';
    check('words that come back to the open box with nothing done since the bot was opened: the box has the focus, and Enter sends them once', none.away && none.before === 'page' && none.after === 'Prompt' && JSON.stringify(sent) === '["nothing done since"]' && empty, { none, sent, empty });

    const find = await back('while finding', () => press('f', 'KeyF', 70, mod));
    check('… while a person is in Find: Find keeps the focus', stays(find, 'while finding', 'Find'), find);
    await clear();

    const dialog = await back('in a dialog', async () => { await ev(() => document.querySelector('button[aria-label="New Bot"]').click()); await until(async () => (await on()) === 'dialog', 5000, 'the dialog').catch(() => {}); });
    check('… while a dialog is open: it keeps the focus', stays(dialog, 'in a dialog', 'dialog'), dialog);
    await press('Escape', 'Escape', 27); await clear();

    const message = await back('on a message', () => ev(() => document.querySelector('.transcript [data-key][tabindex="0"]')?.focus()));
    check('… while a person is on a message with the keyboard: the message keeps the focus', stays(message, 'on a message', 'message'), message);
    await clear();

    const reading = await back('while reading', () => press('ArrowUp', 'ArrowUp', 38));
    check('… while a person moves through the page by keyboard, the focus on the page itself: it stays there', stays(reading, 'while reading', 'page'), reading);
    await clear();

    const away = await back('in another window', () => windowFocus(false)), out = await ev(() => !document.hasFocus());
    await windowFocus(true);
    precondition('the window without the focus', out, { out });
    check('… while the person is in another window: the focus is left alone', stays(away, 'in another window', 'page'), away);
    await clear();

    await touch(true);
    const phone = await back('on a phone'), coarse = await ev(() => matchMedia('(pointer: coarse)').matches);
    await touch(false);
    precondition('a phone\'s coarse pointer', coarse, { coarse });
    check('… on a phone: the box is left alone, so no keyboard comes up', stays(phone, 'on a phone', 'page'), phone);
    await clear();
  } finally {
    stub.holdSend = false; stub.heldSends.splice(0).forEach((answer) => answer());
    await touch(false).catch(() => {}); await windowFocus(true).catch(() => {});
    await forget();
    for (const [id, r] of kept) if (r) stub.rowsBy.set(id, r); else stub.rowsBy.delete(id);
  }
}
