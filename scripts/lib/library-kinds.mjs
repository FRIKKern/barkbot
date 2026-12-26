// Library's filter row (Details.tsx KindFilter): All, Pictures, Files and Links narrow the list by
// kind; it is one Tab stop, and Left and Right move to the next one and choose it. Library's search
// keeps an item when every word of the query is in its name, in any order, case and accents aside
// (the match Connect apps' search uses): 'final readme' finds final README.md, 'cafe' Café notes.txt.
// Control: All lists every item, and the number in the tab's name, which only a screen reader hears, stays the
// whole Library's (pictures and files, libraryCount.ts) whatever the filter.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryLinks).
import { createHash } from 'node:crypto';

export async function libraryKinds({ check, precondition, ev, open, base, until, stub, click, key, page, session }) {
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('library kinds\n');
  const id = (s) => createHash('sha256').update(`library kinds ${s}`).digest('hex');
  const ref = (name, media_type, bytes) => ({ id: id(name), media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id(name)}`, name });
  const pictures = ['beach.png', 'sunset.png'];
  const files = ['final README.md', 'Café notes.txt'];
  for (const n of pictures) stub.pictures.set(`${session}/${id(n)}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  for (const n of files) stub.pictures.set(`${session}/${id(n)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  const links = ['Guide', 'example.org/b'];
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'two pictures', attachments: pictures.map((n) => ref(n, 'image/png', PNG)) },
    { seq: 2, role: 'user', source_markdown: 'two files', attachments: files.map((n) => ref(n, 'text/plain', TXT)) },
    { seq: 3, role: 'assistant', source_markdown: 'See the [Guide](https://example.com/guide) and https://example.org/b.' },
  ];

  const look = () => ev(() => {
    const radios = [...document.querySelectorAll('aside.details .tabpanel.library [role=radiogroup] [role=radio]')];
    const lib = [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library');
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      kinds: radios.map((r) => r.textContent.trim()),
      chosen: radios.find((r) => r.getAttribute('aria-checked') === 'true')?.textContent.trim() ?? null,
      stops: radios.filter((r) => r.tabIndex === 0).length,
      focus: radios.includes(document.activeElement) ? document.activeElement.textContent.trim() : null,
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
      count: /^Library, (\d+) items?/.exec(lib?.getAttribute('aria-label') ?? '')?.[1] ?? null, // said, not drawn
      text: lib?.textContent.trim() ?? null,
    };
  });
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const choose = (label) => ev((l) => [...document.querySelectorAll('aside.details [role=radio]')].find((r) => r.textContent.trim() === l)?.click(), label);
  const press = async (k) => { await key(k); await wait(150); return look(); };

  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'))), 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length === 6, 5000, 'the Library items').catch(() => {});
  const all = await look();
  precondition('the stored rows are on the page with the Library open', all.tab === 'Library', all);
  check('the Library shows one filter row, All, Pictures, Files, Links, with All chosen and one Tab stop', JSON.stringify(all.kinds) === JSON.stringify(['All', 'Pictures', 'Files', 'Links']) && all.chosen === 'All' && all.stops === 1, all);
  check('control: All lists all 6 (2 pictures, 2 files, 2 links) and the tab reads Library, its name saying 4 (pictures and files)', same(all.names, [...pictures, ...files, ...links]) && all.text === 'Library' && all.count === '4', all);

  await choose('Pictures');
  await until(async () => (await look()).chosen === 'Pictures', 3000, 'Pictures').catch(() => {});
  const pics = await look();
  check('Pictures shows exactly the 2 pictures, and the tab\'s name still says 4 (control: 6 under All)', all.names.length === 6 && same(pics.names, pictures) && pics.count === '4', pics);

  await ev(() => [...document.querySelectorAll('aside.details [role=radio]')].find((r) => r.textContent.trim() === 'Pictures')?.focus());
  const right1 = await press('ArrowRight');
  const right2 = await press('ArrowRight');
  check('Right from Pictures moves to Files and lists the 2 files, Right again to Links and lists the 2 links, the focus following', right1.chosen === 'Files' && right1.focus === 'Files' && same(right1.names, files) && right2.chosen === 'Links' && right2.focus === 'Links' && same(right2.names, links) && right2.stops === 1, { right1, right2 });
  const home = await press('Home');
  check('Home goes back to All, which lists all 6 again', home.chosen === 'All' && home.focus === 'All' && home.names.length === 6, home);

  const search = await ev(() => { const r = document.querySelector('aside.details .details-head button[aria-label="Search"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (search) await click(...search);
  await until(async () => (await ev(() => !!document.querySelector('aside.details .details-head input[aria-label="Search"]'))), 3000, 'the search field').catch(() => {});
  await type('readme final');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const words = await look();
  check('Library search for readme final, words out of order and in other case, finds final README.md alone', JSON.stringify(words.names) === JSON.stringify(['final README.md']), words);
  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.select());
  await type('cafe');
  await until(async () => (await look()).names.length === 1 && (await look()).names[0] !== 'final README.md', 3000, 'the filter').catch(() => {});
  const accent = await look();
  check('Library search for cafe finds Café notes.txt, accents aside', JSON.stringify(accent.names) === JSON.stringify(['Café notes.txt']), accent);
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Close search"]')?.click());

  stub.rows = [];
}
