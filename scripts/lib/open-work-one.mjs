// Activity's Open work card (app/src/chat/openWork.ts) keys a row by repository and number alone:
// GitHub numbers issues and pull requests from one counter, so acme/app/issues/12 and
// acme/app/pull/12 are one row, labelled and linked as its newest place says. acme/app/issues/13 is
// its own row.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkOne({ check, precondition, ev, open, base, until, stub }) {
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

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what is left?' },
    { seq: 2, role: 'assistant', source_markdown: 'Filed https://github.com/acme/app/issues/12 and https://github.com/acme/app/issues/13.' },
    { seq: 3, role: 'assistant', source_markdown: 'The fix is up at https://github.com/acme/app/pull/12.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).replies > 1, 30000, 'the stored replies').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const listed = await look();
  precondition('the stored replies are on the page with Activity open', listed.replies > 1 && listed.tab === 'Activity', listed);
  check('a stored reply linking acme/app/issues/12 and a later one linking acme/app/pull/12 list one row, labelled acme/app #12, and acme/app/issues/13 is its own row', listed.card && JSON.stringify(listed.rows) === JSON.stringify(['acme/app #12', 'acme/app issue #13']), listed);

  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('button.row')?.click();
  });
  const opened = await ev(() => window.__opened);
  check('a press on that one acme/app #12 row opens its newest place, https://github.com/acme/app/pull/12', opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/pull/12' && opened[0][1] === '_blank', { opened });

  stub.rows = [];
}
