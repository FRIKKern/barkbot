// Mark up's Done leaves the focus in Prompt (Viewer.tsx marked): a stored message with one 120x80
// white picture; the tile opens the viewer, Mark up, a drag across the picture, Done. The viewer is
// gone, the marked copy waits in the conversation's composer and the focus is in that composer's
// .prompt, beside it. Control: the tile, then Back to chat without marking, gives the focus back to
// the picture tile. Before, Done's close handed the focus to the tile too, away from the copy.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupKept).
import { createHash } from 'node:crypto';
import { afterDone } from './markup-full.mjs';

const NAME = 'focus.png';

export async function markupDoneFocus({ check, precondition, ev, open, base, until, stub, click, session, page }) {
  const id = createHash('sha256').update(`markup done focus ${NAME}`).digest('hex');
  const button = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  try {
    stub.rows = [];
    await open(`${base}/`);
    const data = await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 80); return c.toDataURL('image/png').split(',')[1]; });
    const bytes = Buffer.from(data, 'base64');
    stub.pictures.set(`${session}/${id}`, { data, media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to mark up and write about', attachments: [{ id, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const mid = (el) => { const r = el?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
      const canvas = d?.querySelector('.markup-canvas');
      const r = canvas?.getBoundingClientRect();
      const img = d?.querySelector('.viewer-stage img');
      const a = document.activeElement;
      const done = d && [...d.querySelectorAll('.markup-tools button')].find((x) => x.textContent === 'Done');
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        mark: mid(d?.querySelector('[aria-label="Mark up image"]')),
        back: mid(d?.querySelector('[aria-label="Back to chat"]')),
        canvas: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
        done: done ? { at: mid(done), disabled: done.disabled || done.getAttribute('aria-disabled') === 'true' } : null,
        said: d?.querySelector('.markup-said')?.textContent ?? null,
        waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
        inPrompt: !!a?.matches('.convo > .composer-wrap .prompt'),
        onTile: !!a?.matches('.turn-attached .picture-tiles .tile-open'),
        focus: a ? `${a.tagName.toLowerCase()}.${a.className}` : null,
      };
    });
    const opened = async () => {
      await click(...at);
      await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
      return seen();
    };

    // Control: Back to chat without marking gives the focus back to the picture tile.
    const first = await opened();
    precondition('the tile opens the viewer on the loaded picture', first.open && first.loaded && !!first.back, { first });
    await click(...first.back);
    await until(async () => !(await seen()).open, 3000, 'the viewer to close').catch(() => {});
    const back = await seen();
    check('control: the tile, then Back to chat without marking: the viewer is gone and the focus is back on the picture tile',
      !back.open && back.onTile && !back.inPrompt && back.waiting.length === 0, { back });

    // Mark up, a drag across the picture, Done.
    const again = await opened();
    precondition('the tile opens the viewer again with Mark up', again.open && again.loaded && !!again.mark, { again });
    await click(...again.mark);
    await until(async () => !!(await seen()).canvas, 3000, 'the mark-up canvas').catch(() => {});
    const c = (await seen()).canvas;
    precondition('Mark up lays its canvas over the picture', !!c && c.w > 0, { c });
    const y = c.y + c.h / 2;
    await button('mouseMoved', c.x + c.w * 0.2, y);
    await button('mousePressed', c.x + c.w * 0.2, y);
    for (let i = 1; i <= 10; i++) await button('mouseMoved', c.x + c.w * (0.2 + 0.06 * i), y);
    await button('mouseReleased', c.x + c.w * 0.8, y);
    const drawn = await seen();
    precondition('after the drag Done is enabled', !!drawn.done && !drawn.done.disabled, { drawn });
    await click(...drawn.done.at);
    // Give Done time to make the PNG. The composer can still be reading it when the viewer closes.
    const answer = await afterDone(seen, until);
    if (answer && !answer.open && !answer.waiting.length) {
      await until(async () => (await seen()).waiting.length > 0, 5000, 'the marked copy to wait').catch(() => {});
    }
    const after = await seen();
    check('Mark up, a drag across the picture, Done: the viewer is gone, the marked copy waits in the composer and the focus is in .prompt (it was on the picture tile before)',
      !after.open && after.waiting.length === 1 && after.waiting[0] === 'focus marked.png' && after.inPrompt && !after.onTile, { after });
  } finally {
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click()).catch(() => {});
    await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click())).catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
