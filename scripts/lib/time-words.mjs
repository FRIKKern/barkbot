// Time rows say "Yesterday" and the weekday for this week (app/src/chat/when.ts dayWord): a stored
// row from the day before reads "Yesterday 8:21 PM", one from three days back its weekday
// ("Tuesday 9:05 AM"), by the local calendar day. Control: a row from a year back still names its
// year. Dates from the clock (setDate, not 24 h, so a DST night does not move a day).
// Run inside the stand-in's open conversation (behaviour.mjs, the stored-rows section, beside timeRows).
export async function timeWords({ check, precondition, ev, open, base, until, stub }) {
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('time-later') ? `time ${e.textContent.trim()}` : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim()}` : null).filter(Boolean));
  const at = (seq, text, d) => ({ seq, role: 'user', source_markdown: text, inserted_at: d.toISOString() });
  const now = new Date();
  const daysBack = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };
  const yesterday = daysBack(1);
  const three = daysBack(3);
  const back = new Date(now); back.setFullYear(now.getFullYear() - 1);
  const opener = new Date(back); opener.setDate(opener.getDate() - 1);
  stub.rows = [at(1, 'an opener', opener), at(2, 'last year', back), at(3, 'three days back', three), at(4, 'one day back', yesterday)];
  await open(`${base}/`);
  await until(async () => (await rows()).includes('user one day back'), 30000, 'the stored rows').catch(() => {});
  const r = await rows();
  precondition('the live page shows the four stored rows', ['an opener', 'last year', 'three days back', 'one day back'].every((x) => r.includes(`user ${x}`)), { r });
  const over = (text) => r[r.indexOf(`user ${text}`) - 1] ?? '';
  const weekday = three.toLocaleDateString('en-US', { weekday: 'long' });
  check(`stored rows timed now minus one day and now minus three days: time rows "Yesterday …" and "${weekday} …" (control: a row from ${back.getFullYear()} still names its year)`,
    /^time Yesterday \d+:\d\d [AP]M$/.test(over('one day back')) &&
    new RegExp(`^time ${weekday} \\d+:\\d\\d [AP]M$`).test(over('three days back')) &&
    new RegExp(`^time [A-Z][a-z]{2} \\d+, ${back.getFullYear()} \\d+:\\d\\d [AP]M$`).test(over('last year')), { r });
  stub.rows = [];
}
