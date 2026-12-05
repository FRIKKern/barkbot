// A zoomed picture pans by a pointer drag, and the drag's click does not fit it back (A2): the
// 2000x1500 picture zoomed, dragged 300 px left, scrolls its stage about 300 px right and still reads
// "Zoom out". Control: a press without moving fits it back. (Nothing dragged before, so a broken pan
// or click guard in Viewer.tsx would have shipped unseen.) Run on the live page against the
// stand-in Barkpark (behaviour.mjs, after zoomMiddle).
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

export async function viewerDragPan({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pic = png(2000, 1500);
  const id = createHash('sha256').update('viewer drag pan large.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: pic.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a large picture to drag', attachments: [{ id, media_type: 'image/png', byte_size: pic.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'large.png' }] }];
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    // The picture's label and width, the stage's scroll, and the stage's middle to press and drag from.
    const seen = () => ev(() => {
      const st = document.querySelector('[role=dialog].viewer .viewer-stage');
      const img = st?.querySelector('img');
      if (!st || !img || !img.complete || !img.naturalWidth) return null;
      const s = st.getBoundingClientRect();
      return { alt: img.alt, label: img.getAttribute('aria-label'), zoomed: st.classList.contains('zoomed'), width: Math.round(img.getBoundingClientRect().width),
        left: Math.round(st.scrollLeft), room: st.scrollWidth - st.clientWidth, mid: [s.x + s.width / 2, s.y + s.height / 2] };
    });
    const settle = (want) => until(async () => { const v = await seen(); return v && v.alt === 'large.png' && want(v); }, 5000, 'the picture').catch(() => {}).then(seen);
    const fitted = await settle((v) => v.label === 'Zoom in');
    if (fitted) await click(...fitted.mid);
    let zoomed = await settle((v) => v.zoomed);
    // From the stage's left edge, so a 300 px drag has room to scroll.
    if (zoomed) { await ev(() => { document.querySelector('[role=dialog].viewer .viewer-stage').scrollLeft = 0; }); zoomed = await seen(); }
    precondition('the 2000x1500 picture zoomed in the viewer, "Zoom out", its stage at its left edge with room to scroll 300 px',
      zoomed?.label === 'Zoom out' && zoomed.width === 2000 && zoomed.left === 0 && zoomed.room >= 320, { fitted, zoomed });
    const [x, y] = zoomed.mid;
    await mouse('mouseMoved', x, y, 0);
    await mouse('mousePressed', x, y, 1);
    for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', x - 30 * i, y, 1); await pause(16); }
    await mouse('mouseReleased', x - 300, y, 0);
    await pause(150);
    const dragged = await seen();
    check('a zoomed 2000x1500 picture dragged 300 px left: its stage\'s scrollLeft grows by about 300 and it still reads "Zoom out" (the drag\'s click does not fit it back)',
      dragged?.zoomed === true && dragged.label === 'Zoom out' && Math.abs(dragged.left - 300) <= 4, { zoomed, dragged });
    if (dragged) await click(...dragged.mid);
    const pressed = await settle((v) => v.label === 'Zoom in');
    check('control: a press without moving on the zoomed picture fits it back, "Zoom in"',
      pressed?.zoomed === false && pressed.label === 'Zoom in' && pressed.width < 2000, { dragged, pressed });
    await key('Escape');
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
