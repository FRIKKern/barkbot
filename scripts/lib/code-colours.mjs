// A reply's code block is coloured by its fence's language word (app/src/components/highlight.ts):
// keywords, strings, numbers and comments each in a span (.tok-kw, .tok-str, .tok-num, .tok-com), a
// keyword inside a string or comment left plain. Copy still writes the plain text. Control: a bare
// fence and an unknown language stay plain. A /* */ comment or a triple-quoted docstring that spans
// lines is one span to its close (the patterns' 'm' flag made $ end its first line, so its later
// words were drawn as keywords); control (passes before and after): a closed one-line /* */ is one span and the next line's
// keyword is coloured, so the end-of-text fallback only ever applies to a comment that never closes. Run inside the stand-in's open conversation (behaviour.mjs, after copyCode).
export async function codeColours({ check, precondition, ev, open, base, until, stub }) {
  const urlCheck = String.raw`if (/^https?:\/\//.test(url)) return 1n // web`;
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show me' },
    { seq: 2, role: 'assistant', source_markdown: ['```ts', 'const a = "x" // note', '```', '', '```py', 'n = 42  # if', '```', '', '```', 'const b = "y"', '```', '', '```rust', 'let c = 1', '```', '',
      '```ts', '/**', ' * if this returns', ' */', '```', '', '```py', '"""', 'return x', '"""', '```', '', '```ts', '/* a */', 'return x', '```', '',
      '```js', urlCheck, '```'].join('\n') },
  ];
  await open(`${base}/`);
  const read = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text pre code')].map((c) => ({
    text: c.textContent,
    spans: [...c.querySelectorAll('span')].map((s) => [s.className, s.textContent]),
    colour: (() => { const k = c.querySelector('.tok-kw'); return k ? getComputedStyle(k).color !== getComputedStyle(c).color : null; })(),
  })));
  await until(async () => (await read()).length === 8, 30000, 'the stored reply with eight code blocks').catch(() => {});
  const blocks = await read();
  precondition('the live page shows the stored reply with eight code blocks', blocks.length === 8 && blocks[0].text === 'const a = "x" // note', { blocks });
  const ts = blocks[0] ?? { spans: [] };
  check('a ```ts block holding const a = "x" // note: const in a keyword span, "x" in a string span, // note in a comment span, and the keyword drawn in its own colour',
    JSON.stringify(ts.spans) === JSON.stringify([['tok-kw', 'const'], ['tok-str', '"x"'], ['tok-com', '// note']]) && ts.colour === true, { ts });
  const py = blocks[1] ?? { spans: [] };
  check('a ```py block holding n = 42  # if: 42 in a number span and the whole comment one span, its "if" not a keyword',
    JSON.stringify(py.spans) === JSON.stringify([['tok-num', '42'], ['tok-com', '# if']]), { py });
  check('control: a bare fence and a ```rust block stay plain text, no spans',
    blocks[2]?.spans.length === 0 && blocks[2]?.text === 'const b = "y"' && blocks[3]?.spans.length === 0 && blocks[3]?.text === 'let c = 1', { blocks });
  const doc = blocks[4] ?? { spans: [] };
  check('a ```ts block holding a /** … */ comment over three lines: one comment span holding all three lines, its "if" and "this" no keywords',
    JSON.stringify(doc.spans) === JSON.stringify([['tok-com', '/**\n * if this returns\n */']]), { doc });
  const str = blocks[5] ?? { spans: [] };
  check('a ```py block holding a triple-quoted docstring over three lines: one string span holding all three lines, its "return" no keyword',
    JSON.stringify(str.spans) === JSON.stringify([['tok-str', '"""\nreturn x\n"""']]), { str });
  const after = blocks[6] ?? { spans: [] };
  check('control: in a ```ts block, a closed /* a */ is one comment span and the next line is code, its return a keyword',
    JSON.stringify(after.spans) === JSON.stringify([['tok-com', '/* a */'], ['tok-kw', 'return']]), { after });
  const url = blocks[7];
  check('after a URL pattern, return and 1n are code and only // web is a comment',
    url?.text === urlCheck && JSON.stringify(url.spans) === JSON.stringify([['tok-kw', 'if'], ['tok-kw', 'return'], ['tok-num', '1n'], ['tok-com', '// web']]), { url });
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  await ev(() => document.querySelector('.bubble[data-role="assistant"] button[aria-label="Copy code"]')?.click());
  await until(async () => (await ev(() => window.__copied.length)) > 0, 3000, 'a copy').catch(() => {});
  const copied = await ev(() => window.__copied);
  check('Copy on the coloured ```ts block puts the plain line on the clipboard', JSON.stringify(copied) === JSON.stringify(['const a = "x" // note']), { copied });
  stub.rows = [];
}
