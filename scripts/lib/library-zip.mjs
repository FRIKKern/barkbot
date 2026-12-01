// Library's Download all saves every listed picture and file as one '<bot> files.zip': a stored zip
// whose central directory names them as Library shows them, each with its own bytes.
// Control: an empty Library shows no Download all.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryItems). The save
// is caught at the link's click (as picture-viewer.mjs catches Download), and its blob read back.
import { createHash } from 'node:crypto';

// The zip's entries, read from its central directory: name, size, and the bytes at its local header.
export function unzip(buf) {
  const end = buf.length - 22;
  if (end < 0 || buf.readUInt32LE(end) !== 0x06054b50) return null;
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) return null;
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 24), len = buf.readUInt16LE(at + 28);
    const extra = buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    const offset = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + len).toString('utf8');
    const start = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
    out.push({ name, method, size, data: buf.subarray(start, start + size) });
    at += 46 + len + extra;
  }
  return out;
}

export async function libraryZip({ check, precondition, ev, open, base, until, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('zip note, kept as sent\n');
  const id = (s) => createHash('sha256').update(`library zip ${s}`).digest('hex');
  const [fileId, firstId, secondId] = ['notes.txt', 'first.png', 'second.png'].map(id);
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  for (const p of [firstId, secondId]) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    all: !!document.querySelector('aside.details .details-head button[aria-label="Download all"]'),
  }));
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };

  try {
    // Control: no stored rows, no Download all.
    stub.rows = [];
    await open(`${base}/`);
    await until(async () => !!(await ev(() => document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
    await toLibrary();
    const bare = await look();
    check('control: an empty Library shows no Download all', bare.tab === 'Library' && bare.names.length === 0 && !bare.all, bare);

    stub.rows = [
      { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
      { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
      { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
    ];
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows').catch(() => {});
    await toLibrary();
    await until(async () => (await look()).names.length === 3 && (await look()).all, 5000, 'the Library items').catch(() => {});
    const listed = await look();
    precondition('the Library lists the three stored items with Download all shown', listed.names.length === 3 && listed.all, listed);

    // The save is caught at the link: its name and its blob's bytes, as base64.
    await ev(() => {
      window.__zip = null;
      HTMLAnchorElement.prototype.click = function () {
        const name = this.download;
        fetch(this.href).then((r) => r.arrayBuffer()).then((b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); window.__zip = { name, data: btoa(s) }; });
      };
    });
    const at = await ev(() => { const r = document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    if (at) await click(...at);
    await until(async () => !!(await ev(() => window.__zip)), 5000, 'the zip').catch(() => {});
    const saved = await ev(() => ({ zip: window.__zip, bot: document.querySelector('aside.details input[aria-label="Bot name"]')?.value ?? null, note: document.querySelector('aside.details .library-note')?.textContent ?? null }));
    const entries = saved.zip ? unzip(Buffer.from(saved.zip.data, 'base64')) : null;
    const text = entries?.find((e) => e.name === 'notes.txt');
    check('Download all saves one "<bot> files.zip" whose central directory names second.png, first.png and notes.txt, stored, with the text file\'s bytes intact and no failure line',
      !!saved.zip && saved.zip.name === `${saved.bot?.trim() || 'Bot'} files.zip` && JSON.stringify(entries?.map((e) => e.name)) === JSON.stringify(['second.png', 'first.png', 'notes.txt'])
        && entries.every((e) => e.method === 0) && !!text && text.data.equals(TXT) && entries.filter((e) => e.name.endsWith('.png')).every((e) => e.data.equals(PNG)) && saved.note === null,
      { name: saved.zip?.name, bot: saved.bot, entries: entries?.map((e) => ({ name: e.name, method: e.method, size: e.size })), note: saved.note });
  } finally {
    stub.rows = [];
    for (const p of [fileId, firstId, secondId]) stub.pictures.delete(`${session}/${p}`);
  }
}
