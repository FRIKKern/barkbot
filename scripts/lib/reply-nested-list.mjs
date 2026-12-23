// A reply's nested lists (app/src/components/Transcript.tsx blocks/ListView): an item indented under another
// shows as a list inside that item, so "1. step", "   - detail", "2. next" is one ol of 2 whose first li holds a ul of 1.
// Then the marks: each item of a bulleted list has a bullet, drawn whole inside the bubble at 390 and 1042 wide, on the side its
// words begin; a ring in a list inside another; a number and a task's box as they were (styles/transcript.css).
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section).
import { drawn } from './drawn.mjs';

export const MARKS = ['Bring:', '- Tea', '  - With sugar', '- قفازات', '- [ ] Pack', '', 'Then:', '1. Walk', '   - Slowly', '2. Rest'].join('\n');
const WANTED = { Tea: 'disc', 'With sugar': 'circle', 'قفازات': 'disc', Pack: 'none', Walk: 'decimal', Slowly: 'circle', Rest: 'decimal' };

export async function replyNestedList({ check, precondition, ev, open, base, until, wait, stub, page }) {
  const reply = ['Steps:', '1. Open the **file**', '   - check the name', '2. Save it'].join('\n');
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how?' },
    { seq: 2, role: 'assistant', source_markdown: reply },
  ];
  await open(`${base}/`);
  const read = () => ev(() => {
    const a = document.querySelector('.bubble[data-role="assistant"] .bubble-text');
    const tops = a ? [...a.children].filter((e) => e.matches('ul, ol')) : [];
    const ol = tops[0];
    const lis = ol ? [...ol.children].filter((e) => e.tagName === 'LI') : [];
    const inner = lis[0] ? [...lis[0].children].filter((e) => e.matches('ul, ol')) : [];
    return {
      shown: !!a,
      tops: tops.map((e) => e.tagName.toLowerCase()),
      items: lis.length,
      inner: inner.map((e) => [e.tagName.toLowerCase(), e.querySelectorAll(':scope > li').length, e.textContent]),
      bold: lis[0]?.querySelector(':scope > strong')?.textContent ?? null,
      second: lis[1]?.textContent ?? '',
      text: a?.textContent ?? '',
    };
  });
  await until(async () => (await read()).shown, 30000, 'the stored reply').catch(() => {});
  const r = await read();
  precondition('the live page shows the stored reply', r.shown, { r });
  check('a stored reply with 1. / 2. steps and an indented - bullet under step 1 shows one ol of 2 items whose first li holds a ul of 1',
    JSON.stringify(r.tops) === '["ol"]' && r.items === 2
      && JSON.stringify(r.inner) === '[["ul",1,"check the name"]]' && r.bold === 'file'
      && r.second === 'Save it' && !r.text.includes('- check'), { r });

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what do I bring?' },
    { seq: 2, role: 'assistant', source_markdown: MARKS },
  ];
  try {
    for (const width of [390, 1042]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
      await open(`${base}/`);
      const items = () => ev(() => {
        const bubble = document.querySelector('.bubble[data-role="assistant"]'), b = bubble?.getBoundingClientRect();
        return [...(bubble?.querySelectorAll('.bubble-text li') ?? [])].map((li) => {
          const s = getComputedStyle(li), r = li.getBoundingClientRect(), rtl = s.direction === 'rtl';
          const words = [...li.childNodes].filter((n) => !(n instanceof Element && n.matches('ul, ol'))).map((n) => n.textContent).join('').trim();
          return { words, type: s.listStyleType, rtl, sameInk: getComputedStyle(li, '::marker').color === s.color, x: Math.round(rtl ? r.right : r.left - 22), y: Math.round(r.top), left: b.left, right: b.right };
        });
      });
      await until(async () => (await items()).length === 7, 30000, 'the reply with its lists').catch(() => {});
      await wait(400); // the bubble has slid in
      const list = await items();
      precondition(`the reply shows its seven items at ${width}`, list.length === 7, { list });
      check(`at ${width}: a bullet to each item, a ring in a list inside another, a number in a numbered one, none beside a task's box, each in the words' own ink`,
        list.every((i) => i.type === WANTED[i.words] && i.sameInk), { list });
      const look = drawn(page, ev), seen = [];
      for (const i of list.filter((x) => ['disc', 'circle'].includes(WANTED[x.words]))) {
        // The 22 beside the item's first line: what stands out from the bubble there is its mark.
        const rows = await look(i.x, i.y, 22, 22), ground = rows[0][0];
        const columns = rows.flatMap((row) => row.flatMap((c, n) => (Math.abs(c[0] - ground[0]) > 40 ? [n] : [])));
        seen.push({ words: i.words, rtl: i.rtl, bubble: [i.left, i.right], mark: columns.length ? [i.x + Math.min(...columns), i.x + Math.max(...columns) + 1] : null });
      }
      check(`at ${width}: each bullet is drawn, whole and inside the bubble, also beside an Arabic item, whose words begin at the right`,
        seen.length === 4 && seen.filter((s) => s.rtl).length === 1 && seen.every((s) => s.mark && s.mark[0] >= s.bubble[0] + 4 && s.mark[1] <= s.bubble[1] - 4), { seen });
    }
  } finally {
    stub.rows = [];
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}
