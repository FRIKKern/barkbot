// Activity's Turns card (Turns.tsx, chat/turns.ts): each question paired with the first reply after
// it by its stored time. Stored rows asked 09:00:00 and replied 09:01:12 show a row reading
// "replied in 1m 12s" with the first words asked. Control: a question with no reply reads
// "no reply yet" and no "replied in".
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function activityTurns({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      bubbles: document.querySelectorAll('.bubble').length,
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('li.turn')].map((r) => ({
        when: r.querySelector('.turn-when')?.textContent ?? null,
        asked: r.querySelector('.turn-asked')?.textContent ?? null,
      })) : [],
    };
  });
  const load = async (rows, what) => {
    stub.rows = rows;
    await open(`${base}/`);
    await until(async () => (await look()).bubbles >= rows.length, 30000, what).catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).card, 5000, 'the Turns card').catch(() => {});
    return look();
  };
  const at = (seq, role, text, iso) => ({ seq, role, source_markdown: text, inserted_at: iso });

  const replied = await load([
    at(1, 'user', 'how far is the moon from here?', '2026-11-13T09:00:00Z'),
    at(2, 'assistant', 'About 384,400 km on average.', '2026-11-13T09:01:12Z'),
  ], 'the stored question and reply');
  precondition('the stored question and reply are on the page with Activity open', replied.bubbles === 2 && replied.tab === 'Activity', replied);
  check('stored rows asked 09:00:00 and replied 09:01:12 show a Turns row reading replied in 1m 12s', replied.card && replied.rows.length === 1 && / - replied in 1m 12s$/.test(replied.rows[0].when ?? '') && replied.rows[0].asked === 'how far is the moon from here?', replied);

  // Control: a question with no reply after it.
  const waiting = await load([
    at(1, 'user', 'and the sun?', '2026-11-13T09:00:00Z'),
  ], 'the stored question alone');
  precondition('the stored question is on the page with Activity open', waiting.bubbles === 1 && waiting.tab === 'Activity', waiting);
  check('control: a question with no reply reads no reply yet', waiting.card && waiting.rows.length === 1 && / - no reply yet$/.test(waiting.rows[0].when ?? '') && !/replied in/.test(waiting.rows[0].when ?? ''), waiting);

  stub.rows = [];
}
