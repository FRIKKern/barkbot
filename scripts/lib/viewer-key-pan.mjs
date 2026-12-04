// A zoomed picture in the viewer pans with the arrow keys (its stage cannot take the focus): the
// 2000x1500 picture zoomed, Right scrolls its stage right and the line still reads "1 / 2"; 0 fits it
// and Right then shows 2 / 2. Control: Right on the fitted picture steps at once. (Before, every
// arrow stepped pictures and dropped the zoom, so nothing past a zoomed picture's first screen could
// be seen from the keyboard.) Run on the live page against the stand-in Barkpark (behaviour.mjs,
// after viewerDragPan).
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

export async function viewerKeyPan({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pics = [['large.png', png(2000, 1500)], ['small.png', png(64, 64)]];
  const ids = pics.map(([n]) => createHash('sha256').update(`viewer key pan ${n}`).digest('hex'));
  pics.forEach(([, pic], i) => stub.pictures.set(`${session}/${ids[i]}`, { data: pic.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two pictures to pan', attachments: pics.map(([name, pic], i) => ({ id: ids[i], media_type: 'image/png', byte_size: pic.length, url: `/v1/chat/sessions/${session}/attachments/${ids[i]}`, name })) }];
  const zero = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '0', code: 'Digit0', windowsVirtualKeyCode: 48, text: '0' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '0', code: 'Digit0', windowsVirtualKeyCode: 48 });
  };
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const st = d?.querySelector('.viewer-stage');
      const img = st?.querySelector('img');
      if (!st || !img || !img.complete || !img.naturalWidth) return null;
      const s = st.getBoundingClientRect();
      return { line: d.querySelector('.viewer-caption')?.textContent ?? null, label: img.getAttribute('aria-label'), zoomed: st.classList.contains('zoomed'),
        left: Math.round(st.scrollLeft), room: st.scrollWidth - st.clientWidth, mid: [s.x + s.width / 2, s.y + s.height / 2] };
    });
    const settle = (want, what) => until(async () => { const v = await seen(); return v && want(v); }, 5000, what).catch(() => {}).then(seen);
    const first = await settle((v) => v.line === 'large.png · 1 / 2' && v.label === 'Zoom in', 'the fitted large picture');
    precondition('the viewer opens at the 2000x1500 picture, fitted, "large.png · 1 / 2"', first?.label === 'Zoom in', { first });
    await key('ArrowRight');
    const stepped = await settle((v) => v.line === 'small.png · 2 / 2', '2 / 2');
    check('control: Right on the fitted picture steps at once to "small.png · 2 / 2"', stepped?.line === 'small.png · 2 / 2', { stepped });
    await key('ArrowLeft');
    const back = await settle((v) => v.line === 'large.png · 1 / 2' && v.label === 'Zoom in', 'back at 1 / 2');
    if (back) await click(...back.mid);
    let zoomed = await settle((v) => v.zoomed && v.label === 'Zoom out', 'zoomed');
    if (zoomed) { await ev(() => { document.querySelector('[role=dialog].viewer .viewer-stage').scrollLeft = 0; }); zoomed = await seen(); }
    precondition('the 2000x1500 picture zoomed, "Zoom out", its stage at its left edge with room to scroll',
      zoomed?.label === 'Zoom out' && zoomed.left === 0 && zoomed.room >= 100, { back, zoomed });
    await key('ArrowRight');
    const panned = await settle((v) => v.left > 0 || v.line !== 'large.png · 1 / 2', 'the pan');
    check('the zoomed 2000x1500 picture, Right: its stage\'s scrollLeft grows and the line still reads "large.png · 1 / 2", still zoomed (every arrow stepped pictures before)',
      panned?.left > 0 && panned.line === 'large.png · 1 / 2' && panned.label === 'Zoom out', { zoomed, panned });
    await zero();
    const fitted = await settle((v) => v.label === 'Zoom in' && !v.zoomed, 'fitted by 0');
    await key('ArrowRight');
    const next = await settle((v) => v.line === 'small.png · 2 / 2', '2 / 2 after 0');
    check('0 fits the zoomed picture, and Right then shows "small.png · 2 / 2"', fitted?.label === 'Zoom in' && next?.line === 'small.png · 2 / 2', { fitted, next });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
