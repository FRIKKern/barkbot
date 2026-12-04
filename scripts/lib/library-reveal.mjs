// Show in conversation (a Library item's second button, Details.tsx ShowIn and reveal.ts): with a
// long conversation pinned to its end, the press scrolls the transcript to the message the picture
// came with, marks that row (data-revealed) and gives it the focus.
// Control: before the press that row is above the transcript's top. With reduced motion the press
// still focuses the row but draws no mark. Motion is emulated both ways, as panel-still.mjs does: the
// hosted macOS runner itself reports reduce.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryArrows).
import { createHash } from 'node:crypto';

export async function libraryReveal({ check, precondition, ev, open, base, until, stub, page, session }) {
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('library reveal row3.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  // 40 stored rows, the picture in row 3.
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: n % 2 ? 'assistant' : 'user',
    source_markdown: `reveal row ${n + 1}`,
    ...(n === 2 && { attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'row3.png' }] }),
  }));

  // Where the picture's row sits against the transcript box, and who has the focus.
  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    const row = [...document.querySelectorAll('[data-transcript] .turn-attached')].find((r) => r.querySelector('img'));
    if (!box || !row) return null;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return {
      boxTop: Math.round(b.top), boxBottom: Math.round(b.bottom), top: Math.round(r.top), bottom: Math.round(r.bottom),
      marked: row.hasAttribute('data-revealed'), focused: document.activeElement === row,
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    };
  });

  try {
    await motion('no-preference');
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('[data-transcript] [data-key]').length)) >= 40, 30000, 'the stored rows').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look())?.names.length === 1, 5000, 'the Library item').catch(() => {});
    const before = await look();
    precondition('40 stored rows, the Library lists row3.png, the transcript pinned to its end', !!before && JSON.stringify(before.names) === '["row3.png"]', before);

    await ev(() => document.querySelector('aside.details .library-show[aria-label="Show row3.png in conversation"]')?.click());
    await until(async () => { const l = await look(); return !!l && l.top >= l.boxTop && l.bottom <= l.boxBottom; }, 3000, 'the row in view').catch(() => {});
    const after = await look();
    check('with 40 stored rows and a picture in row 3, Show in conversation brings that bubble inside the transcript box, marks it and focuses it; control: before the press it is above the transcript\'s top',
      !!before && before.bottom <= before.boxTop && !before.marked && !!after && after.top >= after.boxTop && after.bottom <= after.boxBottom && after.marked && after.focused, { before, after });

    // Reduced motion: once the mark is gone, a second press focuses the row again but marks nothing.
    await motion('reduce');
    await wait(1700);
    await ev(() => document.activeElement?.blur());
    const gone = await look();
    await ev(() => document.querySelector('aside.details .library-show[aria-label="Show row3.png in conversation"]')?.click());
    await wait(300);
    const still = await look();
    check('with reduced motion, Show in conversation focuses the row and draws no mark; control: the first mark was gone after 1.5 s',
      !!gone && !gone.marked && !gone.focused && !!still && still.focused && !still.marked, { gone, still });
  } finally {
    await motion('').catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
