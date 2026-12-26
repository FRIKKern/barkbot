// Files dragged over the conversation (main.convo) show a dashed outline saying the drop will be taken
// and how many more fit; a dragleave hides it. Before, nothing showed that a drop off the box is taken.
// Control: a drag carrying only words (text/plain) shows nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside dropAnywhere).
export async function dropZone({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length === 0 && !document.querySelector('.drop-zone'));
  precondition('the conversation shows its transcript, nothing waits in the composer and no drop outline shows', ready, { ready });
  if (!ready) return;
  const drag = (type, withFile) => ev(([t, f]) => {
    const dt = new DataTransfer();
    if (f) dt.items.add(new File(['hi'], 'note.txt', { type: 'text/plain' }));
    else dt.setData('text/plain', 'just words');
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [type, withFile]);
  const zone = () => ev(() => document.querySelector('.convo .drop-zone')?.textContent ?? null);

  // Control first: words dragged over the transcript show nothing.
  await drag('dragenter', false);
  await new Promise((r) => setTimeout(r, 300));
  const words = await zone();
  await drag('dragleave', false);
  // Files dragged over it show the outline with room for four.
  await drag('dragenter', true);
  await until(async () => (await zone()) !== null, 3000, 'the drop outline').catch(() => {});
  const shown = await zone();
  await drag('dragleave', true);
  await until(async () => (await zone()) === null, 3000, 'the outline to go').catch(() => {});
  const gone = await zone();
  check('a dragenter carrying Files over the transcript shows the drop outline saying Drop to add to your message and 4 more fit, and a dragleave hides it; control: a dragenter carrying only text/plain shows nothing',
    words === null && /Drop to add to your message/.test(shown ?? '') && /4 more fit\b/.test(shown ?? '') && gone === null, { words, shown, gone });
}
