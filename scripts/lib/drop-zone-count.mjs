// Files dragged over the conversation when more are dragged than the message has room for: the drop
// outline says so before the drop (3 dragged, 2 fit, 1 will be left out). Before, it said only how many
// more fit, and the four-at-most refusal came after the drop. Control: a 1-file drag shows the plain line.
// Holds DropZone.tsx. Run on the live page against the stand-in Barkpark (behaviour.mjs, after dropZone).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function dropZoneCount({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const waiting = () => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length);
  const empty = await ev(() => !!document.querySelector('.convo [role=log]') && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length === 0 && !document.querySelector('.drop-zone'));
  precondition('the conversation shows its transcript, nothing waits in the composer and no drop outline shows', empty, { empty });
  if (!empty) return;
  // Two pictures dropped on the transcript wait in the composer: room for 2 more.
  await ev((b64) => {
    const dt = new DataTransfer();
    for (const n of ['one.png', 'two.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), n], n, { type: 'image/png' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  await until(async () => (await waiting()) === 2, 5000, 'the two dropped pictures').catch(() => {});
  const two = await waiting();
  precondition('two dropped pictures wait in the composer', two === 2, { two });
  if (two !== 2) return;
  const drag = (type, n) => ev(([t, count]) => {
    const dt = new DataTransfer();
    for (let i = 0; i < count; i++) dt.items.add(new File(['hi'], `note${i}.txt`, { type: 'text/plain' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [type, n]);
  const zone = () => ev(() => document.querySelector('.convo .drop-zone')?.textContent ?? null);

  // Control first: one file dragged shows the plain line with room for 2.
  await drag('dragenter', 1);
  await until(async () => (await zone()) !== null, 3000, 'the drop outline').catch(() => {});
  const one = await zone();
  await drag('dragleave', 1);
  await until(async () => (await zone()) === null, 3000, 'the outline to go').catch(() => {});
  // Three dragged with room for 2: the outline says 3 dragged, 2 fit, 1 will be left out.
  await drag('dragenter', 3);
  await until(async () => (await zone()) !== null, 3000, 'the drop outline').catch(() => {});
  const three = await zone();
  await drag('dragleave', 3);
  await until(async () => (await zone()) === null, 3000, 'the outline to go').catch(() => {});
  check('with 2 waiting, a dragenter carrying 3 files shows text naming 3 dragged and 1 left out; control: a 1-file drag shows the plain Drop to add to your message, 2 more fit',
    /Drop to add to your message · 2 more fit$/.test(one ?? '') && /3 dragged\b/.test(three ?? '') && /\b2 fit\b/.test(three ?? '') && /\b1 will be left out\b/.test(three ?? ''), { one, three });
  // Leave the box empty for what runs next.
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
}
