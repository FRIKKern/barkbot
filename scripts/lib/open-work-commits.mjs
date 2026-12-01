// Activity's Open work card (app/src/chat/openWork.ts) lists the commits the bot linked: a link to
// https://github.com/owner/repo/commit/<sha> reads 'owner/repo @abc1234' (the first seven characters)
// and its press opens the commit in a new tab, newest first beside pull requests and issues. A commit
// inside a pull request's page (/pull/1/commits/<sha>) stays that pull request's row. Control: a
// commit link in the person's own message lists nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkCommits({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      replies: document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text').length,
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('button.row:not(.work-more) .row-label')].map((r) => r.textContent) : [],
    };
  });

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'did https://github.com/acme/app/commit/fff0000 land?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/1 (its first commit is https://github.com/acme/app/pull/1/commits/9f8e7d6c5b4a). Then pushed https://github.com/acme/app/commit/1a2b3c4d5e6f7a8b9c0d to main.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).replies > 0, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const listed = await look();
  precondition('the stored reply is on the page with Activity open', listed.replies > 0 && listed.tab === 'Activity', listed);
  check('a stored reply linking a pull request and then a commit shows acme/app @1a2b3c4 first and acme/app #1 second; a commit under /pull/1/commits/ adds no row; control: a commit link in your own message adds no row',
    listed.card && JSON.stringify(listed.rows) === JSON.stringify(['acme/app @1a2b3c4', 'acme/app #1']), listed);

  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('button.row')?.click();
  });
  const opened = await ev(() => window.__opened);
  check('a press on acme/app @1a2b3c4 opens https://github.com/acme/app/commit/1a2b3c4d5e6f7a8b9c0d in a new tab',
    opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/commit/1a2b3c4d5e6f7a8b9c0d' && opened[0][1] === '_blank', { opened });

  stub.rows = [];
}
