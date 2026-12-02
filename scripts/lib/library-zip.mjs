// Library's Download all saves the conversation's pictures and files as one '<bot> files.zip'
// (Details.tsx downloadAll, chat/zip.ts): a conversation with two pictures and a text file yields a
// zip whose central directory names those three, newest first, with the text file's bytes intact.
// With a fourth file the stand-in no longer holds, a line says 'Could not fetch 1 of 4' and the zip
// still holds the other three. The download is caught in the page: each <a download> click is
// recorded with its name and the bytes of the Blob behind it, and goes no further.
// Control: an empty Library shows no Download all.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryItems).
import { createHash } from 'node:crypto';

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
  check("a fourth file the route answers 404 for: Download all says 'Could not fetch 1 of 4' and the zip still holds the other three",
    part.note === 'Could not fetch 1 of 4' && part.saved.length === 1 && JSON.stringify(kept) === JSON.stringify(['second.png', 'first.png', 'notes.txt']),
    { note: part.note, kept });

  stub.rows = [];
  for (const p of [fileId, firstId, secondId]) stub.pictures.delete(`${session}/${p}`);
}
