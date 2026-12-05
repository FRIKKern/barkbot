// Another bot's Library starts fresh (Details.tsx, the effect on the active bot): on Ada, Files picked
// and 'notes' searched, then Bea picked, whose conversation holds two pictures: All is checked, there
// is no search field, and both pictures are listed. Before this the panel kept Ada's filter and query,
// so Bea's Library said No matches while it held items. Control: on Ada, Files and 'notes', then
// Activity and Library again also gives All with no search (leaving the tab drops them, as before).
// Read on the live page with two bots, `first` (Ada) and `second` (Bea), each with its conversation.
import { createHash } from 'node:crypto';

export async function libraryBotSwitch({ check, precondition, ev, open, base, until, wait, page, click, stub, first, second }) {
  const keptA = stub.rowsBy.get(first.session), keptB = stub.rowsBy.get(second.session);
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('library bot switch\n');
  const id = (s) => createHash('sha256').update(`library bot switch ${s}`).digest('hex');
  const ref = (session, name, media_type, bytes) => {
    stub.pictures.set(`${session}/${id(name)}`, { data: bytes.toString('base64'), media_type });
    return { id: id(name), media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id(name)}`, name };
  };
  stub.rowsBy.set(first.session, [
    { seq: 1, role: 'user', source_markdown: 'a picture and a file', attachments: [ref(first.session, 'cat.png', 'image/png', PNG), ref(first.session, 'notes.txt', 'text/plain', TXT)] },
    { seq: 2, role: 'assistant', source_markdown: 'Got them.' },
  ]);
  const pictures = ['beach.png', 'sunset.png'];
  stub.rowsBy.set(second.session, [
    { seq: 1, role: 'user', source_markdown: 'two pictures', attachments: pictures.map((n) => ref(second.session, n, 'image/png', PNG)) },
    { seq: 2, role: 'assistant', source_markdown: 'Nice ones.' },
  ]);

  const look = () => ev(() => {
    const radios = [...document.querySelectorAll('aside.details .tabpanel.library [role=radiogroup] [role=radio]')];
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      chosen: radios.find((r) => r.getAttribute('aria-checked') === 'true')?.textContent.trim() ?? null,
      field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    };
  });
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const tab = (name) => ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim().startsWith(n))?.click(), name);
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  // Files chosen and 'notes' typed in Library's search, on the bot on show.
  const narrow = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=radio]')].find((r) => r.textContent.trim() === 'Files')?.click());
    await until(async () => (await look()).chosen === 'Files', 3000, 'Files').catch(() => {});
    await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
    await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
    await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.focus());
    await page.send('Input.insertText', { text: 'notes' });
    await wait(300);
    return look();
  };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => !!(await tileOf(second.name)) && !!(await ev(() => document.querySelector('.transcript')?.textContent.includes('Got them.'))), 15000, `${first.name}'s rows`).catch(() => {});
  await tab('Library');
  await until(async () => (await look()).names.length === 2, 5000, `${first.name}'s Library`).catch(() => {});
  const a = await narrow();
  precondition(`${first.name}'s Library under Files with 'notes' searched lists notes.txt alone, and ${second.name}'s tile is there`, a.tab?.startsWith('Library') && a.chosen === 'Files' && a.field && JSON.stringify(a.names) === JSON.stringify(['notes.txt']) && !!(await tileOf(second.name)), a);

  const at = await tileOf(second.name);
  if (at) await click(...at);
  await until(async () => { const s = await look(); return s.bot === second.id && s.names.length === 2; }, 8000, `${second.name}'s Library`).catch(() => {});
  await wait(300);
  const b = await look();
  check(`${second.name} picked: Library starts on All with no search field and lists both pictures (not ${first.name}'s Files and 'notes')`,
    b.bot === second.id && b.tab?.startsWith('Library') && b.chosen === 'All' && !b.field && same(b.names, pictures), b);

  // Control: on Ada, leaving the tab and coming back drops the filter and the query too.
  const back = await tileOf(first.name);
  if (back) await click(...back);
  await until(async () => { const s = await look(); return s.bot === first.id && s.names.length === 2; }, 8000, `${first.name}'s Library`).catch(() => {});
  const again = await narrow();
  await tab('Activity');
  await wait(200);
  await tab('Library');
  await until(async () => (await look()).names.length === 2, 3000, `${first.name}'s Library`).catch(() => {});
  const c = await look();
  check(`control: on ${first.name}, Files and 'notes', then Activity and Library again: All, no search field, both items`,
    again.chosen === 'Files' && again.field && again.names.length === 1 && c.bot === first.id && c.chosen === 'All' && !c.field && same(c.names, ['cat.png', 'notes.txt']), { again, c });

  stub.rowsBy.set(first.session, keptA);
  stub.rowsBy.set(second.session, keptB);
}
