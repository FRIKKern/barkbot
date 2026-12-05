// Library's Download all follows the kind filter (Details.tsx keepable): with two pictures, a text
// file and a linked page, Pictures picked saves a zip naming only the two pictures, Files only the
// text file, and under Links (pages, not files) no Download all is drawn.
// Control: All saves all three files.
// The download is caught in the page as library-zip.mjs catches it.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryZip).
import { createHash } from 'node:crypto';
import { readZip } from './library-zip.mjs';

export async function libraryZipFilter({ check, precondition, ev, open, base, until, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('filtered zip note\n');
  const id = (s) => createHash('sha256').update(`library zip filter ${s}`).digest('hex');
  const [fileId, firstId, secondId] = ['notes.txt', 'first.png', 'second.png'].map(id);
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  for (const p of [firstId, secondId]) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
    { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
    { seq: 4, role: 'assistant', source_markdown: 'See https://example.org/a for more.' },
  ];

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    kind: document.querySelector('aside.details .library-kind[aria-checked=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    button: !!document.querySelector('aside.details .details-head button[aria-label="Download all"]'),
    saved: (window.__saved ?? []).map((s) => ({ name: s.name, b64: s.b64 })),
  }));
  const pickKind = async (label, n) => {
    await ev((label) => [...document.querySelectorAll('aside.details .library-kind')].find((b) => b.textContent.trim() === label)?.click(), label);
    await until(async () => { const l = await look(); return l.kind === label && l.names.length === n; }, 5000, `the ${label} filter`).catch(() => {});
    return look();
  };
  const downloadAll = async () => {
    await ev(() => {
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
    await ev(() => document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.click());
    await until(async () => (await look()).saved[0]?.b64 != null, 10000, 'the saved zip').catch(() => {});
    const l = await look();
    const entries = l.saved[0]?.b64 ? readZip(Buffer.from(l.saved[0].b64, 'base64')) : null;
    return { saved: l.saved.length, names: (entries ?? []).map((e) => e.name) };
  };

  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => { const l = await look(); return l.tab === 'Library' && l.names.length === 4; }, 30000, 'the Library items').catch(() => {});
  const listed = await look();
  precondition('two pictures, a text file and a linked page are in the Library under All', listed.kind === 'All' && listed.names.length === 4 && listed.button, listed);

  const pics = await pickKind('Pictures', 2);
  const picZip = pics.button ? await downloadAll() : null;
  check('two pictures and a text file: pick Pictures, Download all, the caught zip names only the two pictures',
    !!picZip && picZip.saved === 1 && JSON.stringify(picZip.names) === JSON.stringify(['second.png', 'first.png']), { shown: pics.names, picZip });

  const files = await pickKind('Files', 1);
  const fileZip = files.button ? await downloadAll() : null;
  check('pick Files, Download all, the caught zip names only the text file',
    !!fileZip && fileZip.saved === 1 && JSON.stringify(fileZip.names) === JSON.stringify(['notes.txt']), { shown: files.names, fileZip });

  const links = await pickKind('Links', 1);
  check('under Links no Download all is drawn', links.kind === 'Links' && links.names.length === 1 && !links.button, links);

  const all = await pickKind('All', 4);
  const allZip = all.button ? await downloadAll() : null;
  check('control: All zips all three', !!allZip && allZip.saved === 1 && JSON.stringify(allZip.names) === JSON.stringify(['second.png', 'first.png', 'notes.txt']), { allZip });

  stub.rows = [];
  for (const p of [fileId, firstId, secondId]) stub.pictures.delete(`${session}/${p}`);
}
