// A reply's code block in a known language colours its keywords, strings, numbers and comments
// (app/src/components/highlight.ts, styles/transcript.css .tok-*): a ```ts line const a = "x" // note
// shows const in a keyword span, "x" in a string span and // note in a comment span, each a colour
// of its own, and Copy still puts the plain line on the clipboard. Control: a bare fence holding the
// same line has no spans. Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
export async function codeColours({ check, precondition, ev, open, base, until, stub }) {
  const LINE = 'const a = "x" // note';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'colour it' },
    { seq: 2, role: 'assistant', source_markdown: ['```ts', LINE, '```', '', '```', LINE, '```'].join('\n') },
  ];
  await open(`${base}/`);
  const read = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text pre code')].map((c) => {
    const one = (cls) => [...c.querySelectorAll(`.${cls}`)].map((s) => ({ text: s.textContent, color: getComputedStyle(s).color }));
    return { text: c.textContent, plain: getComputedStyle(c).color, k: one('tok-k'), s: one('tok-s'), n: one('tok-n'), c: one('tok-c'), spans: c.querySelectorAll('span').length };
  }));
  await until(async () => (await read()).length === 2, 30000, 'the stored reply with two code blocks').catch(() => {});
  const codes = await read();
  precondition('the live page shows the stored reply with a ts block and a bare one', codes.length === 2, { codes });
  const [ts, bare] = codes;
  const colours = [ts.plain, ts.k[0]?.color, ts.s[0]?.color, ts.c[0]?.color];
  check('a ```ts block: const in a keyword span, "x" in a string span, // note in a comment span, each its own colour, and the text unchanged',
    ts.text === LINE && JSON.stringify(ts.k.map((x) => x.text)) === JSON.stringify(['const'])
      && JSON.stringify(ts.s.map((x) => x.text)) === JSON.stringify(['"x"'])
      && JSON.stringify(ts.c.map((x) => x.text)) === JSON.stringify(['// note'])
      && ts.n.length === 0 && new Set(colours).size === 4, { ts, colours });
  check('control: a bare fence with the same line stays plain (no spans)', bare.text === LINE && bare.spans === 0, { bare });
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await ev(() => document.querySelector('.bubble[data-role="assistant"] button[aria-label="Copy code"]')?.click());
  await until(async () => (await ev(() => window.__copied.length)) > 0, 3000, 'copied').catch(() => {});
  const copied = await ev(() => window.__copied);
  check("a coloured ```ts block's Copy puts the plain line on the clipboard", JSON.stringify(copied) === JSON.stringify([LINE]), { copied });
  stub.rows = [];
}
