// Files dragged over the conversation (main.convo) outline it with one line: Drop to add to your
// message, and how many more fit (four at most, counting what waits). A dragleave out of it hides
// the outline. Before, nothing showed that a drop there would be taken. Control: a drag carrying
// only words (text/plain, no Files) shows nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside dropAnywhere).
export async function dropZone({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('main.convo [role=log]') && !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the transcript and composer').catch(() => {});
  const ready = await ev(() => !!document.querySelector('main.convo [role=log]') && document.querySelectorAll('.convo > .composer-wrap .attach-pic, .convo > .composer-wrap .attach-file').length === 0 && !document.querySelector('.drop-zone'));
  precondition('the conversation shows its transcript, nothing waits in the composer and no outline shows', ready, { ready });
  if (!ready) return;
  const drag = (type, files) => ev(([t, f]) => {
    const dt = new DataTransfer();
    if (f) dt.items.add(new File(['x'], 'a.png', { type: 'image/png' }));
    else dt.setData('text/plain', 'some words');
    document.querySelector('main.convo [role=log]').dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [type, files]);
  const zone = () => ev(() => {
    const z = document.querySelector('main.convo > .drop-zone');
    return z ? { text: z.textContent, border: getComputedStyle(z).borderStyle } : null;
  });

  // Control first: words dragged over the transcript show no outline.
  await drag('dragenter', false);
  await new Promise((r) => setTimeout(r, 400));
  const words = await zone();
  // Files dragged over it show the outline with room for four.
  await drag('dragenter', true);
  await until(async () => !!(await zone()), 5000, 'the drop outline').catch(() => {});
  const files = await zone();
  // Leaving the conversation hides it.
  await drag('dragleave', true);
  await until(async () => !(await zone()), 5000, 'the outline to go').catch(() => {});
  const left = await zone();
  check('a dragenter carrying Files over the transcript shows the drop outline saying Drop to add to your message and 4 more fit, and a dragleave hides it; control: a dragenter carrying only text/plain shows nothing',
    words === null && !!files && files.text.includes('Drop to add to your message') && files.text.includes('4 more fit') && files.border === 'dashed' && left === null,
    { words, files, left });
}
