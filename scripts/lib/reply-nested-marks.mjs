// A reply's bold run and link words show their own marks (app/src/components/Transcript.tsx Inline):
// **`npm test`** is a strong holding a code npm test, [`api.ts`](url) a link holding a code api.ts,
// with no backtick left showing; **plain** is still one strong of plain words.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
import { landedReplies } from './copy-code.mjs';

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
  const warning = '**Do *not* delete** the **prod** database';
  const math = '2 ** 3 is 8 and 3 ** 2 is 9';
  const edges = [
    ['***Note:** read this*', '*Note: read this*', 'Note:'],
    ['*Never delete **prod***', '*Never delete prod*', 'prod'],
    ['**Price***', 'Price*', 'Price'],
    ['**Press ` to open**', 'Press ` to open', 'Press ` to open'],
    ['**Use ``` for code**', 'Use ``` for code', 'Use ``` for code'],
    ['***Note:** try ``x``', '*Note: try x', 'Note:', 'x'],
  ];
  const sample = [warning, '***Important***', '**`*.ts`**', '**See *the guide*: https://example.com/docs**', math, '** padded **', '**Use *"<b>&"* here**', ...edges.map(([source]) => source)].join('\n\n');
  const ctx = { check, precondition, ev, open, base, until, stub };
  const paste = await landedReplies(ctx, sample, 'Warning **open', [warning, 'strong em', 'not']);
  const marks = await ev(() => {
    const [action, triple, pattern, guide, math, padded, escaped, ...edges] = document.querySelector('.bubble[data-role="assistant"] .bubble-text').querySelectorAll('p');
    return { words: action?.textContent, bold: [...action.querySelectorAll('strong')].map((s) => s.textContent),
      middle: action.querySelector('strong')?.nextSibling?.textContent, em: action.querySelector('strong > em')?.textContent,
      triple: triple?.querySelector('strong > em')?.textContent, chip: pattern?.querySelector('strong > code')?.textContent,
      links: [...guide.querySelectorAll('strong a')].map((a) => a.href), math: math?.textContent, padded: padded?.textContent,
      escaped: escaped?.querySelector('strong em')?.textContent, tag: !!escaped?.querySelector('b'),
      edges: edges.map((p) => [p.textContent, ...[...p.querySelectorAll('strong, code')].map((e) => e.textContent)]) };
  });
  check('spare stars and literal ticks preserve the bold words, including beside a two-tick chip',
    JSON.stringify(marks.edges) === JSON.stringify(edges.map((row) => row.slice(1))), marks.edges);
  check('two separate bold runs, a nested warning, literal operators and escaped words on screen and in paste',
    marks.words === 'Do not delete the prod database' && marks.bold.join('|') === 'Do not delete|prod' && marks.middle === ' the '
      && marks.em === 'not' && marks.triple === 'Important' && marks.chip === '*.ts' && marks.links.join() === 'https://example.com/docs'
      && marks.math === math && marks.padded === '** padded **' && marks.escaped === '"<b>&"' && !marks.tag
      && paste.includes('<strong>Do <em>not</em> delete</strong> the <strong>prod</strong>') && paste.includes('<em>&quot;&lt;b&gt;&amp;&quot;</em>'), { marks, paste });
  const examples = ['` ``` `', '`` ` ``', '```npm test``` runs.', '`` **x** <br>& https://example.com ` ``', '` a\nb `', '``x`'];
  const chips = await landedReplies(ctx, examples.join('\n\n'), 'Run ``example', ['`` ` ``', 'code', '`']);
  const inline = await ev(() => {
    const box = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    return { forbidden: !!box.querySelector('pre, a, strong, br, code:not([dir=ltr])'),
      lines: [...box.querySelectorAll('p')].map((p) => [[...p.querySelectorAll('code')].map((c) => c.textContent), p.textContent]) };
  });
  const expected = ['```', '`', 'npm test', '**x** <br>& https://example.com `', 'a b'];
  check('each entire run makes one left-to-right chip with literal ticks and no links, a final unmatched run stays text',
    !inline.forbidden && inline.lines.length === 6 && expected.every((s, i) => inline.lines[i][0].length === 1
      && inline.lines[i][0][0] === s && inline.lines[i][1] === s + (i === 2 ? ' runs.' : ''))
      && inline.lines[5][0].length === 0 && inline.lines[5][1] === '``x`'
      && chips === '<p><code>```</code></p><p><code>`</code></p><p><code>npm test</code> runs.</p><p><code>**x** &lt;br&gt;&amp; https://example.com `</code></p><p><code>a b</code></p><p>``x`</p>', { inline, chips });
}
