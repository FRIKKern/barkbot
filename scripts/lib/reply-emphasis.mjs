// A reply's italic and struck words (app/src/components/Transcript.tsx MARK/Inline): *a* and _b_ show
// as em, ~~c~~ as del, **bold** still as strong; snake_case_name and the lone * in "2 * 3" stay text.
// Your own message stays as typed. Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export async function replyEmphasis({ check, precondition, ev, open, base, until, stub }) {
  const reply = 'Say *a*, _b_, ~~c~~ and **d**; snake_case_name and 2 * 3 stay. See 销售_2026_汇总.csv.';
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'my *own* _line_' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const at = (role) => document.querySelector(`.bubble[data-role="${role}"] .bubble-text`);
    const a = at('assistant'), u = at('user');
    const all = (sel) => (a ? [...a.querySelectorAll(sel)].map((e) => e.textContent) : []);
    return {
      shown: !!a && !!u,
      em: all('em'),
      struck: all('s, del'),
      strong: all('strong'),
      text: (a?.textContent ?? '').trim(),
      own: u?.textContent ?? '',
      ownMarks: u ? u.querySelectorAll('em, s, del, strong').length : -1,
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored message and reply', r.shown, { r });
  check('the reply styles *a*, _b_, ~~c~~ and **d** but keeps 2 * 3 and the underscores in snake_case_name and 销售_2026_汇总.csv',
    JSON.stringify(r.em) === '["a","b"]' && JSON.stringify(r.struck) === '["c"]' && JSON.stringify(r.strong) === '["d"]'
      && r.text === 'Say a, b, c and d; snake_case_name and 2 * 3 stay. See 销售_2026_汇总.csv.'
      && r.own === 'my *own* _line_' && r.ownMarks === 0, { r });
  stub.rows = [];
}
