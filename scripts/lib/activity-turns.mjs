// Activity's Turns card (Turns.tsx, chat/turns.ts): the newest turns, newest first, each with when it
// was asked and how long the reply took. Stored rows asked 09:00:00 and replied 09:01:12 read
// "replied in 1m 12s"; control: a question with no reply after it reads "no reply yet". Tool calls
// heard live count in the newest turn ("Read 1 file, ran 2 commands"); a stored turn lists none.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function activityTurns({ check, precondition, ev, open, base, until, stub, say }) {
  const look = () => ev(() => {
    const titles = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = titles.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      reply: !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      card: !!card,
      rows: card ? [...card.querySelectorAll('li.turn')].map((li) => ({
        when: li.querySelector('.turn-when')?.textContent ?? null,
        asked: li.querySelector('.turn-asked')?.textContent ?? null,
        did: li.querySelector('.turn-did')?.textContent ?? null,
      })) : [],
    };
  });
  const load = async (rows, what) => {
    stub.rows = rows;
    await open(`${base}/`);
    await until(async () => (await look()).reply, 30000, what).catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).card, 5000, 'the Turns card').catch(() => {});
    return look();
  };

  // Two turns: the first replied 72 s after it was asked; the newest has no reply yet.
  const got = await load([
    { seq: 1, role: 'user', source_markdown: 'how do tides work?', inserted_at: '2026-01-15T09:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'The moon pulls the sea.', inserted_at: '2026-01-15T09:01:12Z' },
    { seq: 3, role: 'user', source_markdown: 'and the sun?', inserted_at: '2026-01-15T09:05:00Z' },
  ], 'the stored turns');
  precondition('the stored turns are on the page with Activity open', got.reply && got.tab === 'Activity', got);
  const [newest, first] = got.rows;
  check('stored rows asked 09:00:00 and replied 09:01:12 show a Turns row reading replied in 1m 12s, with the words asked', got.rows.length === 2 && !!first?.when?.endsWith('replied in 1m 12s') && first.asked === 'how do tides work?' && first.did === null, got);
  check('control: a question with no reply reads no reply yet, and is the first (newest) row', !!newest?.when?.endsWith('no reply yet') && newest.asked === 'and the sun?', got);

  // Tool calls heard while the page is open count in the newest turn.
  await until(() => stub.streams.length > 0, 10000, 'the page to open its stream').catch(() => {});
  const tool = (name, input) => say('item_started', { native: { params: { item: { type: 'tool', name, input } } } });
  say('turn_started');
  tool('Read', { file_path: '/x/tides.md' });
  tool('Bash', { command: 'ls' });
  tool('Bash', { command: 'pwd' });
  await until(async () => !!(await look()).rows[0]?.did, 5000, 'the tools in the newest turn').catch(() => {});
  const live = await look();
  check('tools heard live in the newest turn read Read 1 file, ran 2 commands there, and the stored turn lists none', live.rows[0]?.did === 'Read 1 file, ran 2 commands' && live.rows[1]?.did === null, live);
  say('turn_completed');

  stub.rows = [];
}
