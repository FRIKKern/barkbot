// Each Library row says when its item came, from its message's time (Details.tsx RowText): a quiet
// line under the name, "Yesterday 4:12 PM" or "Today 9:05 AM" (dayWord, as the transcript's time rows
// read), and the row's accessible name says it too, "Open plan.txt, Today 9:05 AM". Two files of the
// same name, sent on two days, so tell apart.
// Control: the gate scene's Library is empty, and stays its empty line with no time line.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryKinds).
import { createHash } from 'node:crypto';

export async function libraryWhen({ check, precondition, ev, open, base, until, stub, session }) {
  const TXT = Buffer.from('library when\n');
  const id = (s) => createHash('sha256').update(`library when ${s}`).digest('hex');
  const ref = (day) => ({ id: id(day), media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${id(day)}`, name: 'plan.txt' });
  for (const day of ['yesterday', 'today']) stub.pictures.set(`${session}/${id(day)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    rows: [...document.querySelectorAll('aside.details .library-items .library-item')].map((r) => ({
      name: r.querySelector('.library-name')?.textContent ?? null,
      when: r.querySelector('.library-when')?.textContent ?? null,
      label: r.getAttribute('aria-label'),
    })),
    whens: document.querySelectorAll('aside.details .library-when').length,
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
  }));
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };

  try {
    // Control: the gate scene's empty Library reads its empty line, with no time line.
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).tab !== null, 15000, 'the oracle scene').catch(() => {});
    await toLibrary();
    const gate = await look();
    check('control: the gate scene\'s Library is empty as captured, its empty line and no time line',
      gate.tab === 'Library' && gate.rows.length === 0 && gate.whens === 0 && gate.empty === 'Pages, files, and apps this Bot makes show up here', gate);

    // The times are made in the page, so its own time zone reads them: yesterday 4:12 PM, today 9:05 AM.
    stub.rows = [];
    await open(`${base}/`);
    const [yesterday, today] = await ev(() => {
      const n = new Date();
      return [new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 16, 12).toISOString(), new Date(n.getFullYear(), n.getMonth(), n.getDate(), 9, 5).toISOString()];
    });
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'the plan', inserted_at: yesterday, attachments: [ref('yesterday')] },
      { seq: 2, role: 'user', source_markdown: 'the plan again', inserted_at: today, attachments: [ref('today')] },
    ];
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 2, 30000, 'the stored rows').catch(() => {});
    await toLibrary();
    await until(async () => (await look()).rows.length === 2, 5000, 'the Library rows').catch(() => {});
    const live = await look();
    precondition('two stored rows, each with a plan.txt, the Library on show', live.tab === 'Library' && live.rows.length === 2 && live.rows.every((r) => r.name === 'plan.txt'), live);
    check('a stored row from yesterday and one from today: their Library rows read Today 9:05 AM (newest first) and Yesterday 4:12 PM under the name, and each row\'s name says it ("Open plan.txt, Today 9:05 AM")',
      JSON.stringify(live.rows) === JSON.stringify([
        { name: 'plan.txt', when: 'Today 9:05 AM', label: 'Open plan.txt, Today 9:05 AM' },
        { name: 'plan.txt', when: 'Yesterday 4:12 PM', label: 'Open plan.txt, Yesterday 4:12 PM' },
      ]), live);
  } finally {
    stub.rows = [];
    for (const day of ['yesterday', 'today']) stub.pictures.delete(`${session}/${id(day)}`);
  }
}
