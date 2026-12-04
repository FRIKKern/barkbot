// Each Library item says when its message came, under its name and in its accessible name
// ("Today 12:05 AM", "Yesterday 9:05 AM"; Details.tsx, chat/when.ts stampOf). Before, a row showed
// only its name, so six pictures named image, or several report.pdf, could not be told apart.
// Stored rows carry Barkpark's inserted_at; both times are local, as the page reads them.
// Control: the gate scene's Library (no messages) still shows its empty line and no time.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryItems).
export async function libraryWhen({ check, precondition, ev, open, base, until, stub, session }) {
  const at = (back, h, m) => { const d = new Date(); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    rows: [...document.querySelectorAll('aside.details .library-items .library-item')].map((r) => ({
      name: r.querySelector('.library-name')?.textContent ?? null,
      when: r.querySelector('.library-when')?.textContent.replace(/\s+/g, ' ') ?? null,
      label: r.getAttribute('aria-label')?.replace(/\s+/g, ' ') ?? null,
    })),
    times: document.querySelectorAll('aside.details .library-when').length,
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
  }));
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };

  const pdf = 'a'.repeat(64);
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'the report', inserted_at: at(1, 9, 5), attachments: [{ id: pdf, media_type: 'application/pdf', byte_size: 2048, url: `/v1/chat/sessions/${session}/attachments/${pdf}`, name: 'report.pdf' }] },
    { seq: 2, role: 'assistant', source_markdown: 'Read https://example.org/a', inserted_at: at(0, 0, 5) },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'))), 30000, 'the stored rows').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).rows.length === 2, 5000, 'the Library items').catch(() => {});
  const listed = await look();
  stub.rows = [];
  precondition('the stored rows are on the page with the Library open', listed.tab === 'Library' && listed.rows.length === 2, listed);
  check('a stored row from yesterday and one from today: their Library rows read Yesterday 9:05 AM and Today 12:05 AM under their names, newest first',
    JSON.stringify(listed.rows.map((r) => [r.name, r.when])) === JSON.stringify([['example.org/a', 'Today 12:05 AM'], ['report.pdf', 'Yesterday 9:05 AM']]), listed);
  check('each row\'s accessible name says its time too: Open example.org/a, Today 12:05 AM; Open report.pdf, Yesterday 9:05 AM',
    JSON.stringify(listed.rows.map((r) => r.label)) === JSON.stringify(['Open example.org/a, Today 12:05 AM', 'Open report.pdf, Yesterday 9:05 AM']), listed);

  // Control: the gate scene's empty Library is unchanged.
  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).tab === 'Activity', 15000, 'the oracle scene').catch(() => {});
  await toLibrary();
  const gate = await look();
  check('control: the gate scene\'s empty Library shows its empty line, no rows and no time', gate.tab === 'Library' && gate.rows.length === 0 && gate.times === 0 && gate.empty === 'Pages, files, and apps this Bot makes show up here', gate);
}
