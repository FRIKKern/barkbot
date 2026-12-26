// Library lists the open conversation's pictures and files, newest first, by name; Search narrows
// them, and with none left it reads No matches for “<query>”. A press on a picture opens our viewer
// at it; a press on a file opens it at our route as its card does.
// Before each name stands a mark of 16 by 20, the size of 1.11.1's grey sheet: a picture is its own mark, filling it, a
// file has a sheet. The name begins 10 after it.
// Control: an empty conversation shows the empty line, once no stored row has come for a second (stored-known.ts).
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the picture viewer).
import { createHash } from 'node:crypto';

export async function libraryItems({ check, precondition, ev, open, base, until, stub, click, page, session }) {
  // Typed into what has the focus (the caller's own type may focus the composer first).
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('library note\n');
  const id = (s) => createHash('sha256').update(`library ${s}`).digest('hex');
  const [fileId, firstId, secondId] = ['notes.txt', 'first.png', 'second.png'].map(id);
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  for (const p of [firstId, secondId]) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
    viewer: document.querySelector('[role=dialog].viewer #viewer-name')?.textContent ?? null,
  }));
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };

  // Control: no stored rows, the Library says its empty line.
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).empty !== null, 3000, 'the empty line').catch(() => {});
  const bare = await look();
  check('control: an empty conversation\'s Library lists nothing and shows its empty line', bare.tab === 'Library' && bare.names.length === 0 && bare.empty === 'Pages, files, and apps this Bot makes show up here', bare);

  // A file, then a picture, then another: newest first is second.png, first.png, notes.txt.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
    { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).names.length === 3, 5000, 'the Library items').catch(() => {});
  const listed = await look();
  precondition('the stored rows are on the page with the Library open', listed.tab === 'Library', listed);
  check('stored rows with a file and two pictures: Library lists three names newest first (second.png, first.png, notes.txt), no empty line', JSON.stringify(listed.names) === JSON.stringify(['second.png', 'first.png', 'notes.txt']) && listed.empty === null, listed);

  // The marks: their size, what is in them, and where the name begins, from the row's own left side (8 in, 16 wide, 10 more).
  await until(() => ev(() => [...document.querySelectorAll('aside.details .library-thumb img')].every((i) => i.complete && i.naturalWidth > 0)), 5000, 'the pictures').catch(() => {});
  const marks = await ev(() => [...document.querySelectorAll('aside.details .library-item')].map((row) => {
    const r = row.getBoundingClientRect(), m = row.querySelector('.library-thumb'), b = m.getBoundingClientRect(), img = m.querySelector('img'), i = img?.getBoundingClientRect(), s = m.querySelector('svg')?.getBoundingClientRect();
    return { name: row.querySelector('.library-name').textContent, size: [b.width, b.height], left: Math.round(b.left - r.left), middle: Math.abs(b.top + b.bottom - r.top - r.bottom) / 2, words: Math.round(row.querySelector('.library-name').getBoundingClientRect().left - r.left),
      picture: img ? { size: [i.width, i.height], drawn: img.naturalWidth > 0, fit: getComputedStyle(img).objectFit } : null, sheet: s ? s.left >= b.left - 0.5 && s.right <= b.right + 0.5 && s.top >= b.top && s.bottom <= b.bottom : null };
  }));
  check('before each name stands a mark of 16 by 20, 8 in and in the row\'s middle, the name 10 after it: a picture is its own mark and fills it, not stretched, a file has its sheet, whole', marks.length === 3 && marks.every((m) => m.size.join() === '16,20' && m.left === 8 && m.middle <= 0.5 && m.words === 34)
    && marks.slice(0, 2).every((m) => m.picture?.drawn && m.picture.size.join() === '16,20' && m.picture.fit === 'cover') && marks[2].picture === null && marks[2].sheet === true, marks);

  const mid = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const search = await mid('aside.details .details-head button[aria-label="Search"]');
  if (search) await click(...search);
  await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
  await type('notes');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const narrowed = await look();
  check('Search for the file leaves one: notes.txt (control: three before)', listed.names.length === 3 && JSON.stringify(narrowed.names) === JSON.stringify(['notes.txt']), narrowed);

  // A press on the file opens it at our route by its name, in a new tab with no opener.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const file = await mid('aside.details .library-item');
  if (file) await click(...file);
  const opened = await ev(() => window.__opened);
  check('a press on the file opens it at our route by its name, as its card does', opened.length === 1 && opened[0][0] === `/api/chat/${session}/attachments/${fileId}?name=notes.txt` && opened[0][1] === '_blank' && opened[0][2] === 'noopener,noreferrer', { opened });

  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.focus());
  await type('zzqx');
  await until(async () => (await look()).names.length === 0, 3000, 'no match').catch(() => {});
  const none = await look();
  check('a query no item fits lists none and reads No matches for “noteszzqx”', none.names.length === 0 && none.empty === 'No matches for “noteszzqx”', none);

  // Close search: all three back; a press on first.png opens our viewer at it.
  const closeSearch = await mid('aside.details .details-head button[aria-label="Close search"]');
  if (closeSearch) await click(...closeSearch);
  await until(async () => (await look()).names.length === 3, 3000, 'the full list').catch(() => {});
  const picture = await ev(() => { const b = [...document.querySelectorAll('aside.details .library-item')].find((x) => x.textContent.includes('first.png')); const r = b?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (picture) await click(...picture);
  await until(async () => (await look()).viewer !== null, 3000, 'the viewer').catch(() => {});
  const viewed = await look();
  check('a press on a picture in the Library opens our viewer at it (its name in the bar)', /first\.png/.test(viewed.viewer ?? ''), viewed);
  await ev(() => document.querySelector('[role=dialog].viewer button[aria-label="Back to chat"]')?.click());

  stub.rows = [];
  for (const p of [fileId, firstId, secondId]) stub.pictures.delete(`${session}/${p}`);
}
