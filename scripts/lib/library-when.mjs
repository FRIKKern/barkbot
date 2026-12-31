// A Library row is its item's name alone, 36 high, one right under the other, as Grok Bot 1.11.1's (Details.tsx, a picture
// of 26 December 2026). A quiet line under the name said when the item came: it is gone, and two files of one name, sent on
// two days, look the same. Its time is still in the row's accessible name, "Open plan.txt, Today 9:05 AM" (dayWord, as the
// transcript's time rows read). A name has at least the row less 72 (28 and 2 for the button beside it, up to 8 on
// each side, 16 for the mark, 10 after it). In a narrow panel the row shares its padding with the card.
// Control: the gate scene's Library is empty, and stays its empty line.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryKinds).
import { createHash } from 'node:crypto';

const LONG = 'notes from the long walk along the river with all the names of the birds we saw and where we saw them.txt';

export async function libraryWhen({ check, precondition, ev, page, open, base, until, stub, session }) {
  const TXT = Buffer.from('library when\n');
  const id = (s) => createHash('sha256').update(`library when ${s}`).digest('hex');
  const ref = (day, name = 'plan.txt') => ({ id: id(day), media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${id(day)}`, name });
  const DAYS = ['yesterday', 'today', 'long'];
  for (const day of DAYS) stub.pictures.set(`${session}/${id(day)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    rows: [...document.querySelectorAll('aside.details .library-items .library-item')].map((r) => ({ text: r.textContent, label: r.getAttribute('aria-label') })),
    empty: document.querySelector('aside.details .library-empty')?.textContent ?? null,
    // Every word the Library shows, and whether an element for a time stands anywhere in it.
    all: document.querySelector('aside.details .tabpanel.library')?.innerText.trim() ?? null,
    whens: document.querySelectorAll('aside.details .library-when').length,
  }));
  // Each row's height, how far under the one before it it begins, and the room its name has.
  const places = () => ev(() => {
    const r1 = (n) => Math.round(n * 10) / 10, rows = [...document.querySelectorAll('aside.details .library-items > li')].map((li) => ({ li: li.getBoundingClientRect(), item: li.querySelector('.library-item').getBoundingClientRect(), name: li.querySelector('.library-name').getBoundingClientRect(), of: li.querySelector('.library-name') }));
    return { window: innerWidth, rows: rows.map(({ li, item, name, of }, i) => ({ height: r1(item.height), step: i ? r1(li.top - rows[i - 1].li.top) : null, row: r1(li.width), name: r1(name.width), room: r1(item.right - parseFloat(getComputedStyle(of.parentElement).paddingRight) - name.left), cut: of.scrollWidth > of.clientWidth, dots: getComputedStyle(of).textOverflow === 'ellipsis' && getComputedStyle(of).whiteSpace === 'nowrap' && getComputedStyle(of).overflowX === 'hidden', inside: name.right <= item.right && name.top >= item.top && name.bottom <= item.bottom })) };
  });
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab');
  };

  try {
    // Control: the gate scene's empty Library reads its empty line.
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).tab !== null, 15000, 'the oracle scene');
    await toLibrary();
    const gate = await look();
    check('control: the gate scene\'s Library is empty as captured, its empty line and nothing else, no time',
      gate.tab === 'Library' && gate.rows.length === 0 && gate.whens === 0 && gate.empty === 'Pages, files, and apps this Bot makes show up here' && gate.all === gate.empty, gate);

    // The times are made in the page, so its own time zone reads them: yesterday 4:12 PM, today 9:05 AM.
    stub.rows = [];
    await open(`${base}/`);
    const [yesterday, today] = await ev(() => {
      const n = new Date();
      return [new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 16, 12).toISOString(), new Date(n.getFullYear(), n.getMonth(), n.getDate(), 9, 5).toISOString()];
    });
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'the notes', inserted_at: yesterday, attachments: [ref('long', LONG)] },
      { seq: 2, role: 'user', source_markdown: 'the plan', inserted_at: yesterday, attachments: [ref('yesterday')] },
      { seq: 3, role: 'user', source_markdown: 'the plan again', inserted_at: today, attachments: [ref('today')] },
    ];
    const at = {};
    for (const [w, h] of [[1040, 760], [720, 760], [390, 844]]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 0, mobile: false });
      await open(`${base}/`);
      await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows');
      if (w < 792) {
        // The first drawing takes every window for a wide one: the panel is then not inert, but has no width, and is not open. Wait until the page knows its window, and open it then.
        await until(() => ev(() => document.querySelector('aside.details').inert), 5000, 'the panel to be closed in a narrow window');
        await ev(() => document.querySelector('button[aria-label="View conversation details"]').click());
        await until(() => ev(() => !!document.querySelector('.app[data-narrow-open]') && !document.querySelector('aside.details').inert), 5000, 'the panel');
      }
      await toLibrary();
      await until(async () => (await look()).rows.length === 3, 5000, 'the Library rows');
      {
        const live = await look();
        precondition(`three stored rows, two of them with a plan.txt, the Library on show, at ${w}`, live.tab === 'Library' && live.rows.length === 3 && live.whens === 0, live);
        check(`a file from yesterday and one from today, both plan.txt, at ${w}: each row shows the name and nothing else, and says when it came to a screen reader ("Open plan.txt, Today 9:05 AM"), newest first`,
          JSON.stringify(live.rows) === JSON.stringify([
            { text: 'plan.txt', label: 'Open plan.txt, Today 9:05 AM' },
            { text: 'plan.txt', label: 'Open plan.txt, Yesterday 4:12 PM' },
            { text: LONG, label: `Open ${LONG}, Yesterday 4:12 PM` },
          ]), live);
      }
      at[w] = await places();
    }
    const each = (f) => [1040, 720, 390].every((w) => at[w].window === w && at[w].rows.length === 3 && at[w].rows.every(f));
    check('the rows are 36 high and 36 apart, at 1040, at 720 and on a phone, and the words stand inside them', each((r, i) => r.height === 36 && (i === 0 || r.step === 36) && r.inside), at);
    check('a name has at least the row less 72, and one too long fills it and ends in three dots (104 px at 720)', each((r) => r.room >= r.row - 72) && at[720].rows[2].name === 104
      && [1040, 720, 390].every((w) => { const r = at[w].rows[2]; return r.cut && r.dots && Math.abs(r.name - r.room) <= 0.5; }), at);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
    for (const day of DAYS) stub.pictures.delete(`${session}/${id(day)}`);
  }
}
