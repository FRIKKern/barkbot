// Library's Download all saves the conversation's pictures and files as one '<bot> files.zip'
// (Details.tsx downloadAll, chat/zip.ts): a conversation with two pictures and a text file yields a
// zip whose central directory names those three, newest first, with the text file's bytes intact.
// With a fourth file the stand-in no longer holds, a line names it as unavailable and the zip
// still holds the other three, plus a MISSING.txt that names it. The download is caught in the page: each <a download> click is
// recorded with its name and the bytes of the Blob behind it, and goes no further.
// Twelve pictures: the page counts its item fetches in flight, and the most at once is 4 or fewer,
// while the zip still names all twelve. Three items whose route says 100 MB each: past Download all's
// 256 MiB cap, the line says the Library is too large, why, and how to download fewer, and nothing is
// saved (a body read past the cap is covered with real chunked bodies in library-download.test.mjs).
// Control: an empty Library shows no Download all.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryItems).
import { createHash } from 'node:crypto';

const TOO_LARGE = 'Too large to save as one ZIP: Download all builds the ZIP in this tab’s memory, so it stops at 256 MiB of files. Show only Pictures or Files to download fewer at once, or open files one by one.';

// The entries a zip's central directory names, with each one's bytes read from its local header.
export function readZip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) return null;
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) return null;
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const skip = nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString('utf8');
    const local = buf.readUInt32LE(at + 42);
    const data = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    entries.push({ name, bytes: buf.subarray(data, data + size) });
    at += 46 + skip;
  }
  return entries;
}

