// A Library row is its item's name alone, 36 high, one right under the other, as Grok Bot 1.11.1's (Details.tsx, a picture
// of 26 December 2026). A quiet line under the name said when the item came: it is gone, and two files of one name, sent on
// two days, look the same. Its time is still in the row's accessible name, "Open plan.txt, Today 9:05 AM" (dayWord, as the
// transcript's time rows read). A name has at least the row less 72 (28 and 2 for the button beside it, up to 8 on
// each side, 16 for the mark, 10 after it). In a narrow panel the row shares its padding with the card.
// Control: the gate scene's Library is empty, and stays its empty line.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryKinds).
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

const LONG = 'notes from the long walk along the river with all the names of the birds we saw and where we saw them.txt';

export async function libraryWhen({ check, precondition, ev, page, open, base, until, stub, session }) {
  const TXT = Buffer.from('library when\n');
  const id = (s) => createHash('sha256').update(`library when ${s}`).digest('hex');
  const ref = (day, name = 'plan.txt') => ({ id: id(day), media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${id(day)}`, name });
  const DAYS = ['yesterday', 'today', 'long'];
  const before = { rows: stub.rows, pictures: stub.pictures };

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
    stub.pictures = new Map(before.pictures);
    for (const day of DAYS) stub.pictures.set(`${session}/${id(day)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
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
      if (w < 792) { await ev(() => { if (document.querySelector('aside.details').inert) document.querySelector('button[aria-label="View conversation details"]')?.click(); }); await until(() => ev(() => !document.querySelector('aside.details').inert), 5000, 'the panel'); }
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

    // One name across messages, and twice within each of the last two. Use a past local date so midnight cannot change it.
    const picture = (width, name = 'image.png') => {
      const bytes = png(width, 40), aid = createHash('sha256').update(bytes).digest('hex');
      stub.pictures.set(`${session}/${aid}`, { data: bytes.toString('base64'), media_type: 'image/png' });
      return { id: aid, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name };
    };
    const pair = [picture(51), picture(52)], three = [picture(61), picture(62, 'map.png'), picture(63)];
    const [oneAt, threeAt, pairAt] = await ev(() => [3, 4, 5].map((m) => new Date(2024, 0, 10, 9, m).toISOString()));
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'the plan', inserted_at: oneAt, attachments: [ref('today')] },
      { seq: 2, role: 'user', source_markdown: 'one', inserted_at: oneAt, attachments: [picture(41)] },
      { seq: 3, role: 'user', source_markdown: 'three', inserted_at: threeAt, attachments: three },
      { seq: 4, role: 'user', source_markdown: 'two', inserted_at: pairAt, attachments: pair },
    ];
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 760, deviceScaleFactor: 0, mobile: false });
    await open(`${base}/`);
    await until(() => ev(() => document.querySelectorAll('.turn-attached .tile-open').length === 6 && !document.querySelector('aside.details').inert), 30000, 'six pictures in the conversation and the panel open');
    await toLibrary();
    await until(async () => (await look()).rows.length === 7, 10000, 'six pictures and a file in Library');
    const expected = [
      { text: 'image.png', label: 'Open image.png, 2 of 2, Jan 10, 2024 9:05 AM' },
      { text: 'image.png', label: 'Open image.png, 1 of 2, Jan 10, 2024 9:05 AM' },
      { text: 'image.png', label: 'Open image.png, 3 of 3, Jan 10, 2024 9:04 AM' },
      { text: 'map.png', label: 'Open map.png, Jan 10, 2024 9:04 AM' },
      { text: 'image.png', label: 'Open image.png, 1 of 3, Jan 10, 2024 9:04 AM' },
      { text: 'image.png', label: 'Open image.png, Jan 10, 2024 9:03 AM' },
    ];
    const all = (await look()).rows;
    check('two image.png buttons say 2 of 2 then 1 of 2 with the time, and show only the name',
      JSON.stringify(all.slice(0, 2)) === JSON.stringify(expected.slice(0, 2)), all);
    check('only the namesakes among three pictures say their places, counting the middle picture too',
      JSON.stringify(all.slice(2, 5)) === JSON.stringify(expected.slice(2, 5)), all);
    check('control: a lone image.png keeps its name and time even with namesakes in other messages',
      JSON.stringify(all[5]) === JSON.stringify(expected[5]), all);

    try {
      await ev(() => [...document.querySelectorAll('aside.details .library-kind')].find((b) => b.textContent === 'Pictures').click());
      await until(async () => (await look()).rows.length === 6, 10000, 'Pictures to leave the file out');
      const filtered = (await look()).rows;
      check('Pictures keeps all six picture names and their original places', JSON.stringify(filtered) === JSON.stringify(expected), filtered);
      await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]').click());
      await until(() => ev(() => document.activeElement.matches('aside.details input[aria-label="Search"]') && document.activeElement.value === ''), 10000, 'focus in the empty Library search');
      await page.send('Input.insertText', { text: 'image.png' });
      await until(async () => (await look()).rows.length === 5, 10000, 'Search to leave map.png out');
      const found = (await look()).rows, matches = expected.filter((r) => r.text === 'image.png');
      check('Search hides map.png and leaves the other picture numbers and times intact',
        JSON.stringify(found) === JSON.stringify(matches), found);

      // Press by row even on the old page, where the two buttons have identical names.
      const closed = () => ev(() => !document.querySelector('[role=dialog].viewer') && !document.querySelector('aside.details').closest('[inert]'));
      for (const [row, place, pic] of [[0, '2 of 2', pair[1]], [1, '1 of 2', pair[0]], [2, '3 of 3', three[2]], [3, '1 of 3', three[0]]]) {
        await until(closed, 10000, 'no viewer before pressing the picture');
        try {
          const label = await ev((i) => {
            const button = document.querySelectorAll('aside.details button.library-item')[i];
            const name = button.getAttribute('aria-label');
            button.click();
            return name;
          }, row);
          await until(() => ev(() => {
            const img = document.querySelector('[role=dialog].viewer .viewer-stage img');
            return img?.complete && img.naturalWidth > 0;
          }), 10000, `the opened picture for ${place}`);
          const viewed = await ev(() => ({
            place: document.querySelector('.viewer .viewer-media').getAttribute('aria-label'),
            src: document.querySelector('.viewer .viewer-stage img').getAttribute('src'),
          }));
          check(`the button saying ${place} opens that position and its own PNG`,
            label === matches[row].label && viewed.place === `Media ${place}`
            && viewed.src === `/api/chat/${session}/attachments/${pic.id}`, { label, viewed, expectedId: pic.id });
        } finally {
          await ev(() => document.querySelector('.viewer button[aria-label="Back to chat"]')?.click());
          await until(closed, 10000, 'the viewer to close and Library to be available');
        }
      }
    } finally {
      await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
      await until(async () => (await look()).tab === 'Activity', 10000, 'leaving Library to clear Search and Pictures');
    }

    // Revisions arrive while Search has focus. The newest is first on screen, last in send order.
    const plan = (words) => {
      const bytes = Buffer.from(words), aid = createHash('sha256').update(bytes).digest('hex');
      stub.pictures.set(`${session}/${aid}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
      return { id: aid, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name: 'plan.txt' };
    };
    const atSecond = (s) => new Date(Date.parse(pairAt) + s * 1000).toISOString();
    const prior = new Set(stub.streams);
    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'first plan', inserted_at: atSecond(3), attachments: [plan('Meet at nine'), picture(71), ref('long', 'note.txt'), ref('yesterday', 'note.txt')] },
      { seq: 2, role: 'assistant', source_markdown: '[Route](https://example.org/north) [Route](https://example.org/south)', inserted_at: atSecond(9) },
    ];
    await open(`${base}/`);
    const stream = () => stub.streams.findLast((s) => s.sid === session && !prior.has(s) && !s.destroyed);
    await until(() => !!stream(), 30000, 'the new conversation stream');
    await until(() => ev(() => !!document.querySelector('.turn-attached') && !document.querySelector('aside.details').inert), 30000, 'the first plan in the conversation');
    await toLibrary();
    await until(async () => (await look()).rows.length === 6, 10000, 'three files, a picture and two links');
    const search = async (text) => {
      await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]').click());
      await until(() => ev(() => document.activeElement.matches('aside.details input[aria-label="Search"]') && document.activeElement.value === ''), 10000, 'empty Search with focus');
      await page.send('Input.insertText', { text });
      await until(() => ev((q) => document.activeElement.value === q && document.querySelectorAll('aside.details .library-item').length === 1, text), 10000, `one match for ${text}`);
    };
    const press = async (key, windowsVirtualKeyCode) => {
      const event = { key, code: key, windowsVirtualKeyCode };
      try {
        await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: key === 'Enter' ? '\r' : '' });
      } finally {
        await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
      }
    };
    const inSearch = () => ev(() => document.activeElement.matches('aside.details input[aria-label="Search"]') && document.activeElement.value === 'plan.txt');
    const onPlan = (i) => ev((i) => !document.querySelector('.text-reader') && document.activeElement === document.querySelectorAll('aside.details button.library-item')[i], i);
    const deliver = async (count, second, attachments) => {
      const row = { seq: stub.rows.length + 1, role: 'user', source_markdown: `revision at ${second}`, inserted_at: atSecond(second), attachments };
      await until(() => !!stream(), 30000, 'a live stream for the revision');
      const before = await look();
      precondition(`Search has focus with ${count} plan(s) before delivery`, await inSearch() && before.rows.length === count && before.rows.every((r) => r.text === 'plan.txt'), before);
      stub.rows = [...stub.rows, row];
      stream().write(`id: ${row.seq}\nevent: message\ndata: ${JSON.stringify(row)}\n\n`);
      await until(async () => (await look()).rows.length === count + 1, 30000, 'one more plan in Search');
      return (await look()).rows;
    };
    const label = (name, n) => `Open ${name}, Jan 10, 2024 9:05 AM${n ? `, ${n} in send order` : ''}`;
    const plans = (...numbers) => numbers.map((n) => ({ text: 'plan.txt', label: label('plan.txt', n) }));
    await search('plan.txt');
    await press('ArrowDown', 40);
    await until(() => onPlan(0), 10000, 'Down to the lone plan');
    const alone = (await look()).rows;
    check('control: a lone plan.txt still says only its name and time', JSON.stringify(alone) === JSON.stringify(plans(0)), alone);
    await press('ArrowUp', 38);
    await until(inSearch, 10000, 'Up back to the same search');
    const both = await deliver(1, 31, [plan('Meet at ten'), picture(72)]);
    check('both plans look unchanged and say their send order, newest first, with focus still in Search',
      await inSearch() && JSON.stringify(both) === JSON.stringify(plans(2, 1)), both);
    for (const [i, n, words] of [[0, 2, 'Meet at ten'], [1, 1, 'Meet at nine']]) {
      precondition('Down starts in Search or on the previous plan', i === 0 ? await inSearch() : await onPlan(0), { i });
      await press('ArrowDown', 40);
      await until(() => onPlan(i), 10000, `Down to plan at row ${i + 1} with no reader open`);
      const heard = await ev(() => document.activeElement.getAttribute('aria-label'));
      try {
        await press('Enter', 13);
        await until(() => ev(() => !!document.querySelector('.text-reader .reader-code')), 10000, 'the newly opened text');
        const read = await ev(() => ({ name: document.querySelector('.text-reader .reader-name')?.textContent, lines: [...document.querySelectorAll('.text-reader .reader-code')].map((l) => l.textContent) }));
        check(`Down focuses plan ${n} in send order and Enter opens its own words`,
          heard === label('plan.txt', n) && read.name === 'plan.txt' && read.lines.length === 1 && read.lines[0] === words, { heard, read });
      } finally {
        await ev(() => document.querySelector('.text-reader button[aria-label="Close"]')?.click());
        await until(() => onPlan(i), 10000, 'reader closed and focus back on its own row');
      }
    }
    await press('ArrowUp', 38);
    await until(() => onPlan(0), 10000, 'back to the newest plan');
    await press('ArrowUp', 38);
    await until(inSearch, 10000, 'back to Search before the third plan');
    const later = await deliver(2, 51, [plan('Meet at noon')]);
    check('a third plan leaves both earlier numbers intact', JSON.stringify(later) === JSON.stringify(plans(3, 2, 1)), later);
    await ev(() => document.querySelector('aside.details button[aria-label="Close search"]').click());
    await until(async () => (await look()).rows.length === 9, 10000, 'all nine rows after clearing Search');
    const full = (await look()).rows;
    const named = (name) => full.filter((r) => r.text === name).map((r) => r.label);
    for (const name of ['image.png', 'Route']) {
      check(`same-minute ${name} rows also say their send order`, JSON.stringify(named(name)) === JSON.stringify([label(name, 2), label(name, 1)]), full);
    }
    check('control: two notes in one message keep just their own numbers',
      [1, 2].every((n) => { const name = `note.txt (${n})`; return named(name).length === 1 && named(name)[0] === label(name); }), full);
    await search('south');
    const south = (await look()).rows;
    check('a search by address hides the older Route but keeps the newer number',
      south.length === 1 && south[0].text === 'Route' && south[0].label === label('Route', 2)
      && await ev(() => document.querySelector('aside.details a.library-item')?.href === 'https://example.org/south'), south);
  } finally {
    Object.assign(stub, before);
    await page.send('Emulation.clearDeviceMetricsOverride');
    await open(`${base}/`); // Clear the search, focus, live deliveries and remembered Library count.
  }
}
