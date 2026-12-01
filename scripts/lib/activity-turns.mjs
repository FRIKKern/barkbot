// Activity's Turns card (Turns.tsx, chat/turns.ts) pairs each question with the first reply after it
// and says how long the reply took: asked 09:00:00 and replied 09:01:12 reads "replied in 1m 12s".
// Control: a question with no reply after it reads "no reply yet".
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function activityTurns({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('li.turn')].map((li) => ({ time: li.querySelector('.turn-time')?.textContent ?? '', asked: li.querySelector('.turn-asked')?.textContent ?? '' })) : [],
    };
  });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'how deep is the harbour?', inserted_at: '2026-11-30T09:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'About twelve metres at low tide.', inserted_at: '2026-11-30T09:01:12Z' },
    { seq: 3, role: 'user', source_markdown: 'and at high tide?', inserted_at: '2026-11-30T09:05:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).card, 5000, 'the Turns card').catch(() => {});
  const got = await look();
  precondition('the stored question and reply are on the page with Activity open', got.reply && got.tab === 'Activity', got);
  const answered = got.rows.find((r) => r.asked === 'how deep is the harbour?');
  const open_ = got.rows.find((r) => r.asked === 'and at high tide?');
  check('stored rows asked 09:00:00 and replied 09:01:12 show a Turns row reading replied in 1m 12s', got.card && !!answered && answered.time.endsWith(' - replied in 1m 12s'), got);
  check('control: a question with no reply reads no reply yet, and the newest question is first', !!open_ && open_.time.endsWith(' - no reply yet') && got.rows[0] === open_, got);
  stub.rows = [];
}
