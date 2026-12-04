// Activity's Open work card (app/src/chat/openWork.ts) lists a commit the bot linked,
// .../owner/repo/commit/<sha>, as 'owner/repo @abc1234' (its first seven), newest first beside pull
// requests and issues. A commit under a pull request's page (/pull/1/commits/<sha>) stays that pull
// request's row. Control: a commit link the person typed adds no row.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkCommits({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      replies: document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text').length,
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('.row-label')].map((r) => r.textContent) : [],
    };
  });
  const toActivity = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).tab === 'Activity', 5000, 'the Activity tab').catch(() => {});
  };

  // Control: the person's own commit link, and a reply that links nothing.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'did https://github.com/acme/app/commit/deadbee0123 fix it?' },
    { seq: 2, role: 'assistant', source_markdown: 'Not yet, I am still looking.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).replies > 0, 30000, 'the control reply').catch(() => {});
  await toActivity();
  const bare = await look();
  precondition('the control reply is on the page with Activity open', bare.replies > 0 && bare.tab === 'Activity', bare);
  check('control: a commit link in your own message shows no Open work card', !bare.card && bare.rows.length === 0, bare);

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'did https://github.com/acme/app/commit/deadbee0123 fix it?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/1 (its first commit is https://github.com/acme/app/pull/1/commits/9f8e7d6c5b4a), then pushed https://github.com/acme/app/commit/1a2b3c4d5e6f7a8b to main.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).replies > 0, 30000, 'the stored reply').catch(() => {});
  await toActivity();
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const listed = await look();
  precondition('the stored reply is on the page with Activity open', listed.replies > 0 && listed.tab === 'Activity', listed);
  check('a stored reply linking a pull request and then a commit shows acme/app @1a2b3c4 first and acme/app #1 second; a commit under /pull/1/commits/ and your own commit link add no row', listed.card && JSON.stringify(listed.rows) === JSON.stringify(['acme/app @1a2b3c4', 'acme/app #1']), listed);

  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('button.row')?.click();
  });
  const opened = await ev(() => window.__opened);
  check('a press on acme/app @1a2b3c4 opens https://github.com/acme/app/commit/1a2b3c4d5e6f7a8b in a new tab', opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/commit/1a2b3c4d5e6f7a8b' && opened[0][1] === '_blank', { opened });

  stub.rows = [];
}
