// Library's arrows (Details.tsx listKey): with the focus in Library's search field, Down moves it to
// the first match; Up and Down walk the items, and Up from the first goes back to the field, its words
// kept. Enter on an item opens it as a press does. Without a search, Up and Down walk the whole list.
// Control: before the first Down the focus is in the field, and Up from the first item with no field
// open stays on it.
// Then a place in a long list, in a window of 720 with Search open: it holds as a download starts and ends, and as Search is
// closed and opened under the line of what was not downloaded. There the list and the panel take turns to scroll (library.css), and the list jumped to its top each time.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryItems).
import { createHash } from 'node:crypto';

export async function libraryArrows({ check, precondition, ev, open, base, until, stub, click, key, page, session }) {
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const TXT = Buffer.from('library arrows\n');
  const names = ['notes-one.txt', 'plan.txt', 'notes-two.txt'];
  const ids = names.map((n) => createHash('sha256').update(`library arrows ${n}`).digest('hex'));
  for (const i of ids) stub.pictures.set(`${session}/${i}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  // Oldest first, so the Library (newest first) reads notes-two.txt, plan.txt, notes-one.txt.
  stub.rows = names.map((name, n) => ({ seq: n + 1, role: 'user', source_markdown: `file ${n + 1}`, attachments: [{ id: ids[n], media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${ids[n]}`, name }] }));

  const look = () => ev(() => {
    const f = document.activeElement;
    const input = document.querySelector('aside.details .details-head input[aria-label="Search"]');
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
      field: input ? input.value : null,
      focus: f === input ? 'field' : f?.classList.contains('library-item') ? f.querySelector('.library-name')?.textContent ?? null : f && f !== document.body ? f.tagName.toLowerCase() : null,
    };
  });
  const mid = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const press = async (k) => { await key(k); await wait(150); return look(); };

  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length === 3, 5000, 'the Library items').catch(() => {});
  const listed = await look();
  precondition('three stored files are listed in the Library, newest first', listed.tab === 'Library' && JSON.stringify(listed.names) === JSON.stringify(['notes-two.txt', 'plan.txt', 'notes-one.txt']), listed);

  const search = await mid('aside.details .details-head button[aria-label="Search"]');
  if (search) await click(...search);
  await until(async () => (await look()).field !== null, 3000, 'the search field').catch(() => {});
  await type('note');
  await until(async () => (await look()).names.length === 2, 3000, 'the filter').catch(() => {});
  const typed = await look();
  precondition('note typed in Library search leaves notes-two.txt and notes-one.txt, the focus in the field', typed.field === 'note' && typed.focus === 'field' && JSON.stringify(typed.names) === JSON.stringify(['notes-two.txt', 'notes-one.txt']), typed);

  const down1 = await press('ArrowDown');
  const down2 = await press('ArrowDown');
  const down3 = await press('ArrowDown');
  const up1 = await press('ArrowUp');
  const up2 = await press('ArrowUp');
  check('with three stored files and note typed in Library search, Down focuses the first match, Down the second, Up twice brings the focus back to the field holding note (control: the focus was in the field)',
    typed.focus === 'field' && down1.focus === 'notes-two.txt' && down2.focus === 'notes-one.txt' && up1.focus === 'notes-two.txt' && up2.focus === 'field' && up2.field === 'note', { down1, down2, up1, up2 });
  check('Down on the last match stays on it', down3.focus === 'notes-one.txt', down3);

  // Enter on an item opens it, as a press does.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await press('ArrowDown');
  await press('Enter');
  const opened = await ev(() => window.__opened);
  check('Enter on the item reached by Down opens it at our route by its name', opened.length === 1 && opened[0][0] === `/api/chat/${session}/attachments/${ids[2]}?name=notes-two.txt`, { opened });

  // Without a search: Up and Down walk the whole list; Up from the first stays.
  const closeSearch = await mid('aside.details .details-head button[aria-label="Close search"]');
  if (closeSearch) await click(...closeSearch);
  await until(async () => (await look()).names.length === 3, 3000, 'the full list').catch(() => {});
  await ev(() => document.querySelector('aside.details .library-item')?.focus());
  const first = await look();
  const walk1 = await press('ArrowDown');
  const walk2 = await press('ArrowDown');
  const back = await press('ArrowUp');
  const top1 = await press('ArrowUp');
  const top2 = await press('ArrowUp');
  check('without a search, Down from the first item walks to plan.txt then notes-one.txt, Up walks back, and Up from the first stays on it (control: the focus started on notes-two.txt, no field open)',
    first.focus === 'notes-two.txt' && first.field === null && walk1.focus === 'plan.txt' && walk2.focus === 'notes-one.txt' && back.focus === 'plan.txt' && top1.focus === 'notes-two.txt' && top2.focus === 'notes-two.txt', { first, walk1, walk2, back, top1, top2 });

  // The place in a long list. Forty files in one message, the attachments held by the page until they are let go.
  const many = Array.from({ length: 40 }, (_, n) => `leaf-${String(n + 1).padStart(2, '0')}.txt`), hash = (n) => createHash('sha256').update(`library place ${n}`).digest('hex');
  for (const n of many) stub.pictures.set(`${session}/${hash(n)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'forty leaves', attachments: many.map((name) => ({ id: hash(name), media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${hash(name)}`, name })) }];
  // Who scrolls, how far down, and the rows that can be seen (their middles in the list's sight, clear of the tabs), with where each stands.
  const place = () => ev(() => {
    const list = document.querySelector('aside.details .library-items'), body = document.querySelector('aside.details .details-body');
    if (!list || !body) return null;
    const own = getComputedStyle(list).overflowY !== 'visible', box = own ? list : body, b = box.getBoundingClientRect(), top = Math.max(b.top, document.querySelector('aside.details .tabs-row').getBoundingClientRect().bottom);
    const rows = [...list.children].map((li) => { const r = li.getBoundingClientRect(); return { name: li.querySelector('.library-name').textContent, y: r.top, mid: (r.top + r.bottom) / 2 }; }).filter((r) => r.mid > top && r.mid < b.bottom);
    return { own, scrolled: box.scrollTop, over: box.scrollHeight - box.clientHeight, first: rows[0]?.name ?? null, y: rows[0] ? Math.round(rows[0].y - top) : null, seen: rows.map((r) => r.name),
      line: document.querySelector('aside.details :is(.library-getting, .library-note)')?.textContent ?? null, field: !!document.querySelector('aside.details .lib-search-field'), all: list.children.length,
      focus: document.activeElement?.closest('.library-items > li')?.querySelector('.library-name')?.textContent ?? null };
  });
  const to = async (y) => { await ev((y) => { const list = document.querySelector('aside.details .library-items'); (getComputedStyle(list).overflowY === 'visible' ? document.querySelector('aside.details .details-body') : list).scrollTop = y; }, y); await wait(60); return place(); };
  const field = async (on) => { await ev((on) => document.querySelector(`aside.details button[aria-label="${on ? 'Search' : 'Close search'}"]`)?.click(), on); await until(async () => (await place())?.field === on, 3000, 'the search field').catch(() => {}); await wait(60); return place(); };
  const download = () => ev(() => document.querySelector('aside.details button[aria-label="Download all"]')?.click());
  const letGo = async (bad) => { await ev((bad) => { window.__bad = bad; window.__open(); }, bad); await until(async () => !/^Getting/.test((await place())?.line ?? ''), 15000, 'the download to end').catch(() => {}); await wait(60); return place(); };
  const holdAll = () => ev(() => {
    window.__real ??= window.fetch;
    const gate = new Promise((ok) => { window.__open = ok; });
    window.fetch = (input, init) => {
      const url = String(input?.url ?? input);
      return url.includes('/attachments/') ? gate.then(() => (window.__bad && url.includes(window.__bad) ? new Response(null, { status: 503 }) : new Response('leaf'))) : window.__real(input, init);
    };
    HTMLAnchorElement.prototype.click = function () {};
  });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 760, deviceScaleFactor: 0, mobile: false });
    await open(`${base}/`);
    await ev(() => document.querySelector('.bot-pill[aria-expanded="false"]')?.click());
    await until(() => ev(() => !document.querySelector('aside.details')?.inert), 5000, 'the panel').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await place())?.all === 40, 15000, 'the forty files').catch(() => {});
    await holdAll();
    // It starts with nothing scrolled, Search is opened over it, and the list is scrolled then.
    await download();
    await until(async () => /^Getting/.test((await place())?.line ?? ''), 3000, 'Getting').catch(() => {});
    const opened1 = await field(true), going = await to(700), done = await letGo('');
    precondition('720 wide, Search open while a download works: the panel scrolls and not the list, which is far down; as it ends the list scrolls in itself again', !!opened1 && !!going && !!done && !opened1.own && opened1.scrolled === 0 && !going.own && going.scrolled === 700 && going.seen.length >= 10 && going.first !== many.at(-1) && done.own && done.line === null && done.over > 700, { opened1, going, done });
    check('the download ends: the row that stood first in sight stands first still (the list was at its top before)', done.first === going.first && done.scrolled > 300 && Math.abs(done.y) <= 1, { going, done });
    // One file fails: its line stays, under Search opened and closed.
    await holdAll(); await field(false);
    const lower = await to(500);
    await download(); await field(true);
    const over = await place();
    const failed = await letGo(hash('leaf-07.txt'));
    const closed = await field(false), again = await field(true);
    precondition('a line of what was not downloaded stands over the list, which scrolls in itself with Search closed and not with it open', lower.own && lower.scrolled === 500 && !over.own && !failed.own && /leaf-07/.test(failed.line ?? '') && closed.own && closed.line === failed.line && !again.own, { lower, over, failed, closed, again });
    check('Search opened over a download keeps the row that stood first in sight in sight, and so do Search closed and opened again under the line of what is missing',
      over.seen.includes(lower.first) && over.scrolled > 0 && closed.first === failed.first && closed.scrolled > 0 && again.seen.includes(closed.first) && again.scrolled > 0, { lower, over, failed, closed, again });
    // The keyboard on a row low in the panel: as the panel gives the scroll back the list is lower down and shorter.
    await field(false); await holdAll(); await download(); await field(true); await to(400);
    const on = await ev(() => { const foot = document.querySelector('aside.details .details-body').getBoundingClientRect().bottom, all = [...document.querySelectorAll('aside.details .library-items > li')].filter((li) => li.getBoundingClientRect().bottom < foot); all.at(-1).querySelector('.library-item').focus({ preventScroll: true }); return all.at(-1).querySelector('.library-name').textContent; });
    const low = await place(), kept = await letGo('');
    check('the row with the keyboard, the lowest whole one in sight, is in sight as the download ends, and still has it', low.focus === on && low.seen.includes(on) && !low.own && kept.own && kept.focus === on && kept.seen.includes(on), { on, low, kept });
    // Control: with nothing scrolled nothing moves.
    await field(false); await to(0); await holdAll(); await download(); await ev(() => document.activeElement?.blur());
    const top1 = await field(true), top2 = await letGo('');
    check('control: a list at its top stays there', top1.scrolled === 0 && top2.scrolled === 0 && top1.first === many.at(-1) && top2.first === many.at(-1), { top1, top2 });
  } finally {
    await ev(() => { if (window.__real) window.fetch = window.__real; }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    for (const n of many) stub.pictures.delete(`${session}/${hash(n)}`);
  }

  stub.rows = [];
  for (const i of ids) stub.pictures.delete(`${session}/${i}`);
}
