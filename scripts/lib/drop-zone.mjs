// Files dragged over the conversation (main.convo) show a dashed outline saying the drop will be taken
// and how many more fit; a dragleave hides it. Before, nothing showed that a drop off the box is taken.
// Control: a drag carrying only words (text/plain) shows nothing.
// What the files are held over can go from the page meanwhile (the bot's working line, as its answer comes). Its dragleave is then
// heard by nobody, and a count of enters and leaves never came down again: the outline stayed with nothing dragged. Tried twice:
// with events of the page's own, and with a drag of Chrome's own, so that it is Chrome that says what is heard.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside dropAnywhere).
import { fileURLToPath } from 'node:url';

export async function dropZone({ check, precondition, ev, open, base, until, stub, page }) {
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

  // Two places in the conversation, one inside the other. Each step is an event on one of them, or its going; then what shows.
  const steps = (list) => ev(async (list) => {
    const at = (window.__places ??= {}); // kept from one call to the next: what came in one is there, or gone, in the next
    Object.assign(at, { log: document.querySelector('.convo [role=log]'), out: document.body });
    const seen = [];
    for (const [what, name] of list) {
      if (what === 'comes') { at[name] = document.createElement('div'); at.log.append(at[name]); }
      else if (what === 'goes') at[name].remove();
      else {
        const dt = new DataTransfer(); dt.items.add(new File(['hi'], 'note.txt', { type: 'text/plain' }));
        at[name].dispatchEvent(new DragEvent(what, { bubbles: true, cancelable: true, dataTransfer: dt }));
      }
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30))); // drawn, however busy the machine is
      seen.push(!!document.querySelector('.convo .drop-zone'));
    }
    return seen;
  }, list);
  // Control: from one place to the next, enter before leave, as a browser does it: it stays all the way, and goes with the last.
  const crossed = await steps([['comes', 'line'], ['dragenter', 'line'], ['dragenter', 'log'], ['dragleave', 'line'], ['dragenter', 'line'], ['dragleave', 'log'], ['dragleave', 'line']]);
  // The line goes while the files are over it: they are over the transcript then, and it stays, till they leave that.
  const under = await steps([['dragenter', 'line'], ['goes', 'line'], ['dragenter', 'log'], ['dragleave', 'line'], ['dragleave', 'log']]);
  // The same, and they go straight to another part of the page.
  const beside = await steps([['comes', 'line'], ['dragenter', 'line'], ['goes', 'line'], ['dragenter', 'out']]);
  await steps([['dragend', 'out']]); // nothing is left for what runs next
  check('files dragged over a line that goes from the page meanwhile: the outline stays while they are over the conversation, and goes as they leave it, for nothing or for another part of the page; control: from one place in it to the next it stays',
    JSON.stringify(crossed) === '[false,true,true,true,true,true,false]' && JSON.stringify(under) === '[true,true,true,true,false]' && JSON.stringify(beside) === '[false,true,true,false]', { crossed, under, beside });

  // Chrome's own drag: a file (this one) held still over a place that goes, then moved on to the list of bots. Nothing is dropped.
  // Not taken out of the window: DevTools has no word for that. Its dragCancel ends a drag where it began, and this one began outside
  // the page, so nobody in the page hears of it. A leave for nothing is among the page's own events above.
  const spot = await ev(() => {
    const convo = document.querySelector('main.convo'), r = convo.getBoundingClientRect(), x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
    const rail = document.querySelector('aside.rail').getBoundingClientRect(), beside = { x: Math.round(rail.x + rail.width / 2), y };
    const outside = !!document.elementFromPoint(beside.x, beside.y)?.closest('aside.rail'); // before the place below covers it
    const over = document.createElement('div');
    over.id = 'goes-under-the-drag'; over.style.cssText = 'position:fixed;inset:0;z-index:99';
    convo.append(over);
    window.__heard = [];
    window.__hears = (e) => window.__heard.push(`${e.type} ${e.target === over ? 'what goes' : convo.contains(e.target) ? 'the conversation' : 'the list of bots'}`);
    for (const t of ['dragenter', 'dragleave']) window.addEventListener(t, window.__hears, true);
    return { x, y, beside, hit: document.elementFromPoint(x, y) === over && outside };
  });
  const real = async (type, { x, y } = spot) => { await page.send('Input.dispatchDragEvent', { type, x, y, data: { items: [], files: [fileURLToPath(import.meta.url)], dragOperationsMask: 1 } }); };
  const own = { spot };
  try {
    await real('dragEnter');
    await until(async () => (await zone()) !== null, 3000, 'the outline of a real drag').catch(() => {});
    own.over = await zone();
    await ev(() => document.querySelector('#goes-under-the-drag').remove());
    await real('dragOver');
    await until(() => ev(() => window.__heard.length > 1), 3000, 'what is under the pointer now').catch(() => {});
    own.still = await zone();
    await real('dragOver', spot.beside);
    await until(async () => (await zone()) === null, 3000, 'the outline to go').catch(() => {});
    own.gone = await zone();
  } catch (e) {
    own.threw = String(e?.message ?? e);
  }
  own.heard = await ev(() => {
    for (const t of ['dragenter', 'dragleave']) window.removeEventListener(t, window.__hears, true);
    document.querySelector('#goes-under-the-drag')?.remove();
    return window.__heard;
  });
  await real('dragCancel').catch(() => {}); // Chrome's drag is over before the next rule
  precondition('a drag of Chrome\'s own shows the outline, and nobody hears it leave what went from under it', spot.hit && !!own.over && JSON.stringify(own.heard) === '["dragenter what goes","dragenter the conversation","dragenter the list of bots","dragleave the conversation"]', own);
  check('a real file held over a place that goes, then moved on to the list of bots: the outline stays till then, and goes',!!own.over && !!own.still && own.gone === null && !own.threw, own);
  if (own.gone !== null) await steps([['dragend', 'out']]);
}
