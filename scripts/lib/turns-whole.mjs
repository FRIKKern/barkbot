// Activity's Turns card (chat/turns.ts) times the whole turn: from the message to the bot's last
// reply before the next message, not its first. A turn that says Looking at 09:00:02 and answers at
// 09:03:10 reads replied in 3m 10s. Control: a turn with one reply reads that reply's time.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function turnsWhole({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = sections.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      rows: card ? [...card.querySelectorAll('button.row.turn')].map((r) => ({
        time: r.querySelector('.turn-time')?.textContent ?? '',
        words: r.querySelector('.turn-words')?.textContent ?? '',
      })) : [],
    };
  });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'fix the login page', inserted_at: '2026-11-15T09:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'Looking at the login page now.', inserted_at: '2026-11-15T09:00:02Z' },
    { seq: 3, role: 'assistant', source_markdown: 'Fixed: the button now submits the form.', inserted_at: '2026-11-15T09:03:10Z' },
    { seq: 4, role: 'user', source_markdown: 'and the sign-up page?', inserted_at: '2026-11-15T09:10:00Z' },
    { seq: 5, role: 'assistant', source_markdown: 'The sign-up page is fine.', inserted_at: '2026-11-15T09:11:12Z' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored replies').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).rows.length === 2, 5000, 'the Turns card').catch(() => {});
  const seen = await look();
  precondition('the stored replies are on the page with Activity open', seen.reply && seen.tab === 'Activity', seen);
  const [last, first] = seen.rows;
  check('stored rows asked 09:00:00, replies 09:00:02 and 09:03:10: the Turns row reads replied in 3m 10s', seen.rows.length === 2 && first?.words === 'fix the login page' && first.time.endsWith('replied in 3m 10s'), seen);
  check('control: a one-reply turn answered 1m 12s later still reads replied in 1m 12s', last?.words === 'and the sign-up page?' && last.time.endsWith('replied in 1m 12s'), seen);
  stub.rows = [];
}
