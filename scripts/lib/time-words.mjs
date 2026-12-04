// The day word of a time row (app/src/chat/when.ts): a stored row from the day before reads
// "Yesterday 8:21 PM", one from earlier this week reads its weekday ("Tuesday 9:05 AM"), and one
// from last year still names its year. Dates come from the clock, by local calendar days, so the
// rule holds any day; the weekday's name is read in the page, in the page's own time zone.
// Run inside the stand-in's open conversation (behaviour.mjs, beside timeRows).
export async function timeWords({ check, precondition, ev, open, base, until, stub }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('time-later') ? `time ${e.textContent.trim()}` : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim()}` : null).filter(Boolean));
  const at = (seq, text, d) => ({ seq, role: 'user', source_markdown: text, inserted_at: d.toISOString() });
  const now = new Date();
  const daysBack = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };
  const yearsBack = (n) => { const d = new Date(now); d.setFullYear(d.getFullYear() - n); return d; };
  const [opener, lastYear, three, one] = [yearsBack(2), yearsBack(1), daysBack(3), daysBack(1)];
  // Each row is more than an hour after the one before it, so each but the first has a time row.
  stub.rows = [at(1, 'an opener', opener), at(2, 'from last year', lastYear), at(3, 'three days back', three), at(4, 'from yesterday', one)];
  await open(`${base}/`);
  await until(async () => (await rows()).includes('user from yesterday'), 30000, 'the stored rows').catch(() => {});
  const r = await rows();
  precondition('the live page shows the four stored rows', ['an opener', 'from last year', 'three days back', 'from yesterday'].every((x) => r.includes(`user ${x}`)), { r });
  const over = (text) => r[r.indexOf(`user ${text}`) - 1] ?? '';
  const weekday = await ev((iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long' }), three.toISOString());
  check(`stored rows timed now minus one day and now minus three days show time rows starting Yesterday and ${weekday} (control: a row from last year still names ${lastYear.getFullYear()})`,
    /^time Yesterday \d+:\d\d [AP]M$/.test(over('from yesterday')) &&
    new RegExp(`^time ${weekday} \\d+:\\d\\d [AP]M$`).test(over('three days back')) &&
    new RegExp(`^time [A-Z][a-z]{2} \\d+, ${lastYear.getFullYear()} \\d+:\\d\\d [AP]M$`).test(over('from last year')), { r, weekday });
  stub.rows = [];
}
