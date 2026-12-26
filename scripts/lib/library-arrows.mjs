// Library's arrows (Details.tsx listKey): with the focus in Library's search field, Down moves it to
// the first match; Up and Down walk the items, and Up from the first goes back to the field, its words
// kept. Enter on an item opens it as a press does. Without a search, Up and Down walk the whole list,
// and Up from the first goes to the field there too, which is always there (1.11.1, film-libtab).
// Control: before the first Down the focus is in the field, and Down on the last item stays on it.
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
    const input = document.querySelector('aside.details .library-find input[aria-label="Search"]');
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

  const search = await mid('aside.details .library-find input[aria-label="Search"]');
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

  // Without a search: Up and Down walk the whole list; Up from the first goes to the field, and Up there stays in it.
  const closeSearch = await mid('aside.details .library-find button[aria-label="Clear search"]');
  if (closeSearch) await click(...closeSearch);
  await until(async () => (await look()).names.length === 3, 3000, 'the full list').catch(() => {});
  await ev(() => document.querySelector('aside.details .library-item')?.focus());
  const first = await look();
  const walk1 = await press('ArrowDown');
  const walk2 = await press('ArrowDown');
  const back = await press('ArrowUp');
  const top1 = await press('ArrowUp');
  const top2 = await press('ArrowUp');
  const top3 = await press('ArrowUp');
  check('without a search, Down from the first item walks to plan.txt then notes-one.txt, Up walks back, and Up from the first goes to the empty field and stays there (control: the focus started on notes-two.txt, the field empty)',
    first.focus === 'notes-two.txt' && first.field === '' && walk1.focus === 'plan.txt' && walk2.focus === 'notes-one.txt' && back.focus === 'plan.txt' && top1.focus === 'notes-two.txt' && top2.focus === 'field' && top3.focus === 'field' && top3.field === '', { first, walk1, walk2, back, top1, top2, top3 });

  stub.rows = [];
  for (const i of ids) stub.pictures.delete(`${session}/${i}`);
}
