// A reply's bold words and link words take the marks inside them (app/src/components/Transcript.tsx Inline):
// **`npm test`** shows a strong holding a code element, [`api.ts`](url) a link holding a code element,
// and no backtick shows; **plain** is still one strong of plain words.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyNestedMarks({ check, precondition, ev, open, base, until, stub }) {
  const reply = 'Now **`npm test`** passes and [`api.ts`](https://example.com/a) holds it; **plain** stays.';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'is it done' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const strong = a ? [...a.querySelectorAll('strong')] : [];
    const links = a ? [...a.querySelectorAll('a')] : [];
    return {
      shown: !!a,
      strong: strong.map((e) => ({ text: e.textContent, code: [...e.querySelectorAll('code')].map((c) => c.textContent) })),
      links: links.map((e) => ({ href: e.getAttribute('href'), text: e.textContent, code: [...e.querySelectorAll('code')].map((c) => c.textContent) })),
      text: (a?.textContent ?? '').trim(),
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a stored reply with **`npm test`** and [`api.ts`](url) holds a strong with a code npm test and a link with a code api.ts, and no backtick shows',
    JSON.stringify(r.strong[0]) === '{"text":"npm test","code":["npm test"]}'
      && JSON.stringify(r.links) === '[{"href":"https://example.com/a","text":"api.ts","code":["api.ts"]}]'
      && !r.text.includes('`')
      && r.text === 'Now npm test passes and api.ts holds it; plain stays.', { r });
  check('control: **plain** in the same reply is still one strong of plain words, with no code inside',
    r.strong.length === 2 && JSON.stringify(r.strong[1]) === '{"text":"plain","code":[]}', { r });
  stub.rows = [];
}
