// Show in conversation (Details.tsx library-reveal, components/reveal.ts): a Library item's second
// button scrolls the transcript to the message the picture came with, outlines it and moves the
// focus to it. Control: before the press that message is above the transcript's top (the list is
// pinned to its end).
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryArrows).
import { createHash } from 'node:crypto';

export async function libraryReveal({ check, precondition, ev, open, base, until, stub, page, session }) {
  // The mark is drawn only without reduced motion asked for: ask for none, as panel-still.mjs does.
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: '' }] });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('library reveal far.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  // 40 stored rows, the picture in row 3; the rest are words, enough to push row 3 far above the top.
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: n % 2 ? 'assistant' : 'user',
    source_markdown: `reveal row ${n + 1}: a line long enough to take some room in the transcript`,
    ...(n === 2 ? { attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'far.png' }] } : {}),
  }));

  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    const art = box?.querySelector('.turn-attached');
    const b = box?.getBoundingClientRect();
    const r = art?.getBoundingClientRect();
    return {
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
      button: !!document.querySelector('aside.details .library-reveal'),
      box: b ? [b.top, b.bottom] : null,
      art: r ? [r.top, r.bottom] : null,
      inside: !!(b && r && r.top >= b.top - 1 && r.bottom <= b.bottom + 1),
      above: !!(b && r && r.bottom <= b.top),
      marked: !!art?.classList.contains('revealed'),
      focused: !!art && document.activeElement === art,
    };
  });

  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('[data-transcript] .turn').length)) >= 40, 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => (await look()).names.length === 1, 5000, 'the Library item').catch(() => {});
  const before = await look();
  precondition('40 stored rows with far.png in row 3: the Library lists far.png with its Show in conversation button', JSON.stringify(before.names) === '["far.png"]' && before.button, before);

  await ev(() => document.querySelector('aside.details .library-reveal')?.click());
  await until(async () => (await look()).inside, 3000, 'the scroll').catch(() => {});
  const after = await look();
  check('with 40 stored rows and a picture in row 3, Show in conversation brings that bubble inside the transcript box, marks it and focuses it (control: before the press it is above the transcript\'s top)',
    before.above && !before.marked && after.inside && after.marked && after.focused, { before, after });

  await until(async () => !(await look()).marked, 4000, 'the mark to go').catch(() => {});
  const later = await look();
  check('the mark goes after about 1.5 s; the bubble stays in view', !later.marked && later.inside, later);

  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
