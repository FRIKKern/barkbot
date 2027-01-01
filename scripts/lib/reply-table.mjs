// A reply's pipe table (app/src/components/Transcript.tsx blocks/Rich): "| a | b |" lines with a
// "|---|---|" line under the first show as a table, a header row and a row per line, cells trimmed and
// their marks kept; a wide one scrolls inside the bubble, never widening it. Without the rule line it stays text.
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
export const spaceRow = '| `New  York` | `New York` | New  York |';

export async function replyTable({ check, precondition, ev, open, base, until, stub }) {
  const long = 'words that run on and on '.repeat(12).trim();
  const wide = 'a_very_long_cell_that_will_not_wrap_'.repeat(4);
  const table = [
    'Here they are:',
    '| Name | Size |',
    '|---|---:|',
    '|  **notes.txt**  | `12 KB` |',
    '| [docs](https://example.com/docs) | 3 MB |',
    '',
    `| ${wide} | ${wide} |`,
    '| plain | line |',
  ].join('\n');
  const wideTable = [`| ${wide} | ${wide} | ${wide} |`, '|---|---|---|', `| ${wide} | ${wide} | ${wide} |`, spaceRow].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'show me' },
    { seq: 2, role: 'assistant', source_markdown: long },
    { seq: 3, role: 'assistant', source_markdown: table },
    { seq: 4, role: 'assistant', source_markdown: wideTable },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const all = [...document.querySelectorAll('.bubble[data-role="assistant"]')];
    const [plain, a, w] = all;
    const t = a?.querySelector('table');
    return {
      shown: all.length === 3,
      tables: a ? a.querySelectorAll('table').length : 0,
      th: t ? [...t.querySelectorAll('thead th')].map((x) => x.textContent) : [],
      rows: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map((x) => x.textContent)) : [],
      code: t ? [...t.querySelectorAll('td code')].map((x) => x.textContent) : [],
      strong: t ? [...t.querySelectorAll('td strong')].map((x) => x.textContent) : [],
      link: t?.querySelector('td a')?.getAttribute('href') ?? null,
      text: a?.querySelector('.bubble-text')?.textContent ?? '',
      plainWidth: plain?.getBoundingClientRect().width ?? 0,
      wideWidth: w?.getBoundingClientRect().width ?? 0,
      wideTable: !!w?.querySelector('table'),
      // textContent would pass even if the browser drew a single space in all three cells.
      spaces: w ? [...w.querySelectorAll('tbody tr:last-child td')].map((x) => x.innerText) : [],
      scrolls: (() => { const box = w?.querySelector('.table-box'); return box ? box.scrollWidth > box.clientWidth : false; })(),
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored replies').catch(() => {});
  const r = await read();
  precondition('the live page shows the three stored replies', r.shown && r.plainWidth > 0, { r });
  check('a stored reply\'s pipe table is a table with 2 th and 2 rows of td, cells trimmed, a code span in a cell is code',
    r.tables === 1 && JSON.stringify(r.th) === '["Name","Size"]'
      && JSON.stringify(r.rows) === '[["notes.txt","12 KB"],["docs","3 MB"]]'
      && JSON.stringify(r.code) === '["12 KB"]' && JSON.stringify(r.strong) === '["notes.txt"]' && r.link === 'https://example.com/docs', { r });
  check('control: a run of pipe lines with no |---| line stays text', r.text.includes(`| ${'a_very_long_cell_that_will_not_wrap_'.repeat(4)} |`) && r.text.includes('| plain | line |'), { r });
  check('a wide table scrolls in its box and its bubble is no wider than a full-width reply', r.wideTable && r.scrolls && r.wideWidth <= r.plainWidth + 0.5, { r });
  check('two spaces in table code stay distinct from one, while ordinary prose still folds them',
    JSON.stringify(r.spaces) === '["New  York","New York","New York"]', { spaces: r.spaces });
  stub.rows = [];
}
