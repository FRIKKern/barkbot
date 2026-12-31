// Library's search under a filter (Details.tsx): when nothing of the chosen kind fits, but something else in the Library does,
// the empty line says so of that kind and offers it. With Pictures chosen, 'readme' fits only final README.md: the line reads
// No pictures match “readme” and Show 1 in All, and a real press on it chooses All, keeps the words in the field, lists that
// file and puts the focus on All. Controls: 'zzz' says No matches and offers nothing; 'beach' lists beach.png.
// The rows are those of library-kinds.mjs. Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryKinds).
import { createHash } from 'node:crypto';

export async function libraryElsewhere({ check, precondition, ev, open, base, until, stub, click, page, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('library elsewhere\n');
  const id = (s) => createHash('sha256').update(`library elsewhere ${s}`).digest('hex');
  const ref = (name, media_type, bytes) => ({ id: id(name), media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id(name)}`, name });
  const pictures = ['beach.png', 'sunset.png'];
  const files = ['final README.md', 'Café notes.txt'];
  for (const n of pictures) stub.pictures.set(`${session}/${id(n)}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  for (const n of files) stub.pictures.set(`${session}/${id(n)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'two pictures', attachments: pictures.map((n) => ref(n, 'image/png', PNG)) },
    { seq: 2, role: 'user', source_markdown: 'two files', attachments: files.map((n) => ref(n, 'text/plain', TXT)) },
    { seq: 3, role: 'assistant', source_markdown: 'See the [Guide](https://example.com/guide) and https://example.org/b.' },
  ];

  const look = () => ev(() => {
    const panel = document.querySelector('aside.details'), line = panel?.querySelector('.library-empty p'), button = line?.querySelector('button');
    const radios = [...(panel?.querySelectorAll('.tabpanel.library [role=radio]') ?? [])], on = document.activeElement;
    const r = button?.getBoundingClientRect(), box = line?.getBoundingClientRect();
    return {
      tab: panel?.querySelector('[role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      chosen: radios.find((x) => x.getAttribute('aria-checked') === 'true')?.textContent.trim() ?? null,
      names: [...(panel?.querySelectorAll('.library-items .library-name') ?? [])].map((n) => n.textContent),
      field: panel?.querySelector('.details-head input[aria-label="Search"]')?.value ?? null,
      says: line ? [...line.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('') : null,
      button: button?.textContent ?? null,
      at: r ? [r.x + r.width / 2, r.y + r.height / 2] : null,
      inside: r ? r.left >= box.left && r.right <= box.right : null,
      focus: radios.includes(on) ? on.textContent.trim() : on === document.body ? 'nowhere' : on?.getAttribute('aria-label') ?? on?.textContent.trim() ?? null,
    };
  });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});
  const choose = (label) => ev((l) => [...document.querySelectorAll('aside.details [role=radio]')].find((r) => r.textContent.trim() === l)?.click(), label);
  // The words in the field are chosen first, so what is typed takes their place.
  const search = async (text, ok) => {
    await ev(() => { const f = document.querySelector('aside.details .details-head input[aria-label="Search"]'); f?.focus(); f?.select(); });
    await page.send('Input.insertText', { text });
    await settle((l) => l.field === text && ok(l), `the search for ${text}`);
    return look();
  };

  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('.bubble[data-role="assistant"] .bubble-text'))), 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length === 6, 5000, 'the Library items').catch(() => {});
  await choose('Pictures');
  await settle((l) => l.chosen === 'Pictures' && l.names.length === 2, 'Pictures');
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Search"]')?.click());
  await settle((l) => l.field === '', 'the search field');
  const start = await look();
  precondition('the Library is open with Pictures chosen, its two pictures listed and an empty search field', start.tab === 'Library' && start.chosen === 'Pictures' && start.names.length === 2 && start.field === '', start);

  const beach = await search('beach', (l) => l.names.length === 1);
  check('control: beach under Pictures lists beach.png, with no empty line and no button', same(beach.names, ['beach.png']) && beach.says === null && beach.button === null, beach);
  // An empty line can come before the stored rows are known to be all here: then it says nothing yet, so its words are waited for.
  const zzz = await search('zzz', (l) => !!l.says);
  check('control: zzz under Pictures, which nothing in the Library fits, says No matches for “zzz” and offers nothing', zzz.names.length === 0 && zzz.says === 'No matches for “zzz”' && zzz.button === null, zzz);

  const readme = await search('readme', (l) => !!l.says);
  check('readme under Pictures, which only a file fits, says No pictures match “readme” and offers Show 1 in All, whole inside its line', readme.names.length === 0 && readme.chosen === 'Pictures' && readme.says === 'No pictures match “readme”' && readme.button === 'Show 1 in All' && readme.inside, readme);
  if (readme.at) await click(...readme.at);
  await settle((l) => l.chosen === 'All' && l.names.length > 0, 'All after Show');
  const shown = await look();
  check('a press on Show 1 in All chooses All, keeps readme in the field, lists final README.md alone, and puts the focus on All', shown.chosen === 'All' && shown.field === 'readme' && same(shown.names, ['final README.md']) && shown.says === null && shown.focus === 'All', shown);

  stub.rows = [];
}
