// Activity's Open work card (app/src/chat/openWork.ts) reads GitHub's short form owner/repo#123 in the
// bot's replies: one row 'owner/repo #123' whose press opens https://github.com/owner/repo/issues/123,
// one row with a full link to the same number. A bare #7, a ref inside a URL and the person's own
// owner/repo#9 list nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkRefs({ check, precondition, ev, open, base, until, stub }) {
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

  // Control: a bare #7, a ref inside a URL, and a ref the person typed.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'is acme/app#9 related?' },
    { seq: 2, role: 'assistant', source_markdown: 'That is #7, documented at https://example.com/acme/app#4.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).replies > 0, 30000, 'the control reply').catch(() => {});
  await toActivity();
  const bare = await look();
  precondition('the control reply is on the page with Activity open', bare.replies > 0 && bare.tab === 'Activity', bare);
  check('control: a bare #7, a ref inside a URL and the person\'s own acme/app#9 show no Open work card', !bare.card && bare.rows.length === 0, bare);

  // acme/app#12 cited twice, after a full pull link to the same number: one row, newest place wins.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'is acme/app#9 related?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/12 (see #7).' },
    { seq: 3, role: 'assistant', source_markdown: 'Summary: acme/app#12 is ready; acme/app#12 needs a review.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).replies > 0, 30000, 'the stored replies').catch(() => {});
  await toActivity();
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const listed = await look();
  precondition('the stored replies are on the page with Activity open', listed.replies > 0 && listed.tab === 'Activity', listed);
  check('a stored reply citing acme/app#12 and acme/app#12 again with a full pull link lists one row for #12, a bare #7 and your own acme/app#9 list nothing', listed.card && JSON.stringify(listed.rows) === JSON.stringify(['acme/app #12']), listed);

  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('a.row')?.click();
  });
  const opened = await ev(() => window.__opened);
  check('a press on the cited acme/app #12 opens https://github.com/acme/app/issues/12 in a new tab', opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/issues/12' && opened[0][1] === '_blank', { opened });

  // The transcript splits a compact table at the pipe even when there is no space after a link.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'Which issue does the pull fix?' },
    { seq: 2, role: 'assistant', source_markdown: '|Pull|Issue|\n|---|---|\n|https://github.com/acme/app/pull/12|acme/app#34|' },
  ];
  await open(`${base}/`);
  const cells = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] td')].map((c) => c.textContent));
  await until(async () => (await cells()).length === 2, 30000, 'the two table cells').catch(() => {});
  await toActivity();
  await until(async () => (await look()).card, 5000, 'the pull in Open work').catch(() => {});
  const table = await look(), words = await cells();
  precondition('the reply shows the issue beside the pull and Activity lists the pull',
    words.length === 2 && words[1] === 'acme/app#34' && table.tab === 'Activity' && table.rows.includes('acme/app #12'), { words, table });
  check('Open work lists the issue in the next cell ahead of the pull',
    JSON.stringify(table.rows) === JSON.stringify(['acme/app #34', 'acme/app #12']), table);

  stub.rows = [];
}
