// Show in conversation (Details.tsx library rows, reveal.ts): with forty stored rows and a picture in
// row 3, the Library item's second button scrolls the transcript so the picture's message is inside
// the transcript box, outlines it (class revealed) and moves the focus to it; the mark is gone after
// about 1.5 s. Control: before the press that message is above the transcript's top.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryArrows).
import { createHash } from 'node:crypto';

export async function libraryReveal({ check, precondition, ev, open, base, until, stub, click, session }) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const pid = createHash('sha256').update('library reveal shown.png').digest('hex');
  stub.pictures.set(`${session}/${pid}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = Array.from({ length: 40 }, (_, i) => ({
    seq: i + 1,
    role: i % 2 ? 'assistant' : 'user',
    source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so forty of them overflow the transcript by far.`,
    ...(i === 2 ? { attachments: [{ id: pid, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${pid}`, name: 'shown.png' }] } : {}),
  }));

  // Where the picture's row sits against the transcript box, whether it is marked and has the focus.
  const look = () => ev(() => {
    const box = document.querySelector('.transcript');
    const row = document.querySelector('.transcript .turn-attached[data-key]');
    if (!box || !row) return null;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return {
      top: Math.round(r.top - b.top), bottom: Math.round(r.bottom - b.top), height: Math.round(b.height),
      inside: r.top >= b.top - 1 && r.bottom <= b.bottom + 1, above: r.bottom <= b.top,
      marked: row.classList.contains('revealed'), focused: document.activeElement === row,
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
      button: !!document.querySelector('aside.details button.library-reveal[aria-label="Show shown.png in conversation"]'),
    };
  });

  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 40, 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look())?.button, 5000, 'the Show in conversation button').catch(() => {});
  await wait(300);
  const before = await look();
  precondition('forty stored rows, the Library lists shown.png with a Show in conversation button', !!before && JSON.stringify(before.names) === JSON.stringify(['shown.png']) && before.button, before);
  check('control: before the press the picture\'s message (row 3) is above the transcript\'s top, unmarked', !!before && before.above && !before.marked, before);

  const at = await ev(() => { const r = document.querySelector('aside.details button.library-reveal')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  else await ev(() => document.querySelector('aside.details button.library-reveal')?.click());
  const pressed = await look(); // the mark and the focus come with the press; the smooth scroll follows
  await until(async () => { const l = await look(); return !!l && l.inside; }, 5000, 'the message in view').catch(() => {});
  await wait(200);
  const after = await look();
  check('with 40 stored rows and a picture in row 3, Show in conversation brings that bubble inside the transcript box, marks it and focuses it (control: before the press it is above the transcript\'s top)',
    !!before && before.above && !!pressed && pressed.marked && pressed.focused && !!after && after.inside && after.focused, { before, pressed, after });

  await wait(1800);
  const later = await look();
  check('the mark is gone about 1.5 s later, the message still in view', !!later && !later.marked && later.inside, later);

  stub.rows = [];
  stub.pictures.delete(`${session}/${pid}`);
}
