// Activity's Turns card (Details.tsx, chat/turns.ts), under Open work: each message the person sent,
// newest first, with how long the first reply after it took ("replied in 1m 12s", by the rows'
// inserted_at) and its first words. Control: a message with no reply after it reads "no reply yet".
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function activityTurns({ check, precondition, ev, open, base, until, stub }) {
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const titles = sections.map((s) => s.querySelector('.section-title span')?.textContent ?? '');
    const card = sections[titles.indexOf('Turns')];
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      titles,
      rows: card ? [...card.querySelectorAll('button.row.turn')].map((r) => ({
        time: r.querySelector('.turn-time')?.textContent ?? '',
        words: r.querySelector('.turn-words')?.textContent ?? '',
      })) : [],
      // Where the card's title and its rows' words begin.
      begin: card ? [...card.querySelectorAll('.section-title > span, .turn-time')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left * 100) / 100; }) : [],
    };
  });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what changed in the app?', inserted_at: '2026-11-15T09:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/1 with the fix.', inserted_at: '2026-11-15T09:01:12Z' },
    { seq: 3, role: 'user', source_markdown: 'and the tests?', inserted_at: '2026-11-15T09:05:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => (await look()).reply, 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).rows.length === 2, 5000, 'the Turns card').catch(() => {});
  const seen = await look();
  precondition('the stored reply is on the page with Activity open', seen.reply && seen.tab === 'Activity', seen);
  const [last, first] = seen.rows;
  check('stored rows asked 09:00:00 and replied 09:01:12 show a Turns row reading replied in 1m 12s, with the words asked', seen.rows.length === 2 && !!first?.time.endsWith('replied in 1m 12s') && first.words === 'what changed in the app?', seen);
  check('control: a question with no reply after it reads no reply yet, and is the newest row', !!last?.time.endsWith('no reply yet') && last.words === 'and the tests?', seen);
  check('its rows begin where its title does', seen.begin.length === 3 && seen.begin.every((x) => Math.abs(x - seen.begin[0]) <= 1), seen);
  check('the Turns card sits under Open work', seen.titles.includes('Open work') && seen.titles.indexOf('Turns') === seen.titles.indexOf('Open work') + 1, seen);
  stub.rows = [];
}
