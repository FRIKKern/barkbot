// Code you fence in your own message shows in a reply's code box (app/src/components/CodeBlock.tsx, used by
// OwnText.tsx): the fence's language word as a .code-lang caption, its keywords coloured (.tok-kw), and a
// Copy code button that copies only the code. Before, your own block was a bare pre: no caption, no colours,
// no Copy. After a press the accessible name stays Copy code (read through the Accessibility domain)
// and the already mounted status says Copied. Control: **words** in your message stay as typed.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
const MINE = '.bubble[data-role="user"] .bubble-text';
const COPY = `${MINE} .code-box .code-copy`;

export async function ownCodeBox({ check, precondition, ev, open, base, until, stub, page }) {
  const nameOf = async (sel) => {
    const r = await page.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)})` });
    const objectId = r.result?.objectId;
    if (!objectId) return null;
    const ax = await page.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false });
    await page.send('Runtime.releaseObject', { objectId }).catch(() => {});
    return ax.nodes?.[0]?.name?.value ?? null;
  };
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: ['try this', '```ts', 'const a = 1', '```', '**words**'].join('\n') },
    { seq: 2, role: 'assistant', source_markdown: 'Noted.' },
  ];
  await open(`${base}/`);
  await page.send('Accessibility.enable').catch(() => {});
  const read = (s) => ev((m) => {
    const u = document.querySelector(m);
    return {
      shown: !!u,
      boxes: u ? u.querySelectorAll('.code-box').length : 0,
      langs: u ? [...u.querySelectorAll('.code-lang')].map((c) => c.textContent) : [],
      code: u?.querySelector('.code-box pre')?.textContent ?? null,
      kw: u ? [...u.querySelectorAll('.code-box .tok-kw')].map((k) => k.textContent) : [],
      button: u?.querySelector('.code-box .code-copy')?.textContent ?? null,
      strong: u ? u.querySelectorAll('strong, b, h1, h2, h3, li').length : -1,
      words: u ? [...u.querySelectorAll('p')].map((p) => p.textContent) : [],
    };
  }, s);
  await until(async () => (await read(MINE)).shown, 30000, 'the stored message').catch(() => {});
  const before = await read(MINE);
  precondition('the live page shows the stored message of your own', before.shown, { before });
  const named = await nameOf(COPY);
  const idle = await ev((s) => {
    window.__codeStatus = document.querySelector(s)?.closest('.code-box')?.querySelector('.code-status');
    return window.__codeStatus?.textContent ?? null;
  }, COPY);
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await ev((s) => document.querySelector(s)?.click(), COPY);
  const readCopy = () => ev((s) => {
    const button = document.querySelector(s);
    const status = button?.closest('.code-box')?.querySelector('.code-status[role="status"][aria-live="polite"]');
    return { copied: window.__copied, text: button?.textContent, status: status?.textContent, sameStatus: status === window.__codeStatus };
  }, COPY);
  await until(async () => (await readCopy()).status === 'Copied', 3000, 'Copied').catch(() => {});
  const after = { ...await readCopy(), name: await nameOf(COPY) };
  check("your message with a ```ts fence: one code box with a 'ts' caption, const in a .tok-kw span, and a Copy button named Copy code",
    before.boxes === 1 && JSON.stringify(before.langs) === JSON.stringify(['ts']) && before.code === 'const a = 1'
      && before.kw.includes('const') && before.button === 'Copy' && named === 'Copy code', { before, named });
  check('a press copies the code alone and updates the same polite status from empty to Copied while the button stays named Copy code',
    JSON.stringify(after.copied) === JSON.stringify(['const a = 1']) && idle === '' && after.sameStatus && after.status === 'Copied'
      && after.text === 'Copy' && after.name === 'Copy code', { idle, after });
  check('control: **words** in your own message stay as typed, not bold',
    before.strong === 0 && before.words.includes('**words**'), { before });
  stub.rows = [];
}
