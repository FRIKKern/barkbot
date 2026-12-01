// Show in conversation (Details.tsx library item, reveal.ts): with 40 stored rows and a picture in
// row 3, the item's second button scrolls the transcript so that row is inside its box, marks it
// (the revealed class, about 1.5 s) and puts the focus on its article; the mark then goes.
// Control: before the press the row is above the transcript's top (the page opens at its end).
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryArrows).
import { createHash } from 'node:crypto';

export async function libraryReveal({ check, precondition, ev, open, base, until, stub, click, session }) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const pic = createHash('sha256').update('library reveal row3.png').digest('hex');
  stub.pictures.set(`${session}/${pic}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: n % 2 ? 'assistant' : 'user',
    source_markdown: `row ${n + 1} of the long conversation, a line long enough to take some room`,
    ...(n === 2 ? { attachments: [{ id: pic, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${pic}`, name: 'row3.png' }] } : {}),
  }));

  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    const row = document.querySelector('.turn-attached');
    if (!box || !row) return null;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return {
      above: r.bottom <= b.top,
      inside: r.top >= b.top - 1 && r.bottom <= b.bottom + 1,
      marked: row.classList.contains('revealed'),
      focused: document.activeElement === row,
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    };
  });

  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('[data-transcript] .turn').length)) >= 40, 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look())?.names.length === 1, 5000, 'the Library item').catch(() => {});
  await wait(300);
  const before = await look();
  precondition('40 stored rows with a picture in row 3: the Library lists row3.png', JSON.stringify(before?.names) === JSON.stringify(['row3.png']), before);

  const at = await ev(() => { const r = document.querySelector('aside.details .library-items button[aria-label="Show in conversation"]')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  await until(async () => { const l = await look(); return !!(l?.inside && l.marked); }, 5000, 'the revealed row').catch(() => {});
  await wait(400); // let a smooth scroll settle
  const after = await look();
  check('with 40 stored rows and a picture in row 3, Show in conversation brings that bubble inside the transcript box, marks it and focuses it (control: before the press it is above the transcript\'s top)',
    !!at && before?.above === true && after?.inside === true && after.marked && after.focused, { at, before, after });

  await wait(1500);
  const later = await look();
  check('the mark goes after about 1.5 s; the row stays in view', later?.marked === false && later.inside === true, later);

  stub.rows = [];
  stub.pictures.delete(`${session}/${pic}`);
}
