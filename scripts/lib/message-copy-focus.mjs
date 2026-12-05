// A message's Copy when the clipboard API refuses (app/src/components/MessageActions.tsx, through
// overlays/copied.ts): the copy goes through the hidden textarea and the copy command (chat/share.ts
// copyText), the textarea takes the focus, and the focus comes back to Copy, so the row keeps its
// actions. Copy reads Copied, or Could not copy when the copy command refuses too, and a hidden status
// says the same word to a screen reader. Before, the focus fell to the page, the row's actions vanished,
// and a refused copy said nothing. Control: with the clipboard working, it holds the reply's markdown.
// Run inside the stand-in's open conversation (behaviour.mjs, after message-actions).

const REPLY = ['The **tide** turns twice a day.', '', '- flood', '- ebb'].join('\n');
const COPY = 'button[aria-label="Copy reply"]';

export async function messageCopyFocus({ check, precondition, ev, open, base, until, wait, key, stub, windowFocus }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'when does the tide turn' },
    { seq: 2, role: 'assistant', source_markdown: REPLY },
  ];
  await open(`${base}/`);
  await windowFocus(true);
  const shown = () => ev((c) => !!document.querySelector('.bubble[data-role="assistant"] .bubble-text li') && !!document.querySelector(c), COPY);
  await until(shown, 30000, "the stored reply and its Copy").catch(() => {});
  precondition("the live page shows the stored reply and its Copy", await shown(), {});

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
      word: b?.textContent ?? null,
      focused: document.activeElement === b,
      at: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? null,
      visible: !!g && getComputedStyle(g).opacity !== '0',
      status: g?.querySelector('[role=status]')?.textContent ?? null,
      copied: window.__copied,
      exec: window.__exec,
      left: document.querySelectorAll('body > textarea[readonly]').length,
    };
  }, COPY);
  const press = async (word) => {
    await ev((c) => document.querySelector(c)?.focus(), COPY);
    await key('Enter');
    await until(async () => (await read()).word === word, 3000, word).catch(() => {});
    await wait(100);
    return read();
  };

  // The clipboard API refuses; the copy command copies.
  await clip('reject', true);
  const fell = await press('Copied');
  check("with navigator.clipboard.writeText rejecting, Enter on a reply's Copy copies its markdown through the copy command, leaves the focus on Copy with the row's actions shown, and it reads Copied, the status saying Copied",
    JSON.stringify(fell.exec) === JSON.stringify([REPLY]) && fell.focused && fell.visible && fell.word === 'Copied' && fell.status === 'Copied' && fell.left === 0, fell);

  // Both refuse.
  await clip('reject', false);
  const no = await press('Could not copy');
  check("with execCommand('copy') answering false too, the reply's Copy reads Could not copy, the status saying it, the focus still on Copy",
    no.word === 'Could not copy' && no.status === 'Could not copy' && no.focused && no.visible && no.left === 0, no);

  // Control: the clipboard works.
  await clip('ok', true);
  const yes = await press('Copied');
  check("control: with the clipboard working, the reply's Copy puts its exact markdown on the clipboard (not through the copy command) and reads Copied",
    JSON.stringify(yes.copied) === JSON.stringify([REPLY]) && yes.exec.length === 0 && yes.word === 'Copied' && yes.focused, yes);

  await ev(() => document.activeElement?.blur?.());
  stub.rows = [];
}