export async function libraryZip({ check, precondition, ev, open, base, until, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('zip note, kept byte for byte\n');
  const id = (s) => createHash('sha256').update(`library zip ${s}`).digest('hex');
  const [fileId, firstId, secondId, goneId] = ['notes.txt', 'first.png', 'second.png', 'gone.txt'].map(id);
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  for (const p of [firstId, secondId]) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.pictures.delete(`${session}/${goneId}`);
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  const rows = [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
    { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
  ];

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    button: !!document.querySelector('aside.details .details-head button[aria-label="Download all"]'),
    note: document.querySelector('aside.details .library-note')?.textContent ?? null,
    bot: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    saved: (window.__saved ?? []).map((s) => ({ name: s.name, b64: s.b64 })),
  }));
  const toLibrary = async (n) => {
    await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => { const l = await look(); return l.tab === 'Library' && l.names.length === n; }, 30000, 'the Library items').catch(() => {});
  };
  const catchDownloads = () => ev(() => {
    window.__saved = [];
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return;
      const got = { name: this.download, b64: null };
      window.__saved.push(got);
      fetch(this.href).then((r) => r.arrayBuffer()).then((b) => {
        let s = '';
        for (const c of new Uint8Array(b)) s += String.fromCharCode(c);
        got.b64 = btoa(s);
      }, () => {});
    };
  });
  const downloadAll = async () => {
    await catchDownloads();
    await ev(() => document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.click());
    await until(async () => (await look()).saved[0]?.b64 != null, 10000, 'the saved zip').catch(() => {});
    const l = await look();
    const entries = l.saved[0]?.b64 ? readZip(Buffer.from(l.saved[0].b64, 'base64')) : null;
    return { ...l, entries };
  };
  const safe = (bot) => (bot ?? '').replace(/[/\\:]/g, '-');

  // Control: no stored rows, the Library is empty and has no Download all.
  stub.rows = [];
  await open(`${base}/`);
  await toLibrary(0);
  const bare = await look();
  check('control: an empty Library shows no Download all', bare.tab === 'Library' && bare.names.length === 0 && !bare.button, bare);

  stub.rows = rows;
  await open(`${base}/`);
  await toLibrary(3);
  const listed = await look();
  precondition('the stored rows with two pictures and a text file are in the Library', listed.names.length === 3, listed);
  const done = await downloadAll();
  const names = (done.entries ?? []).map((e) => e.name);
  const note = done.entries?.find((e) => e.name === 'notes.txt');
  check("two pictures and a text file: Download all saves one '<bot> files.zip' whose central directory names second.png, first.png and notes.txt, the text file's bytes intact, and no could-not-fetch line",
    listed.button && done.saved.length === 1 && !!done.bot && done.saved[0].name === `${safe(done.bot)} files.zip`
      && JSON.stringify(names) === JSON.stringify(['second.png', 'first.png', 'notes.txt'])
      && !!note && Buffer.compare(note.bytes, TXT) === 0 && done.note === null,
    { saved: done.saved.map((s) => s.name), bot: done.bot, names, note: done.note });

  // A fourth file the stand-in does not hold (its route answers 404): the line says so, the rest are kept.
  stub.rows = [...rows, { seq: 4, role: 'user', source_markdown: 'a lost file', attachments: [ref(goneId, 'text/plain', TXT, 'gone.txt')] }];
  await open(`${base}/`);
  await toLibrary(4);
  const part = await downloadAll();
  const kept = (part.entries ?? []).map((e) => e.name);
  const report = part.entries?.find((e) => e.name === 'MISSING.txt')?.bytes.toString() ?? '';
  check('a fourth file the route answers 404 for: Download all names the missing file without asking for a retry, and the zip holds the other three and a MISSING.txt naming it',
    part.note === 'Download started for 3 of 4 files. “gone.txt” is no longer available. See MISSING.txt in the ZIP for details.' && part.saved.length === 1
      && JSON.stringify(kept) === JSON.stringify(['second.png', 'first.png', 'notes.txt', 'MISSING.txt']) && /"gone\.txt".*no longer available/.test(report),
    { note: part.note, kept, report });

  // a browser that cannot encode WebP can return PNG when shrinking map.webp.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'map', attachments: [ref(firstId, 'image/png', PNG, 'map.webp')] }];
  await open(`${base}/`);
  await toLibrary(1);
  const map = await downloadAll();
  check('a picture sent as map.webp and stored as PNG still reads map.webp in Library and saves with the PNG extension',
    map.names.length === 1 && map.names[0] === 'map.webp' && map.entries?.length === 1
      && map.entries[0].name === 'map.webp.png' && map.entries[0].bytes.equals(PNG),
    { shown: map.names, saved: map.entries?.map((e) => e.name) });

  // One stored message. The second note comes first in the Library, so it gets the unsuffixed name.
  const jpeg = await ev(() => document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]);
  const JPG = Buffer.from(jpeg, 'base64'), other = Buffer.from('second note\n');
  const jpegId = id('nameless jpeg'), otherId = id('second note');
  stub.pictures.set(`${session}/${jpegId}`, { data: jpeg, media_type: 'image/jpeg' });
  stub.pictures.set(`${session}/${otherId}`, { data: other.toString('base64'), media_type: 'text/plain' });
  const pair = async (second) => {
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'picture and two notes', attachments: [
      ref(jpegId, 'image/jpeg', JPG), ref(fileId, 'text/plain', TXT, 'note.txt'), ref(second, 'text/plain', other, 'note.txt'),
    ] }];
    await open(`${base}/`);
    await toLibrary(3);
    const shown = await look();
    precondition('the picture and two notes are listed for Download all', shown.button && shown.names.length === 3, shown);
    const labels = await ev(() => ({
      open: [...document.querySelectorAll('.library-item')].map((b) => b.getAttribute('aria-label')?.split(',')[0]),
      cards: [...document.querySelectorAll('.turn-attached .file-card')].map((c) => [c.getAttribute('aria-label'), c.querySelector('.file-name')?.textContent.replace(/\u00a0/g, ' ').trim()]),
    }));
    check('the Library and Open labels keep image and the numbered notes, and the cards keep their own order',
      JSON.stringify(shown.names) === JSON.stringify(['note.txt (2)', 'note.txt (1)', 'image'])
        && JSON.stringify(labels.open) === JSON.stringify(shown.names.map((name) => `Open ${name}`))
        && JSON.stringify(labels.cards) === JSON.stringify([['Open note.txt (1)', 'note.txt (1)'], ['Open note.txt (2)', 'note.txt (2)']]),
      { names: shown.names, labels });
    return downloadAll();
  };
  const both = await pair(otherId);
  const bothNames = both.entries?.map((e) => e.name);
  check('the ZIP keeps both note bodies in Library order, numbers before the extension and saves the nameless JPEG as image.jpg',
    both.saved.length === 1 && both.note === null && JSON.stringify(bothNames) === JSON.stringify(['note.txt', 'note (2).txt', 'image.jpg'])
      && both.entries[0].bytes.equals(other) && both.entries[1].bytes.equals(TXT) && both.entries[2].bytes.equals(JPG),
    { names: bothNames, note: both.note });
  const one = await pair(goneId);
  const oneNames = one.entries?.map((e) => e.name), missing = one.entries?.at(-1)?.bytes.toString();
  check('when only note.txt (2) is missing both reports name it, and the remaining note keeps note.txt',
    one.saved.length === 1 && one.note === 'Download started for 2 of 3 files. “note.txt (2)” is no longer available. See MISSING.txt in the ZIP for details.'
      && JSON.stringify(oneNames) === JSON.stringify(['note.txt', 'image.jpg', 'MISSING.txt'])
      && one.entries[0].bytes.equals(TXT) && one.entries[1].bytes.equals(JPG) && /"note\.txt \(2\)".*no longer available/.test(missing),
    { names: oneNames, note: one.note, missing });

  // Separate messages keep their own labels. Only the position tells which copy is missing.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'older plan', attachments: [ref(fileId, 'text/plain', TXT, 'A\u030arsplan.csv')] },
    { seq: 2, role: 'user', source_markdown: 'newer plan', attachments: [ref(goneId, 'text/plain', TXT, 'Årsplan.csv')] },
  ];
  await open(`${base}/`);
  await toLibrary(2);
  const plans = await downloadAll();
  const planReport = plans.entries?.find((e) => e.name === 'MISSING.txt')?.bytes.toString();
  check('both reports identify the newer Årsplan.csv when the older copy has a separate ring',
    JSON.stringify(plans.names) === JSON.stringify(['Årsplan.csv', 'A\u030arsplan.csv'])
      && plans.note === 'Download started for 1 of 2 files. “Årsplan.csv” (1 of 2 in Library order) is no longer available. See MISSING.txt in the ZIP for details.'
      && plans.entries?.length === 2 && plans.entries[0].name === 'Årsplan.csv' && plans.entries[0].bytes.equals(TXT)
      && planReport?.includes('"Årsplan.csv" (1 of 2 in Library order): This file is no longer available.'),
    { names: plans.names, note: plans.note, planReport });

  // Twelve pictures. The page's fetch is wrapped: each item fetch counts as in flight until it
  // answers (held 40 ms, so fetches started together overlap), and `claim`, when given, is the
  // Content-Length each answer says.
  const watch = (claim) => ev((claim) => {
    window.__most = 0;
    let now = 0;
    const real = window.__realFetch ?? (window.__realFetch = window.fetch);
    window.fetch = async (input, init) => {
      if (!String(input?.url ?? input).includes('/attachments/')) return real(input, init);
      window.__most = Math.max(window.__most, ++now);
      try {
        await new Promise((r) => setTimeout(r, 40));
        const r = await real(input, init);
        return claim ? new Response(await r.arrayBuffer(), { status: r.status, headers: { 'content-length': String(claim) } }) : r;
      } finally {
        now--;
      }
    };
  }, claim);
  const many = Array.from({ length: 12 }, (_, i) => `pic-${String(i + 1).padStart(2, '0')}.png`);
  const manyIds = many.map(id);
  for (const p of manyIds) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = many.map((n, i) => ({ seq: i + 1, role: 'user', source_markdown: n, attachments: [ref(manyIds[i], 'image/png', PNG, n)] }));
  await open(`${base}/`);
  await toLibrary(12);
  await watch(0);
  const dozen = await downloadAll();
  const most = await ev(() => window.__most);
  const dozenNames = (dozen.entries ?? []).map((e) => e.name);
  check('twelve pictures: Download all has at most 4 item fetches in flight at once, and the zip names all twelve',
    most > 0 && most <= 4 && dozen.saved.length === 1 && dozenNames.length === 12 && [...many].reverse().every((n, i) => dozenNames[i] === n) && dozen.note === null,
    { most, names: dozenNames, note: dozen.note });

  // Three pictures whose route says 100 MB each: past the 256 MiB cap, so a line says so and nothing is saved.
  stub.rows = stub.rows.slice(0, 3);
  await open(`${base}/`);
  await toLibrary(3);
  await watch(100000000);
  await catchDownloads();
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.click());
  await until(async () => (await look()).note !== null, 10000, 'the too-large line').catch(() => {});
  const huge = await look();
  check('three items the route says are 100 MB each: Download all says it is too large for one ZIP, names the 256 MiB limit and the Pictures or Files filter, and saves nothing',
    huge.note === TOO_LARGE && /256 MiB/.test(huge.note) && /Pictures or Files/.test(huge.note) && huge.saved.length === 0,
    { note: huge.note, saved: huge.saved.map((s) => s.name) });

  stub.rows = [];
  for (const p of [fileId, firstId, secondId, jpegId, otherId, ...manyIds]) stub.pictures.delete(`${session}/${p}`);
}
