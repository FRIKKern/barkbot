// Activity's Open work card (app/src/chat/openWork.ts): one row per GitHub pull request or issue the bot's
// replies in the open conversation linked, newest first, each once; a press opens it in a new tab.
// Control: a conversation whose replies link none shows no Open work card.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWork({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('.row-label')].map((r) => r.textContent) : [],
    };
  });
  const toActivity = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).tab === 'Activity', 5000, 'the Activity tab').catch(() => {});
  };

  // Control: a reply with a plain link and no pull request.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'open a pull request' },
    { seq: 2, role: 'assistant', source_markdown: 'See https://example.com/docs first.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await toActivity();
  const bare = await look();
  precondition('the control reply is on the page with Activity open', bare.reply && bare.tab === 'Activity', bare);
  check('control: a conversation whose replies link no pull request shows no Open work card', !bare.card && bare.rows.length === 0, bare);

  // The same pull request named twice (once as a markdown link), and one the person typed.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'is https://github.com/other/thing/pull/7 related?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/12 for you.' },
    { seq: 3, role: 'assistant', source_markdown: 'Review it at [the pull request](https://github.com/acme/app/pull/12).' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored replies').catch(() => {});
  await toActivity();
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const listed = await look();
  precondition('the stored replies are on the page with Activity open', listed.reply && listed.tab === 'Activity', listed);
  check('stored rows where a reply names github.com/acme/app/pull/12 twice: Activity shows one row acme/app #12 (the person\'s own link is not listed)', listed.card && JSON.stringify(listed.rows) === JSON.stringify(['acme/app #12']), listed);

  // A press on the row opens the pull request in a new tab with no opener.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('button.row')?.click();
  });
  const opened = await ev(() => window.__opened);
  check('a press on acme/app #12 opens https://github.com/acme/app/pull/12 in a new tab', opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/pull/12' && opened[0][1] === '_blank' && opened[0][2] === 'noopener,noreferrer', { opened });

  // One pull request written with http, www and a capitalised host lists once, its href https://github.com/.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'open a pull request' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened http://github.com/acme/app/pull/12 for you.' },
    { seq: 3, role: 'assistant', source_markdown: 'Also at https://www.github.com/acme/app/pull/12 and https://GitHub.com/acme/app/pull/12.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the spelled replies').catch(() => {});
  await toActivity();
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const spelled = await look();
  precondition('the spelled replies are on the page with Activity open', spelled.reply && spelled.tab === 'Activity', spelled);
  check('replies linking acme/app/pull/12 as http://, https://www. and https://GitHub.com show one row acme/app #12', spelled.card && JSON.stringify(spelled.rows) === JSON.stringify(['acme/app #12']), spelled);
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('button.row')?.click();
  });
  const respelled = await ev(() => window.__opened);
  check('a press on the row from those spellings opens https://github.com/acme/app/pull/12', respelled.length === 1 && respelled[0][0] === 'https://github.com/acme/app/pull/12', { opened: respelled });

  // Control: an issue only the person typed lists nothing.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'see https://github.com/acme/app/issues/3' },
    { seq: 2, role: 'assistant', source_markdown: 'Looking at it now.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the typed-issue reply').catch(() => {});
  await toActivity();
  const typed = await look();
  precondition('the typed-issue reply is on the page with Activity open', typed.reply && typed.tab === 'Activity', typed);
  check('control: an issue URL in the person\'s own message shows no Open work card', !typed.card && typed.rows.length === 0, typed);

  // A reply citing one pull request and one issue: two rows, the issue newest-first and labelled as an issue.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'fix it' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/12 for https://github.com/acme/app/issues/9.' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the issue reply').catch(() => {});
  await toActivity();
  await until(async () => (await look()).card, 5000, 'the Open work card').catch(() => {});
  const both = await look();
  precondition('the issue reply is on the page with Activity open', both.reply && both.tab === 'Activity', both);
  check('a reply citing acme/app/pull/12 and acme/app/issues/9 shows two rows, the issue labelled acme/app issue #9', both.card && JSON.stringify(both.rows) === JSON.stringify(['acme/app issue #9', 'acme/app #12']), both);
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => {
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    card?.querySelector('button.row')?.click();
  });
  const issueOpened = await ev(() => window.__opened);
  check('a press on acme/app issue #9 opens https://github.com/acme/app/issues/9 in a new tab', issueOpened.length === 1 && issueOpened[0][0] === 'https://github.com/acme/app/issues/9' && issueOpened[0][1] === '_blank', { opened: issueOpened });

  stub.rows = [];
}
