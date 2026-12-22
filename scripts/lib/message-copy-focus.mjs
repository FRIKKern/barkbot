// A message's Copy (its More menu, app/src/components/MessageActions.tsx) when the clipboard API refuses: the
// copy goes through the hidden textarea and the copy command (chat/copy-text.ts), and the focus ends on the
// message's More, so the row keeps its actions. A note over the button reads Copied, or Could not copy when the
// copy command refuses too, and the page's polite status says the same word to a screen reader. Before, the
// focus fell to the page, the row's actions vanished, and a refused copy said nothing. Control: with the
// clipboard working, it holds the reply's markdown.
// Run inside the stand-in's open conversation (behaviour.mjs, after message-actions).

const REPLY = ['The **tide** turns twice a day.', '', '- flood', '- ebb'].join('\n');
const MORE = '.turn-assistant .msg-action[data-act="more"]';

export async function messageCopyFocus({ check, precondition, ev, open, base, until, wait, key, stub, windowFocus }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'when does the tide turn' },
    { seq: 2, role: 'assistant', source_markdown: REPLY },
  ];
  await open(`${base}/`);
  await windowFocus(true);
  const shown = () => ev((c) => !!document.querySelector('.bubble[data-role="assistant"] .bubble-text li') && !!document.querySelector(c), MORE);
  await until(shown, 30000, 'the stored reply and its More').catch(() => {});
  precondition('the live page shows the stored reply and its More', await shown(), {});

  // writeText: 'reject' refuses, 'ok' records; the copy command records the hidden textarea's text and answers ok.
  const clip = (mode, ok) => ev(([mode, ok]) => {
    window.__copied = [];
    window.__exec = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (t) => { if (mode === 'reject') throw new Error('refused'); window.__copied.push(t); } },
    });
    document.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      window.__exec.push([...document.querySelectorAll('body > textarea[readonly]')].pop()?.value ?? null);
      return ok;
    };
  }, [mode, ok]);
  const read = () => ev((c) => {
    const b = document.querySelector(c);
    const g = b?.closest('.msg-actions');
    return {
      word: document.querySelector('[role=tooltip]')?.textContent ?? null,
      focused: document.activeElement === b,
      at: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? null,
      visible: !!g && getComputedStyle(g).opacity === '1',
      status: document.querySelector('#barkbot-said')?.textContent ?? null,
      copied: window.__copied,
      exec: window.__exec,
      left: document.querySelectorAll('body > textarea[readonly]').length,
    };
  }, MORE);
  // More, then its first row, Copy, by the keyboard; the last note has gone first.
  const press = async (word) => {
    await until(async () => (await read()).word === null, 4000, 'the last note to go').catch(() => {});
    await ev((c) => document.querySelector(c)?.focus(), MORE);
    await key('Enter');
    await until(() => ev(() => document.activeElement?.getAttribute('role') === 'menuitem'), 3000, 'the menu').catch(() => {});
    await key('Enter');
    await until(async () => { const r = await read(); return r.word === word && r.status === word; }, 3000, word).catch(() => {});
    await wait(200);
    return read();
  };

  // The clipboard API refuses; the copy command copies.
  await clip('reject', true);
  const fell = await press('Copied');
  check("with navigator.clipboard.writeText rejecting, a reply's Copy copies its markdown through the copy command, leaves the focus on More with the row's actions shown, and a note reads Copied, the status saying it",
    JSON.stringify(fell.exec) === JSON.stringify([REPLY]) && fell.focused && fell.visible && fell.word === 'Copied' && fell.status === 'Copied' && fell.left === 0, fell);

  // Both refuse.
  await clip('reject', false);
  const no = await press('Could not copy');
  check("with execCommand('copy') answering false too, the note reads Could not copy, the status saying it, the focus still on More",
    no.word === 'Could not copy' && no.status === 'Could not copy' && no.focused && no.visible && no.left === 0, no);

  // Control: the clipboard works.
  await clip('ok', true);
  const yes = await press('Copied');
  check("control: with the clipboard working, the reply's Copy puts its exact markdown on the clipboard (not through the copy command) and reads Copied",
    JSON.stringify(yes.copied) === JSON.stringify([REPLY]) && yes.exec.length === 0 && yes.word === 'Copied' && yes.focused, yes);

  await ev(() => document.activeElement?.blur?.());
  stub.rows = [];
}
