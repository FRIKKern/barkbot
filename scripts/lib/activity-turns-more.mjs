// Activity's Turns card (Turns.tsx, chat/turns.ts) shows the five newest turns; past five a last row,
// "Show N more turns", opens every turn in place and reads "Show less". A message's first words are
// cut at 60 code points, so an emoji at the edge stays whole (a UTF-16 cut leaves half a pair).
// Control: three turns show three rows and no such row.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function activityTurnsMore({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = sections.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    const more = card?.querySelector('button.turns-more');
    const rows = card ? [...card.querySelectorAll('button.row.turn')].map((r) => r.querySelector('.turn-words')?.textContent ?? '') : [];
    // A lone half of a surrogate pair makes encodeURIComponent throw.
    const whole = (s) => { try { encodeURIComponent(s); return !s.includes('�'); } catch { return false; } };
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows,
      whole: rows.map(whole),
      more: more ? more.textContent : null,
      expanded: more ? more.getAttribute('aria-expanded') : null,
    };
  });
  // n turns, each a message and its reply a minute later; the newest message's words are `last`.
  const rowsOf = (n, last) => Array.from({ length: n }, (_, i) => {
    const at = (m) => `2026-11-15T09:${String(i * 5 + m).padStart(2, '0')}:00Z`;
    return [
      { seq: i * 2 + 1, role: 'user', source_markdown: i === n - 1 && last ? last : `question ${i + 1}`, inserted_at: at(0) },
      { seq: i * 2 + 2, role: 'assistant', source_markdown: `answer ${i + 1}`, inserted_at: at(1) },
    ];
  }).flat();
  const load = async (rows, what) => {
    stub.rows = rows;
    await open(`${base}/`);
    await until(async () => (await look()).reply, 30000, what).catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).card, 5000, 'the Turns card').catch(() => {});
    return look();
  };

  // Control: three turns, no fold.
  const few = await load(rowsOf(3), 'the three-turn conversation');
  precondition('the three-turn conversation is on the page with Activity open', few.reply && few.tab === 'Activity', few);
  check('control: three turns show three Turns rows and no show-more row', few.card && few.rows.length === 3 && few.more === null, few);

  // Eight turns, the newest asking 59 letters, an emoji, then x (61 code points, 62 UTF-16 units).
  const emoji = '\u{1F600}';
  const folded = await load(rowsOf(8, `${'a'.repeat(59)}${emoji}x`), 'the eight-turn conversation');
  precondition('the eight-turn conversation is on the page with Activity open', folded.reply && folded.tab === 'Activity', folded);
  check('eight turns show the five newest Turns rows and Show 3 more turns', folded.rows.length === 5 && folded.rows[1] === 'question 7' && folded.rows[4] === 'question 4' && folded.more === 'Show 3 more turns' && folded.expanded === 'false', folded);
  check('a message of 59 letters, an emoji and x ends in the whole emoji and an ellipsis, with no U+FFFD or half pair', folded.rows[0] === `${'a'.repeat(59)}${emoji}…` && folded.whole[0] === true, folded);

  await ev(() => document.querySelector('aside.details button.turns-more')?.click());
  await until(async () => (await look()).rows.length === 8, 5000, 'every turn').catch(() => {});
  const full = await look();
  check('a press on Show 3 more turns shows all eight turns, newest first, and the row reads Show less', full.rows.length === 8 && full.rows[7] === 'question 1' && full.more === 'Show less' && full.expanded === 'true', full);

  stub.rows = [];
}
