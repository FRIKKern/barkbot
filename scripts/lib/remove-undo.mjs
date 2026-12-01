// A remove button on a waiting picture or file (Attachments.tsx) takes the item out and shows
// 'Removed <name>' with an Undo in the composer's line slot for 5 s; Undo (or ⌘Z in Prompt with
// nothing typed since) puts it back at its old place. Before this a mis-click on the small cross lost
// the item for good. Run on the live page against the stand-in Barkpark (behaviour.mjs, after removeFocus).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function removeUndo({ check, precondition, ev, open, base, until, stub }) {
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
      line: w.querySelector('.composer-removed .removed-name')?.textContent ?? null,
      undo: !!w.querySelector('.composer-removed button.removed-undo'),
    };
  });
  const removeA = () => ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove a.png"]')?.click());
  await until(async () => (await seen()).waiting.length === 2, 5000, 'the two waiting pictures').catch(() => {});
  const s0 = await seen();
  precondition('a.png and b.png wait in the composer, no Removed line', JSON.stringify(s0.waiting) === '["a.png","b.png"]' && s0.line === null, { s0 });
  if (s0.waiting.length !== 2) return;

  await removeA();
  await until(async () => (await seen()).waiting.length === 1, 3000, 'a.png to go').catch(() => {});
  const s1 = await seen();
  check('removing a.png leaves b.png and shows Removed a.png with an Undo (before, nothing said it went and nothing brought it back)',
    JSON.stringify(s1.waiting) === '["b.png"]' && s1.line === 'Removed a.png' && s1.undo, { s1 });
  await ev(() => document.querySelector('.convo > .composer-wrap .removed-undo')?.click());
  await until(async () => (await seen()).waiting.length === 2, 3000, 'a.png back').catch(() => {});
  const s2 = await seen();
  check('after dropping a.png and b.png and removing a.png, Undo puts a.png back first in the waiting row and the line goes',
    JSON.stringify(s2.waiting) === '["a.png","b.png"]' && s2.line === null && !s2.undo, { s2 });

  await removeA();
  await until(async () => (await seen()).line !== null, 3000, 'the Removed line').catch(() => {});
  await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    p.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: true, bubbles: true, cancelable: true }));
  });
  await until(async () => (await seen()).waiting.length === 2, 3000, 'a.png back by ⌘Z').catch(() => {});
  const s3 = await seen();
  check('⌘Z in Prompt with nothing typed since puts a.png back first and the line goes',
    JSON.stringify(s3.waiting) === '["a.png","b.png"]' && s3.line === null, { s3 });

  await removeA();
  await until(async () => (await seen()).line !== null, 3000, 'the Removed line').catch(() => {});
  const s4 = await seen();
  await wait(6000);
  const s5 = await seen();
  check('control: after 6 s with no Undo the line is gone and only b.png waits; nothing is sent',
    s4.line === 'Removed a.png' && s5.line === null && JSON.stringify(s5.waiting) === '["b.png"]' && stub.sent.length === sent0, { s4, s5 });
}
