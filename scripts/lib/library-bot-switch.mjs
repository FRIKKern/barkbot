// Picking another bot opens its Library on All with no search (Details.tsx resets searching, query
// and kind on the active bot): on Ada, Files picked and "notes" searched, then Bea picked, whose
// conversation holds two pictures: All is checked, no search field is drawn, both pictures are listed.
// Before, the panel (not keyed per bot) kept Ada's filter and query, so Bea read No matches.
// Control: on Ada, the same filter and search, then Activity and back to Library, also resets.
// Run on the live page with two bots, `first` (Ada, its conversation `session`) and `second` (Bea,
// its conversation `session`), against the stand-in Barkpark (behaviour.mjs, beside draftKept).
import { createHash } from 'node:crypto';

export async function libraryBotSwitch({ check, precondition, ev, open, base, until, wait, click, type, stub, first, second }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('switch notes\n');
  const id = (s) => createHash('sha256').update(`library bot switch ${s}`).digest('hex');
  const [noteId, adaPicId, skyId, seaId] = ['notes.txt', 'ada.png', 'sky.png', 'sea.png'].map(id);
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  const ref = (session, aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  const put = (session, aid, bytes, media_type) => stub.pictures.set(`${session}/${aid}`, { data: bytes.toString('base64'), media_type });
  put(first.session, noteId, TXT, 'text/plain');
  put(first.session, adaPicId, PNG, 'image/png');
  put(second.session, skyId, PNG, 'image/png');
  put(second.session, seaId, PNG, 'image/png');
  stub.rowsBy.set(first.session, [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(first.session, noteId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(first.session, adaPicId, 'image/png', PNG, 'ada.png')] },
  ]);
  stub.rowsBy.set(second.session, [
    { seq: 1, role: 'user', source_markdown: 'the sky', attachments: [ref(second.session, skyId, 'image/png', PNG, 'sky.png')] },
    { seq: 2, role: 'user', source_markdown: 'the sea', attachments: [ref(second.session, seaId, 'image/png', PNG, 'sea.png')] },
  ]);

  const look = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    kind: document.querySelector('aside.details .library-kind[aria-checked=true]')?.textContent.trim() ?? null,
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent).sort(),
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
  }));
  const tab = (label) => ev((label) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === label)?.click(), label);
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  // Files picked and "notes" searched on Ada's Library: one item, notes.txt.
  const narrow = async () => {
    await ev(() => [...document.querySelectorAll('aside.details .library-kind')].find((b) => b.textContent.trim() === 'Files')?.click());
    await until(async () => (await look()).kind === 'Files', 3000, 'the Files filter').catch(() => {});
    await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
    await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
    await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.focus());
    await type('notes');
    await until(async () => { const l = await look(); return l.names.length === 1; }, 3000, 'the narrowed Library').catch(() => {});
    return look();
  };
  const narrowed = (l) => l.tab === 'Library' && l.kind === 'Files' && l.field && JSON.stringify(l.names) === JSON.stringify(['notes.txt']);

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await tab('Library');
  await until(async () => { const l = await look(); return l.tab === 'Library' && l.names.length === 2; }, 30000, `${first.name}'s Library`).catch(() => {});
  const start = await look();
  precondition(`${first.name}'s Library lists notes.txt and ada.png under All, with ${second.name}'s tile`, start.bot === first.id && start.kind === 'All' && JSON.stringify(start.names) === JSON.stringify(['ada.png', 'notes.txt']) && !!(await tileOf(second.name)), start);

  const onA = await narrow();
  const at = await tileOf(second.name);
  if (at) await click(...at);
  await until(async () => { const l = await look(); return l.bot === second.id && l.names.length === 2; }, 10000, `${second.name}'s Library`).catch(() => {});
  await wait(300);
  const onB = await look();
  check(`on ${first.name} pick Files and search notes, then pick ${second.name} with two pictures: All is checked, no search field, both pictures listed`,
    narrowed(onA) && onB.bot === second.id && onB.tab === 'Library' && onB.kind === 'All' && !onB.field && JSON.stringify(onB.names) === JSON.stringify(['sea.png', 'sky.png']), { onA, onB });

  // Control: the same on Ada, then Activity and back to Library.
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await tab('Library');
  await until(async () => (await look()).names.length === 2, 30000, `${first.name}'s Library`).catch(() => {});
  const again = await narrow();
  await tab('Activity');
  await until(async () => (await look()).tab === 'Activity', 3000, 'Activity').catch(() => {});
  await tab('Library');
  await until(async () => (await look()).names.length === 2, 3000, `${first.name}'s Library again`).catch(() => {});
  const back = await look();
  check('control: switching to Activity and back on the same bot also resets: All, no search field, both items',
    narrowed(again) && back.bot === first.id && back.kind === 'All' && !back.field && JSON.stringify(back.names) === JSON.stringify(['ada.png', 'notes.txt']), { again, back });

  if (keptA === undefined) stub.rowsBy.delete(first.session); else stub.rowsBy.set(first.session, keptA);
  if (keptB === undefined) stub.rowsBy.delete(second.session); else stub.rowsBy.set(second.session, keptB);
  for (const [s, p] of [[first.session, noteId], [first.session, adaPicId], [second.session, skyId], [second.session, seaId]]) stub.pictures.delete(`${s}/${p}`);
}
