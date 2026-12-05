// A reply's quote needs no space after ">" (app/src/components/Transcript.tsx QUOTE): ">first" is a
// quote line, and ">> inner" is a quote inside it, with no ">" left as text; "a > b" mid-line stays text.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyQuoteTight({ check, precondition, ev, open, base, until, stub }) {
  const reply = ['>first', '>> inner', '', 'So a > b here.'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what did it say?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const outer = a?.querySelector(':scope > blockquote');
    const inner = outer?.querySelector(':scope > blockquote');
    return {
      shown: !!a,
      quotes: a ? a.querySelectorAll('blockquote').length : -1,
      outer: outer?.textContent ?? null,
      inner: inner?.textContent ?? null,
      after: a ? [...a.querySelectorAll(':scope > p')].map((p) => p.textContent) : [],
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('>first then >> inner draws a blockquote with a nested blockquote holding inner, and no > shows in either',
    r.quotes === 2 && r.inner?.trim() === 'inner' && !!r.outer?.includes('first') && !r.outer.includes('>'), { r });
  check('control: a > b mid-line stays text in a paragraph after the quote',
    r.after.includes('So a > b here.'), { r });
  stub.rows = [];
}
