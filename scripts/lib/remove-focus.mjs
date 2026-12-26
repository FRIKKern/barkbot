// A remove button on a waiting picture or file pressed from the keyboard (Attachments.tsx) takes the
// item out and leaves the focus on the next waiting item's remove button, or in Prompt when nothing is
// left, so a keyboard user can clear several in a row and type on. Before this the pressed button went
// with its item and the focus fell to the page body.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the waiting viewer).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function removeFocus({ check, precondition, ev, open, base, until, key, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length;
  // Two pictures and a file dropped on the main composer's box wait there.
  await ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File(['a note\n'], 'note.txt', { type: 'text/plain' }));
    for (const n of ['first.png', 'second.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], n, { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    const a = document.activeElement;
    return {
      waiting: [...w.querySelectorAll('.attach-file:not([data-read=reading]), .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      focus: a?.matches('.attach-file-remove, .attach-pic-remove') ? a.getAttribute('aria-label') : a?.matches('.prompt') && w.contains(a) ? 'Prompt' : a?.tagName ?? null,
    };
  });
  await until(async () => (await seen()).waiting.length === 3, 5000, 'the three waiting items').catch(() => {});
  const s0 = await seen();
  precondition('note.txt, first.png and second.png wait in the composer', JSON.stringify(s0.waiting) === '["note.txt","first.png","second.png"]', { s0 });
  if (s0.waiting.length !== 3) return;

  const enter = async (n) => { await key('Enter'); await until(async () => (await seen()).waiting.length === n, 3000, `${n} waiting`).catch(() => {}); return seen(); };
  await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove note.txt"]')?.focus());
  const s1 = await enter(2);
  check('with two pictures and a file waiting, Enter on the first remove button leaves two items and focus on the next remove button (the focus fell to the page body before)',
    JSON.stringify(s1.waiting) === '["first.png","second.png"]' && s1.focus === 'Remove first.png', { s1 });
  const s2 = await enter(1);
  const s3 = await enter(0);
  check('removing the rest by Enter moves the focus to the next remove button, then into Prompt when nothing is left; nothing is sent',
    JSON.stringify(s2.waiting) === '["second.png"]' && s2.focus === 'Remove second.png' && s3.waiting.length === 0 && s3.focus === 'Prompt' && stub.sent.length === sent0, { s2, s3 });
}
