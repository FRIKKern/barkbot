// Activity's Open work card (Details.tsx) shows the five newest links; past five a last row,
// "Show N more", opens the full list in place and reads "Show less", which folds it again.
// Control: a reply with three links shows three rows and no such row.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkMore({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    const more = card?.querySelector('button.work-more');
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('button.row:not(.work-more) .row-label')].map((r) => r.textContent) : [],
      more: more ? more.textContent : null,
      expanded: more ? more.getAttribute('aria-expanded') : null,
    };
  });
  const load = async (rows, what) => {
    stub.rows = rows;
    await open(`${base}/`);
    await until(async () => (await look()).reply, 30000, what).catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
    return look();
  };

  // Control: three links, no fold.
  const few = await load([
    { seq: 1, role: 'user', source_markdown: 'what did you open?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/1, https://github.com/acme/app/pull/2 and https://github.com/acme/app/pull/3.' },
  ], 'the three-link reply');
  precondition('the three-link reply is on the page with Activity open', few.reply && few.tab === 'Activity', few);
  check('control: a reply with three links shows three Open work rows and no more row', few.card && few.rows.length === 3 && few.more === null, few);

  // Eight pull requests in one reply: the five newest (its last links first), then "Show 3 more".
  const eight = Array.from({ length: 8 }, (_, i) => `https://github.com/acme/app/pull/${i + 1}`).join(', ');
  const folded = await load([
    { seq: 1, role: 'user', source_markdown: 'what did you open?' },
    { seq: 2, role: 'assistant', source_markdown: `Opened ${eight}.` },
  ], 'the eight-link reply');
  precondition('the eight-link reply is on the page with Activity open', folded.reply && folded.tab === 'Activity', folded);
  check('a stored reply citing eight pull requests shows the five newest Open work rows and Show 3 more', folded.card && JSON.stringify(folded.rows) === JSON.stringify(['acme/app #8', 'acme/app #7', 'acme/app #6', 'acme/app #5', 'acme/app #4']) && folded.more === 'Show 3 more' && folded.expanded === 'false', folded);

  await ev(() => document.querySelector('aside.details button.work-more')?.click());
  await until(async () => (await look()).rows.length === 8, 5000, 'the full list').catch(() => {});
  const full = await look();
  check('a press on Show 3 more shows all eight rows, newest first, and the row reads Show less', full.rows.length === 8 && full.rows[0] === 'acme/app #8' && full.rows[7] === 'acme/app #1' && full.more === 'Show less' && full.expanded === 'true', full);

  await ev(() => document.querySelector('aside.details button.work-more')?.click());
  await until(async () => (await look()).rows.length === 5, 5000, 'the folded list').catch(() => {});
  const again = await look();
  check('a press on Show less folds the card back to five rows and Show 3 more', again.rows.length === 5 && again.more === 'Show 3 more', again);

  stub.rows = [];
}
