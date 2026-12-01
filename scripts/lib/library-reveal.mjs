// Library's Show in conversation (Details.tsx, reveal.ts): a press scrolls the transcript to the
// message the item came with, marks it for 1.5 s and moves the focus to it.
// Control: before the press the transcript sits at its end, so that message is above its top.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryArrows).
import { createHash } from 'node:crypto';

export async function libraryReveal({ check, precondition, ev, open, base, until, stub, click, session }) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const pic = createHash('sha256').update('library reveal far.png').digest('hex');
  stub.pictures.set(`${session}/${pic}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  // Forty stored rows, the picture in row 3: far above the end the transcript opens at.
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: 'user',
    source_markdown: `reveal row ${n + 1}`,
    ...(n === 2 && { attachments: [{ id: pic, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${pic}`, name: 'far.png' }] }),
  }));

  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    const at = document.querySelector('.turn-attached');
    const b = box?.getBoundingClientRect();
    const r = at?.getBoundingClientRect();
    return {
      names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
      rows: document.querySelectorAll('[data-transcript] .turn').length,
      above: !!(b && r) && r.bottom <= b.top,
      inside: !!(b && r) && r.top >= b.top && r.bottom <= b.bottom,
      marked: !!at && at.hasAttribute('data-revealed'),
      outline: at?.firstElementChild ? getComputedStyle(at.firstElementChild).outlineStyle : null,
      focused: !!at && document.activeElement === at,
    };
  });

  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 1, 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  await until(async () => { const l = await look(); return l.names.length === 1 && l.above; }, 5000, 'the Library item, the transcript at its end').catch(() => {});
  const before = await look();
  precondition('forty stored rows with far.png in row 3: the Library lists far.png and the transcript sits at its end', JSON.stringify(before.names) === JSON.stringify(['far.png']) && before.rows >= 40, before);

  const button = await ev(() => { const r = document.querySelector('aside.details .library-reveal')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  precondition('far.png has a Show in conversation button', !!button && (await ev(() => document.querySelector('aside.details .library-reveal')?.getAttribute('aria-label'))) === 'Show in conversation', { button });
  if (button) await click(...button);
  await until(async () => (await look()).inside, 3000, 'the message in view').catch(() => {});
  const after = await look();
  check('with 40 stored rows and a picture in row 3, Show in conversation brings that bubble inside the transcript box and marks it; control: before the press it is above the transcript\'s top',
    before.above && !before.inside && !before.marked && after.inside && after.marked && after.outline === 'solid', { before, after });
  check('Show in conversation moves the focus to that message\'s article', after.focused, after);

  await wait(2000);
  const later = await look();
  check('the mark is gone after about 1.5 s and the message stays in view', !later.marked && later.inside, later);

  stub.rows = [];
  stub.pictures.delete(`${session}/${pic}`);
}
