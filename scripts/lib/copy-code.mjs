// A reply's code block has a Copy code button (app/src/components/Transcript.tsx CodeBlock): a press
// puts the block's inner text on the clipboard (no fences, newlines kept) and its status reads Copied.
// The fence's language word (```ts) is a .code-lang caption on its box and never copied; a bare fence
// has no caption. Control: a paragraph has none. Run inside the stand-in's open conversation (behaviour.mjs, after replyMarkdown).
export async function copyCode({ check, precondition, ev, open, base, until, stub, key }) {
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show me' },
    { seq: 2, role: 'assistant', source_markdown: ['Here it is:', '', '```ts', 'const a = 1', '  return a', '```', '', 'And a `chip` too.', '', '```', 'plain', '```'].join('\n') },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return {
      shown: !!a?.querySelector('pre'),
      buttons: a ? [...a.querySelectorAll('button[aria-label="Copy code"]')].map((b) => ({ text: b.textContent, inPre: !!b.closest('.code-box')?.querySelector('pre'), inP: !!b.closest('p') })) : [],
      langs: a ? [...a.querySelectorAll('.code-box')].map((b) => [...b.querySelectorAll('.code-lang')].map((c) => c.textContent)) : [],
      paraButtons: a ? [...a.querySelectorAll('p')].filter((p) => p.querySelector('button')).length : -1,
      paras: a ? a.querySelectorAll('p').length : 0,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply with a code block').catch(() => {});
  const before = await read();
  precondition('the live page shows the stored reply with a code block', before.shown, { before });
  // A stub clipboard: the page's own writeText, recorded.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await ev(() => document.querySelector('.bubble[data-role="assistant"] button[aria-label="Copy code"]')?.click());
  const readCopy = () => ev(() => {
    const blocks = document.querySelectorAll('.bubble[data-role="assistant"] .code-box');
    return {
      copied: window.__copied,
      label: blocks[0]?.querySelector('.code-copy')?.textContent,
      status: blocks[0]?.querySelector('.code-status[role="status"][aria-live="polite"]')?.textContent,
      otherStatus: blocks[1]?.querySelector('.code-status')?.textContent,
    };
  });
  await until(async () => (await readCopy()).status === 'Copied', 3000, 'Copied').catch(() => {});
  const after = await readCopy();
  check('a stand-in reply with a fenced block: Copy code writes its inner text to a stub clipboard and only that block announces Copied',
    before.buttons.length === 2 && before.buttons[0].text === 'Copy' && before.buttons[0].inPre
      && JSON.stringify(after.copied) === JSON.stringify(['const a = 1\n  return a']) && after.label === 'Copy' && after.status === 'Copied' && after.otherStatus === '', { before, after });
  check("a fence's language word: a ```ts block shows a 'ts' caption, a bare fence none, and Copy leaves the word out",
    JSON.stringify(before.langs) === JSON.stringify([['ts'], []]) && after.copied.length === 1 && !after.copied[0].includes('ts'), { before, after });
  check('control: a paragraph has no Copy code (nor an inline code chip)', before.paras === 2 && before.paraButtons === 0 && before.buttons.every((b) => !b.inP), { before });
  // A block wider than the bubble takes the keyboard focus and scrolls with the arrow keys; one that fits stays out of the tab order.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'a long one' },
    { seq: 2, role: 'assistant', source_markdown: ['```', `const line = '${'x'.repeat(300)}'`, '```', '', '```', 'short', '```'].join('\n') },
  ];
  await open(`${base}/`);
  const pres = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text pre')].map((p) => ({ tab: p.getAttribute('tabindex'), label: p.getAttribute('aria-label'), wide: p.scrollWidth > p.clientWidth })));
  await until(async () => { const p = await pres(); return p.length === 2 && p[0].tab === '0'; }, 30000, 'the wide code block').catch(() => {});
  const wide = await pres();
  precondition('the live page shows the stored reply with a wide and a short code block', wide.length === 2 && wide[0].wide && !wide[1].wide, { wide });
  await ev(() => { const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text pre'); p.scrollLeft = 0; p.focus(); });
  await key('ArrowRight');
  await until(async () => (await ev(() => document.querySelector('.bubble[data-role="assistant"] .bubble-text pre').scrollLeft)) > 0, 2000, 'scrolled').catch(() => {});
  const moved = await ev(() => { const p = document.querySelector('.bubble[data-role="assistant"] .bubble-text pre'); return { focused: document.activeElement === p, left: p.scrollLeft }; });
  check("a 300-character code line: its pre takes the focus (tabindex 0, labelled 'Code') and ArrowRight scrolls it sideways",
    wide[0].tab === '0' && wide[0].label === 'Code' && moved.focused && moved.left > 0, { wide, moved });
  check('control: a code block that fits has no tabindex and no label', wide[1].tab === null && wide[1].label === null, { wide });
  stub.rows = [];
}
