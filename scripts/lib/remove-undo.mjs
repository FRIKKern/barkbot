// A remove on a waiting picture or file (Attachments.tsx) shows 'Removed <name>' with an Undo for 5 s
// (Composer.tsx); Undo puts the item back where it was and the line goes. Before this a mis-click on the
// small cross lost the item for good.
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
      waiting: [...w.querySelectorAll('.attach-file:not([data-read=reading]), .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      line: w.querySelector('.composer-undo')?.textContent.trim() ?? null,
    };
  });
  await until(async () => (await seen()).waiting.length === 2, 5000, 'the two waiting pictures').catch(() => {});
  const s0 = await seen();
  precondition('a.png and b.png wait in the composer, with no Removed line', JSON.stringify(s0.waiting) === '["a.png","b.png"]' && s0.line === null, { s0 });
  if (s0.waiting.length !== 2) return;

  const removeA = async () => {
    await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove a.png"]')?.click());
    await until(async () => (await seen()).waiting.length === 1, 3000, 'a.png removed').catch(() => {});
    return seen();
  };
  const s1 = await removeA();
  check('removing a.png leaves b.png waiting and shows "Removed a.png" with an Undo (it was gone for good before)',
    JSON.stringify(s1.waiting) === '["b.png"]' && s1.line === 'Removed a.png Undo', { s1 });
  await ev(() => [...document.querySelectorAll('.convo > .composer-wrap .composer-undo button')].find((b) => b.textContent === 'Undo')?.click());
  await until(async () => (await seen()).waiting.length === 2, 3000, 'a.png back').catch(() => {});
  const s2 = await seen();
  check('Undo puts a.png back first in the waiting row and the line goes; nothing is sent',
    JSON.stringify(s2.waiting) === '["a.png","b.png"]' && s2.line === null && stub.sent.length === sent0, { s2 });

  // Control: with no Undo the line goes by itself after 5 s, and a.png stays out.
  const s3 = await removeA();
  await wait(6000);
  const s4 = await seen();
  check('control: after 6 s with no Undo the Removed line is gone and only b.png waits',
    s3.line === 'Removed a.png Undo' && JSON.stringify(s4.waiting) === '["b.png"]' && s4.line === null && stub.sent.length === sent0, { s3, s4 });
}
