// A remove button on a waiting picture or file (Attachments.tsx) takes the item out and shows
// 'Removed <name>' with an Undo in the composer's line slot for 5 s; Undo puts it back where it stood.
// Before this a mis-click on the small cross lost the item, and a pasted picture had to be found again.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after removeFocus).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function removeUndo({ check, precondition, ev, open, base, until, wait, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length;
  await ev((b64) => {
    const dt = new DataTransfer();
    for (const n of ['a.png', 'b.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], n, { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    return {
      waiting: [...w.querySelectorAll('.attach-file, .attach-pic')].map((x) => x.getAttribute('aria-label')),
      line: w.querySelector('.composer-refused .picture-refused')?.textContent ?? null,
      undo: !!w.querySelector('.composer-refused .removed-undo'),
    };
  });
  await until(async () => (await seen()).waiting.length === 2, 5000, 'the two waiting pictures').catch(() => {});
  const s0 = await seen();
  precondition('a.png and b.png wait in the composer', JSON.stringify(s0.waiting) === '["a.png","b.png"]', { s0 });
  if (s0.waiting.length !== 2) return;

  const removeA = async () => {
    await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove a.png"]')?.click());
    await until(async () => (await seen()).undo, 3000, 'the Removed line').catch(() => {});
    return seen();
  };
  const s1 = await removeA();
  check('removing a.png leaves b.png and shows "Removed a.png" with an Undo (the item was simply gone before)',
    JSON.stringify(s1.waiting) === '["b.png"]' && s1.line === 'Removed a.png' && s1.undo, { s1 });
  await ev(() => document.querySelector('.convo > .composer-wrap .removed-undo')?.click());
  await until(async () => (await seen()).waiting.length === 2, 3000, 'a.png back').catch(() => {});
  const s2 = await seen();
  check('Undo puts a.png back first in the waiting row and the line goes; nothing is sent',
    JSON.stringify(s2.waiting) === '["a.png","b.png"]' && s2.line === null && !s2.undo && stub.sent.length === sent0, { s2 });

  // Control: with no Undo the line goes after 5 s and a.png stays out.
  const s3 = await removeA();
  precondition('a.png removed again shows its line', s3.line === 'Removed a.png', { s3 });
  await wait(6000);
  const s4 = await seen();
  check('after 6 s with no Undo the line is gone and only b.png waits',
    JSON.stringify(s4.waiting) === '["b.png"]' && s4.line === null && !s4.undo, { s4 });
}
