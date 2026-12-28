// Mark up's Done on a message already holding four (MarkUp.tsx, Viewer.tsx, Composer.tsx): four 120x80
// pictures dropped on the conversation wait in the composer; a press on the first opens the viewer on
// it, Mark up, a drag, Done. The viewer stays open in mark-up, a line says the message holds four,
// Undo is still enabled and four still wait. Control: one taken out, three wait; the same picture,
// Mark up, a drag, Done: the viewer closes and a fourth chip "full-1 marked.png" waits. Before, Done
// closed the viewer and let the strokes go, then the composer refused the copy: the drawing was lost.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupNoZoom).
const NAMES = ['full-1.png', 'full-2.png', 'full-3.png', 'full-4.png'];

/** What the viewer shows once Done has its answer: the line, the viewer gone, or Done to press again. The browser makes the
 *  copy when it has time, on a busy Mac more than 3 s after the press. Until then Done is off and there is no line, which says nothing yet. */
export async function afterDone(seen, until) {
  let s = null, busy = false;
  await until(async () => {
    s = await seen();
    busy ||= !!s.done?.disabled;
    return !s.open || !!s.said || (busy && s.done?.disabled === false);
  }, 15000, 'Done to have its answer').catch(() => {});
  return s;
}

export async function markupFull({ check, precondition, ev, open, base, until, stub, click, page }) {
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const chips = () => ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')));
  const back = () => ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click());
  const clear = () => ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
  try {
    stub.rows = [];
    await open(`${base}/`);
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
    await clear();
    // Four 120x80 pictures, each its own shade, drawn in the page and dropped on the transcript.
    await ev(async (names) => {
      const dt = new DataTransfer();
      for (const [i, n] of names.entries()) {
        const c = document.createElement('canvas');
        c.width = 120; c.height = 80;
        const g = c.getContext('2d');
        g.fillStyle = `rgb(255, 255, ${255 - i * 20})`;
        g.fillRect(0, 0, 120, 80);
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
        dt.items.add(new File([blob], n, { type: 'image/png' }));
      }
      document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, NAMES);
    await until(async () => (await chips()).length === 4, 5000, 'the four dropped pictures').catch(() => {});
    const four = await chips();
    precondition('four dropped pictures wait in the composer', four.join() === NAMES.join(), { four });

    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      const word = (w) => { const b = [...(d?.querySelectorAll('.markup-tools button') ?? [])].find((x) => x.textContent === w); return b ? { at: mid(b), disabled: b.disabled ? 'and drops the focus' : b.getAttribute('aria-disabled') === 'true' } : null; };
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        caption: d?.querySelector('.viewer-caption')?.textContent ?? null,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        undo: word('Undo'),
        done: word('Done'),
        said: d?.querySelector('.markup-said')?.textContent ?? null,
        focus: document.activeElement?.closest('.markup-tools') ? document.activeElement.textContent : null,
      };
    });
    // Open the first waiting picture, Mark up, drag across it.
    const markFirst = async () => {
      const at = await ev(() => { const r = document.querySelector('.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
      if (!at) return null;
      await click(...at);
      await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
      const s = await seen();
      if (!s.mark) return s;
      await click(...s.mark);
      await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
      const c = (await seen()).canvas;
      if (!c) return seen();
      const y = c.y + c.h / 2;
      await button('mouseMoved', c.x + c.w * 0.2, y);
      await button('mousePressed', c.x + c.w * 0.2, y);
      for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
      await button('mouseReleased', c.x + c.w * 0.8, y);
      return seen();
    };

    const drawn = await markFirst();
    precondition('the viewer opens on the first waiting picture; Mark up and a drag enable Done',
      drawn?.open && drawn.caption === `${NAMES[0]} · 1 / 4` && !!drawn.canvas && drawn.done?.disabled === false, { drawn });
    await click(...drawn.done.at);
    const full = await afterDone(seen, until);
    const still = await chips();
    check('four waiting, Done on a marked picture: the viewer stays in mark-up, a line says the message holds four, Undo is still enabled, Done has the focus and four still wait (before, the viewer closed and the drawing was lost)',
      full.open && !!full.canvas && /holds four/.test(full.said ?? '') && full.undo?.disabled === false && full.focus === 'Done' && still.join() === NAMES.join(), { full, still });

    // Enter held on Done, which has the focus: one copy for the press, none for its repeats. A repeat comes only when Done has answered, as one
    // that finds it at work makes no copy anyway. Control: let go and pressed again, it makes one more.
    await ev(() => { const real = HTMLCanvasElement.prototype.toBlob; window.__copies = { n: 0, back: () => { HTMLCanvasElement.prototype.toBlob = real; } }; HTMLCanvasElement.prototype.toBlob = function (...a) { window.__copies.n++; return real.apply(this, a); }; });
    const enter = (type, autoRepeat = false) => page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r', autoRepeat }) });
    const copies = () => ev(() => window.__copies.n);
    const answered = () => until(async () => { const s = await seen(); return s.done?.disabled === false && !!s.said; }, 15000, 'Done to have its answer').catch(() => {});
    await enter('keyDown'); await answered();
    const held = { first: await copies() };
    for (let i = 0; i < 4; i++) { await enter('keyDown', true); await answered(); }
    await enter('keyUp'); held.repeats = await copies();
    await enter('keyDown'); await enter('keyUp'); await answered();
    Object.assign(held, { again: await copies(), focus: (await seen()).focus });
    await ev(() => window.__copies.back());
    check('Enter held on Done with a full message makes one copy, not one at each repeat, and Done keeps the focus (control: let go and pressed again, it makes one more)',
      held.first === 1 && held.repeats === 1 && held.again === 2 && held.focus === 'Done', { held });

    // Control: one taken out, three wait; Done closes the viewer and the copy waits as the fourth.
    await back();
    await until(async () => !(await seen()).open, 3000, 'the viewer to close').catch(() => {});
    await ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove')].at(-1)?.click());
    await until(async () => (await chips()).length === 3, 3000, 'three to wait').catch(() => {});
    const three = await chips();
    precondition('one taken out, three wait', three.join() === NAMES.slice(0, 3).join(), { three });
    const again = await markFirst();
    precondition('the first waiting picture in mark-up again, Done enabled', again?.open && again.done?.disabled === false, { again });
    await click(...again.done.at);
    await until(async () => !(await seen()).open && (await chips()).length === 4, 15000, 'the copy to wait').catch(() => {});
    const after = await seen();
    const taken = await chips();
    check('control: with three waiting, Done closes the viewer and a fourth chip "full-1 marked.png" waits',
      !after.open && taken.join() === [...NAMES.slice(0, 3), 'full-1 marked.png'].join(), { after, taken });
  } finally {
    await back().catch(() => {});
    await clear().catch(() => {});
  }
}
