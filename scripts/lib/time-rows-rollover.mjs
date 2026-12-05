// A page left open past midnight rolls its time rows' day words over (app/src/components/Transcript.tsx:
// the day is held as state, set again at the next local midnight and when the tab comes back). Before,
// timeOf read the clock only at render, so a tab left open overnight still read "Today 8:21 PM" next
// morning. The page's Date is shifted past its own local midnight (new Date() with no arguments only),
// then visibilitychange fires: the row that read Today reads Yesterday. Control: the same event
// without the shift leaves it at Today. It leaves the page's Date as found.
// Run inside the stand-in's open conversation (behaviour.mjs, beside timeRows).
export async function timeRowsRollover({ check, precondition, ev, open, base, until, wait, stub }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('time-later') ? `time ${e.textContent.trim()}` : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim()}` : null).filter(Boolean));
  const at = (seq, text, d) => ({ seq, role: 'user', source_markdown: text, inserted_at: d.toISOString() });
  const now = new Date();
  // Two days apart, so the later row has a time row over it, timed now: "Today".
  stub.rows = [at(1, 'an opener', new Date(now.getTime() - 2 * 86400000)), at(2, 'sent tonight', now)];
  const over = async () => { const r = await rows(); return { r, row: r[r.indexOf('user sent tonight') - 1] ?? '' }; };
  const shown = () => ev(() => { document.dispatchEvent(new Event('visibilitychange')); });
  try {
    await open(`${base}/`);
    await until(async () => (await rows()).includes('user sent tonight'), 30000, 'the stored rows').catch(() => {});
    const before = await over();
    precondition('the live page shows a time row reading Today over a row stored now', /^time Today \d+:\d\d [AP]M$/.test(before.row), before);
    // Control: the tab comes back the same day.
    await shown();
    await wait(300);
    const same = await over();
    // Past the page's own local midnight, then the tab comes back.
    await ev(() => {
      const Real = Date;
      const n = new Real();
      const skew = new Real(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime() - n.getTime() + 60000;
      window.__RealDate = Real;
      window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + skew])); } };
    });
    await shown();
    await until(async () => /^time Yesterday /.test((await over()).row), 3000, 'the row to read Yesterday').catch(() => {});
    const next = await over();
    check('the page\'s clock past local midnight, then visibilitychange: the time row that read Today reads Yesterday (control: the same event without the shift still reads Today)',
      /^time Today \d+:\d\d [AP]M$/.test(same.row) && /^time Yesterday \d+:\d\d [AP]M$/.test(next.row) && next.row.slice(15) === before.row.slice(11), { before, same, next });
  } finally {
    await ev(() => { if (window.__RealDate) window.Date = window.__RealDate; delete window.__RealDate; }).catch(() => {});
    stub.rows = [];
  }
}
