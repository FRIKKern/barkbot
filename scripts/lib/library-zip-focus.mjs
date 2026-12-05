// Library's Download all from the keyboard (Details.tsx downloadAll): with two pictures, each item
// fetch held 400 ms, Enter on a focused Download all starts the save and the focus stays on the
// button while it saves (aria-disabled, not disabled, which drops the focus to body); a second Enter
// then starts no second read, and one zip is saved.
// Control: after the zip is saved, Enter starts a new save (two more reads, a second zip).
// The download is caught in the page as library-zip.mjs catches it.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside libraryZip).
import { createHash } from 'node:crypto';

export async function libraryZipFocus({ check, precondition, ev, open, base, until, wait, key, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = (s) => createHash('sha256').update(`library zip focus ${s}`).digest('hex');
  const names = ['first.png', 'second.png'];
  const ids = names.map(id);
  for (const p of ids) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, name) => ({ id: aid, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });
  stub.rows = names.map((n, i) => ({ seq: i + 1, role: 'user', source_markdown: n, attachments: [ref(ids[i], n)] }));

  const look = () => ev(() => {
    const b = document.querySelector('aside.details .details-head button[aria-label="Download all"]');
    const a = document.activeElement;
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      items: document.querySelectorAll('aside.details .library-items .library-name').length,
      button: !!b,
      busy: b?.getAttribute('aria-busy') === 'true',
      focus: !a || a === document.body ? 'body' : a === b ? 'Download all' : a.getAttribute('aria-label') || a.tagName.toLowerCase(),
      reads: window.__reads ?? 0,
      saved: (window.__saved ?? []).length,
    };
  });

  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => { const l = await look(); return l.tab === 'Library' && l.items === 2 && l.button; }, 30000, 'the Library items').catch(() => {});
  // Each item fetch is held 400 ms and counted; each <a download> click is counted and goes no further.
  await ev(() => {
    window.__reads = 0;
    window.__saved = [];
    const real = window.__realFetch ?? (window.__realFetch = window.fetch);
    window.fetch = async (input, init) => {
      if (!String(input?.url ?? input).includes('/attachments/')) return real(input, init);
      window.__reads++;
      await new Promise((r) => setTimeout(r, 400));
      return real(input, init);
    };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.__saved.push(this.download);
    };
    document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.focus();
  });
  const ready = await look();
  precondition('two pictures in the Library, the focus on Download all, nothing read or saved yet', ready.tab === 'Library' && ready.items === 2 && ready.focus === 'Download all' && ready.reads === 0 && ready.saved === 0, ready);

  await key('Enter');
  await wait(100);
  const first = await look();
  await key('Enter');
  await wait(100);
  const second = await look();
  await until(async () => (await look()).saved > 0, 10000, 'the saved zip').catch(() => {});
  await wait(500);
  const done = await look();
  check('each item held 400 ms: Enter on Download all keeps document.activeElement on it while it saves, and a second Enter starts no second read (one zip, two reads)',
    first.busy && first.focus === 'Download all' && second.busy && second.focus === 'Download all' && done.reads === 2 && done.saved === 1 && !done.busy,
    { first, second, done });

  await ev(() => document.querySelector('aside.details .details-head button[aria-label="Download all"]')?.focus());
  await key('Enter');
  await until(async () => (await look()).saved > 1, 10000, 'the second zip').catch(() => {});
  const again = await look();
  check('control: after the zip is saved, Enter on Download all starts a new save (two more reads, a second zip)', again.reads === 4 && again.saved === 2, again);

  stub.rows = [];
  for (const p of ids) stub.pictures.delete(`${session}/${p}`);
}
