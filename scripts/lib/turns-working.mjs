// Activity's Turns card reads Working on the turn the bot is still on: after an early Looking reply
// the newest row said replied in 2s while the turn ran on. Now it reads Working until turn_completed,
// then replied in Ns. Control: an older stored turn keeps its time throughout.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function turnsWorking({ check, precondition, ev, open, base, page, key, until, wait, stub, say }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const look = () => ev(() => {
    const sections = [...document.querySelectorAll('aside.details .tabpanel .section')];
    const card = sections.find((s) => s.querySelector('.section-title span')?.textContent === 'Turns');
    return {
      looking: [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].some((b) => b.textContent.includes('Looking at it now.')),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      rows: card ? [...card.querySelectorAll('button.row.turn')].map((r) => ({
        time: r.querySelector('.turn-time')?.textContent ?? '',
        words: r.querySelector('.turn-words')?.textContent ?? '',
      })) : [],
    };
  });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'check the tides', inserted_at: '2026-11-15T09:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'High tide is at noon.', inserted_at: '2026-11-15T09:01:12Z' },
  ];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await until(async () => !!(await ev(() => document.querySelector('.bubble[data-role="assistant"]'))), 30000, 'the stored reply').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
  const s0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt')?.focus());
  await page.send('Input.insertText', { text: 'turns working test' });
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(400);
  // The bot says Looking early and keeps working: no turn_completed yet.
  say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: 'Looking at it now.' } }); say('item_completed', textItem);
  await until(async () => (await look()).looking, 5000, 'the Looking reply').catch(() => {});
  await wait(400);
  const during = await look();
  precondition('the stand-in took the message, the Looking reply is on the page, and Activity shows two turns',
    stub.sent.slice(s0).some((m) => m.content === 'turns working test') && during.looking && during.tab === 'Activity' && during.rows.length === 2, during);
  check('the turn still runs after its Looking reply: the newest Turns row reads Working',
    during.rows[0]?.words === 'turns working test' && during.rows[0].time.endsWith(' · Working'), during);
  say('item_started', textItem); say('text_delta', { native: { delta: 'Done: the tides are checked.' } }); say('item_completed', textItem); say('turn_completed');
  await until(async () => /replied in \d+s$/.test((await look()).rows[0]?.time ?? ''), 5000, 'the row to read its time').catch(() => {});
  const after = await look();
  check('after turn_completed the newest row reads replied in Ns', /replied in \d+s$/.test(after.rows[0]?.time ?? '') && after.rows[0]?.words === 'turns working test', after);
  check('control: the older turn keeps replied in 1m 12s while the newest is Working and after',
    during.rows[1]?.time.endsWith('replied in 1m 12s') && after.rows[1]?.time.endsWith('replied in 1m 12s'), { during, after });
  stub.rows = [];
}
