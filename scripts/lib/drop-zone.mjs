// Files dragged over the conversation (main.convo) outline it and say Drop to add to your message, with
// how many more fit (DropZone.tsx). Before, a drop there was taken but nothing showed it would be.
// Control: a drag carrying only words (text/plain) shows nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after a drop anywhere).
export async function dropZone({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && !document.querySelector('.drop-zone')
    && document.querySelectorAll('.convo > .composer-wrap .attach-pic, .convo > .composer-wrap .attach-file').length === 0);
  precondition('the conversation shows its transcript, no outline, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  const drag = (type, files) => ev(([t, f]) => {
    const dt = new DataTransfer();
    if (f) dt.items.add(new File(['x'], 'note.txt', { type: 'text/plain' }));
    else dt.setData('text/plain', 'some words');
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [type, files]);
  const zone = () => ev(() => document.querySelector('main.convo .drop-zone')?.textContent ?? null);

  // Control first: words dragged over the transcript show no outline.
  await drag('dragenter', false);
  await new Promise((r) => setTimeout(r, 300));
  const words = await zone();
  await drag('dragleave', false);
  // Files dragged over the transcript show it, with room for four.
  await drag('dragenter', true);
  await until(async () => (await zone()) !== null, 3000, 'the drop outline').catch(() => {});
  const shown = await zone();
  await drag('dragleave', true);
  await until(async () => (await zone()) === null, 3000, 'the outline to go').catch(() => {});
  const gone = await zone();
  check('a dragenter carrying Files over the transcript shows the drop outline saying Drop to add to your message and 4 more fit, and a dragleave hides it; control: a dragenter carrying only text/plain shows nothing',
    words === null && /Drop to add to your message/.test(shown ?? '') && /4 more fit/.test(shown ?? '') && gone === null, { words, shown, gone });
}
