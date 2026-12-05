// Library's Download all says how far it is while it gathers (Details.tsx downloadAll): with three
// pictures, each held 400 ms by the page's fetch (one after another, so they finish one at a time),
// a polite status line under the header reads 'Getting 1 of 3' after the press, and n counts up.
// Control: once the zip is saved the line is gone, and the zip names all three.
// The download is caught in the page as library-zip.mjs catches it.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryZip).
import { createHash } from 'node:crypto';
import { readZip } from './library-zip.mjs';

export async function libraryZipProgress({ check, precondition, ev, open, base, until, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const names = ['one.png', 'two.png', 'three.png'];
  const ids = names.map((n) => createHash('sha256').update(`library zip progress ${n}`).digest('hex'));
  for (const p of ids) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, name) => ({ id: aid, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  stub.rows = names.map((n, i) => ({ seq: i + 1, role: 'user', source_markdown: n, attachments: [ref(ids[i], n)] }));

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    button: !!document.querySelector('aside.details .details-head button[aria-label="Download all"]'),
    status: [...document.querySelectorAll('aside.details [role=status][aria-live=polite]')].map((s) => s.textContent.trim()).find((t) => t.startsWith('Getting')) ?? null,
    saved: (window.__saved ?? []).map((s) => ({ name: s.name, b64: s.b64 })),
  }));

  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => { const l = await look(); return l.tab === 'Library' && l.names.length === 3; }, 30000, 'the Library items').catch(() => {});
  const listed = await look();
  precondition('three pictures are in the Library with Download all and no Getting line', listed.names.length === 3 && listed.button && listed.status === null, listed);

  // Each item fetch answers 400 ms after the one before it answered; downloads are caught.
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
    const real = window.__realFetch ?? (window.__realFetch = window.fetch);
    let last = Promise.resolve();
    window.fetch = (input, init) => {
      if (!String(input?.url ?? input).includes('/attachments/')) return real(input, init);
      const turn = last.then(() => new Promise((r) => setTimeout(r, 400))).then(() => real(input, init));
      last = turn.then(() => {}, () => {});
      return turn;
    };
  });
  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.click());

  // Read the line every 50 ms until the zip is caught, keeping each new reading.
  const seen = [];
  const t0 = Date.now();
  let l = await look();
  while (Date.now() - t0 < 10000 && !l.saved[0]?.b64) {
    if (l.status && seen[seen.length - 1] !== l.status) seen.push(l.status);
    await new Promise((r) => setTimeout(r, 50));
    l = await look();
  }
  const ns = seen.map((s) => /^Getting (\d+) of 3$/.exec(s)?.[1]).map(Number);
  check('each of three items held 400 ms: after a press on Download all the status reads Getting n of 3 and counts up',
    seen.length >= 2 && ns[0] === 1 && ns.every((n, i) => n >= 1 && n <= 3 && (i === 0 || n > ns[i - 1])), { seen });

  const entries = l.saved[0]?.b64 ? readZip(Buffer.from(l.saved[0].b64, 'base64')) : null;
  check('control: the line goes once the zip is saved, and the zip names all three',
    l.saved.length === 1 && l.status === null && (entries ?? []).length === 3, { status: l.status, saved: l.saved.length, names: (entries ?? []).map((e) => e.name) });

  await ev(() => { if (window.__realFetch) window.fetch = window.__realFetch; });
  stub.rows = [];
  for (const p of ids) stub.pictures.delete(`${session}/${p}`);
}
