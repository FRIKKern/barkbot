// A waiting picture or file taken out by its remove button (Attachments.tsx) is offered back for 5 s:
// the composer's line says 'Removed a.png' with an Undo, which puts it back at its old place and ends
// the line. Before this a mis-click on the small cross lost the item for good.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside removeFocus).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function removeUndo({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    return {
      waiting: [...(w?.querySelectorAll('.attach-file, .attach-pic') ?? [])].map((x) => x.getAttribute('aria-label')),
      line: w?.querySelector('.composer-refused .picture-refused')?.textContent ?? null,
      undo: !!w?.querySelector('.composer-refused .removed-undo'),
    };
  });
  // a.png and b.png dropped on the main composer's box, then a.png taken out by its remove button.
  const start = async () => {
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
    await ev((b64) => {
      const dt = new DataTransfer();
      for (const n of ['a.png', 'b.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], n, { type: 'image/png' }));
      document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, PNG);
    await until(async () => (await seen()).waiting.length === 2, 5000, 'two waiting').catch(() => {});
    const s0 = await seen();
    await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove a.png"]')?.click());
    await until(async () => (await seen()).waiting.length === 1, 3000, 'one waiting').catch(() => {});
    return { s0, s1: await seen() };
  };

  const { s0, s1 } = await start();
  precondition('a.png and b.png wait in the composer', JSON.stringify(s0.waiting) === '["a.png","b.png"]', { s0 });
  if (s0.waiting.length !== 2) return;
  check("removing a.png leaves b.png and says 'Removed a.png' with an Undo",
    JSON.stringify(s1.waiting) === '["b.png"]' && /Removed a\.png/.test(s1.line ?? '') && s1.undo, { s1 });
  const sent0 = stub.sent.length;
  await ev(() => document.querySelector('.convo > .composer-wrap .removed-undo')?.click());
  await until(async () => (await seen()).waiting.length === 2, 3000, 'two waiting again').catch(() => {});
  const s2 = await seen();
  check('Undo puts a.png back first in the waiting row and the line goes; nothing is sent',
    JSON.stringify(s2.waiting) === '["a.png","b.png"]' && !/Removed/.test(s2.line ?? '') && !s2.undo && stub.sent.length === sent0, { s2 });

  // Control: with no Undo the line is gone after 6 s and only b.png waits.
  const { s1: c1 } = await start();
  precondition('the control removes a.png again', JSON.stringify(c1.waiting) === '["b.png"]' && c1.undo, { c1 });
  await new Promise((r) => setTimeout(r, 6000));
  const c2 = await seen();
  check('after 6 s with no Undo the line is gone and only b.png waits',
    JSON.stringify(c2.waiting) === '["b.png"]' && !/Removed/.test(c2.line ?? '') && !c2.undo, { c2 });
}
