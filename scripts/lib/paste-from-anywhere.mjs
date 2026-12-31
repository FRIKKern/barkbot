// A paste with the focus in no field goes into Prompt (app/src/components/Composer.tsx, useTypeToBox), as a letter typed there and a file dropped there do.
// On the live page with Ada (`first`), against the stand-in Barkpark: a real press on the words of a message, then a real Command+V from the real clipboard.
// On the old code the first check is red and its answer says what a person met: `nowhere` is true when the words are nowhere on the page, no
// picture or file waits, and no line says anything. That the browser did tell the page of the paste is a precondition, so a red is never a paste that was not made.
// Controls: with Find open Prompt is not touched, and a paste made in Prompt goes in once.
import { hands } from './keep-words.mjs';

export async function pasteFromAnywhere(rule) {
  const { check, precondition, ev, base, until, wait, page, windowFocus, stub, first } = rule;
  const kept = stub.rowsBy.get(first.session);
  const { state, settle, go, write, clear, forget } = hands(rule);
  const mayCopy = async (setting) => { for (const more of [{}, { allowWithoutSanitization: true }]) await page.send('Browser.setPermission', { permission: { name: 'clipboard-write', ...more }, setting, origin: base }); };
  const copy = (text) => ev((t) => navigator.clipboard.writeText(t), text);
  const copyPicture = () => ev(async () => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30); const png = await new Promise((r) => c.toBlob(r)); await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); });
  /** Command+V, as in type-early.mjs. Gives back how many pastes the browser told the page of. */
  const paste = async () => {
    await ev(() => { window.__pastes = 0; window.addEventListener('paste', (e) => { if (e.isTrusted) window.__pastes++; }, { capture: true, once: true }); });
    const v = { key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 4 };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...v, commands: ['paste'] });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...v });
    await wait(500);
    return ev(() => window.__pastes);
  };
  const SAYS = 'apples are for Ada', OLD = 'First half,', WORDS = 'pasted pears';
  /** A press on the words of the message, as a person reads there. */
  const press = async () => {
    const at = await ev((says) => {
      const walk = document.createTreeWalker(document.querySelector('.transcript'), NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (walk.currentNode.data.includes(says)) { const r = document.createRange(); r.selectNodeContents(walk.currentNode); const b = r.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }
      return null;
    }, SAYS);
    if (at) for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
    await wait(100);
    return ev(() => !!document.activeElement && !document.activeElement.closest('.prompt, input, textarea'));
  };
  const seen = async (words) => {
    const { prompt, chips, line } = await state();
    const more = await ev((w) => ({ focus: document.activeElement === document.querySelector('.convo > .composer-wrap .prompt'), onPage: document.body.innerText.includes(w), quiet: document.querySelector('.composer-quiet')?.textContent ?? '' }), words);
    return { prompt, chips, line, ...more, nowhere: !more.onPage && !chips.length && !line && !more.quiet };
  };

  try {
    stub.rowsBy.set(first.session, [{ seq: 1, role: 'user', source_markdown: SAYS }]);
    await go(first);
    await windowFocus(true);
    await mayCopy('granted');
    const start = await state();
    precondition(`${first.name}'s box is empty and nothing waits`, start.header === first.name && start.prompt === '' && !start.chips.length && !start.line, start);

    await copy(WORDS); await write(OLD);
    const out = await press(), told = await paste();
    precondition('the focus is on the page, and the browser tells the page of the paste, once', out && told === 1, { out, told });
    const words = await seen(WORDS);
    check('words pasted after a press on a message stand last in Prompt, which has the focus', words.prompt === `${OLD}${WORDS}` && words.focus && !words.chips.length, words);
    await clear();

    await copyPicture();
    const outP = await press(), toldP = await paste();
    precondition('the same for the picture', outP && toldP === 1, { outP, toldP });
    await settle((s) => s.chips.length > 0, 5000);
    const picture = await seen('image.png');
    check('a picture pasted after a press on a message waits in the message box, once', picture.chips.length === 1 && picture.prompt === '' && picture.focus, picture);
    await clear();

    await copy('x'.repeat(5000));
    const outL = await press(), toldL = await paste();
    precondition('the same for the long words', outL && toldL === 1, { outL, toldL });
    await settle((s) => s.chips.length > 0, 5000);
    const long = await seen('x'.repeat(5000));
    check('5,000 characters pasted after a press on a message wait as Pasted text.txt, and the line says so', long.prompt === '' && long.chips.join() === 'Pasted text.txt' && /The pasted text waits as a file/.test(long.line ?? ''), long);
    await clear();

    await copy(WORDS);
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
    await paste();
    const own = await seen(WORDS);
    check('control: a paste made in Prompt goes in once', own.prompt === WORDS && !own.chips.length, own);
    await clear();

    await press();
    const f = { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2 };
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, ...f });
    await until(() => ev(() => !!document.querySelector('.find-bar .find-field')), 5000, 'Find').catch(() => {});
    await press();
    const find = await ev(() => !!document.querySelector('.find-bar .find-field')), toldF = await paste();
    precondition('Find is open, and the paste is made', find && toldF === 1, { find, toldF });
    const beside = await seen(WORDS);
    check('control: with Find open a paste does not touch Prompt', beside.prompt === '' && !beside.chips.length && !beside.focus, beside);
  } finally {
    await mayCopy('prompt').catch(() => {});
    stub.rowsBy.set(first.session, kept);
    await forget();
  }
}
