// A reply's bold run and link words show their own marks (app/src/components/Transcript.tsx Inline):
// **`npm test`** is a strong holding a code npm test, [`api.ts`](url) a link holding a code api.ts,
// with no backtick left showing; **plain** is still one strong of plain words.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyNestedMarks({ check, precondition, ev, open, base, until, stub }) {
  const reply = 'Now **`npm test`** passes and [`api.ts`](https://example.com/a) is done; **plain** stays.';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'run the tests' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const strong = a ? [...a.querySelectorAll('strong')] : [];
    const links = a ? [...a.querySelectorAll('a')] : [];
    return {
      shown: !!a,
      strong: strong.map((e) => ({ text: e.textContent, code: [...e.querySelectorAll('code')].map((c) => c.textContent), kids: e.children.length })),
      links: links.map((e) => ({ href: e.getAttribute('href'), text: e.textContent, code: [...e.querySelectorAll('code')].map((c) => c.textContent) })),
      text: (a?.textContent ?? '').trim(),
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('reply **`npm test`** passes and [`api.ts`](https://example.com/a): strong holds a code element npm test, the link holds code api.ts, and no backtick is visible',
    r.strong.length === 2 && JSON.stringify(r.strong[0].code) === '["npm test"]'
      && r.links.length === 1 && r.links[0].href === 'https://example.com/a' && JSON.stringify(r.links[0].code) === '["api.ts"]'
      && !r.text.includes('`') && r.text === 'Now npm test passes and api.ts is done; plain stays.', { r });
  check('control: **plain** is still one strong of plain words, no element inside it',
    r.strong.length === 2 && r.strong[1].text === 'plain' && r.strong[1].kids === 0, { r });
  stub.rows = [];
}
