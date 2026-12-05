// Activity's Turns card (chat/turns.ts) reads Working on the turn the bot is still on: after an early
// reply ("Looking at the tests") the newest row says Working, not "replied in 2s", until the turn
// ends; then it reads replied in Ns. Control: an older turn keeps its time throughout.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function turnsWorking({ check, precondition, ev, open, base, until, wait, stub, say }) {
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = sections.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      asked: document.querySelectorAll('.bubble[data-role="user"]').length,
      replies: [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].map((b) => b.textContent.trim()),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      rows: card ? [...card.querySelectorAll('button.row.turn .turn-time')].map((t) => t.textContent ?? '') : [],
    };
  });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what changed in the app?', inserted_at: '2026-11-15T09:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'The sign-up page.', inserted_at: '2026-11-15T09:01:12Z' },
    { seq: 3, role: 'user', source_markdown: 'and the tests?', inserted_at: new Date(Date.now() - 1000).toISOString() },
  ];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await until(async () => (await look()).asked === 2, 30000, 'the stored messages').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  await until(async () => (await look()).rows.length === 2, 5000, 'the Turns card').catch(() => {});
  await wait(300);
  // The bot says something early and goes on working.
  say('turn_started');
  say('item_started', { native: { params: { item: { type: 'text' } } } });
  say('text_delta', { native: { delta: 'Looking at the tests' } });
  say('item_completed', { native: { params: { item: { type: 'text' } } } });
  await until(async () => (await look()).replies.includes('Looking at the tests'), 5000, 'the early reply').catch(() => {});
  await wait(500);
  const during = await look();
  precondition('the early reply is on the page with Activity open and two Turns rows', during.replies.includes('Looking at the tests') && during.tab === 'Activity' && during.rows.length === 2, during);
  check('the stand-in emits a Looking row and stays working: the newest Turns row reads Working', !!during.rows[0]?.endsWith(' · Working'), during);
  check('control: the older turn keeps its time while the newest works', !!during.rows[1]?.endsWith('replied in 1m 12s'), during);

  say('turn_completed');
  await until(async () => !(await look()).rows[0]?.endsWith(' · Working'), 3000, 'the turn to end').catch(() => {});
  const after = await look();
  check('after turn_completed the newest Turns row reads replied in Ns', /replied in \d+s$/.test(after.rows[0] ?? ''), after);
  check('control: the older turn still reads replied in 1m 12s', !!after.rows[1]?.endsWith('replied in 1m 12s'), after);
  stub.rows = [];
}
