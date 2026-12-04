// Command+scroll and a pinch (a wheel with ctrlKey) zoom the viewer's picture about the pointer: over the
// 64 px stand-in, one Ctrl wheel step up draws it wider than 64 with a % pill, the point under the
// pointer kept; over a 3000x400 picture, a Command wheel step with the pointer a quarter across keeps
// that point within 2 px, the stage scrolling under it. Control: the same wheel with no modifier keeps
// the 64 px picture at 64 with no pill. Run on the live page against the stand-in Barkpark
// (behaviour.mjs, right after viewerZoomSteps).
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

const CTRL = 2, META = 4;

export async function viewerWheelZoom({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pics = [['small.png', png(64, 64)], ['wide.png', png(3000, 400)]];
  const ids = pics.map(([n]) => createHash('sha256').update(`viewer wheel zoom ${n}`).digest('hex'));
  pics.forEach(([, b], i) => stub.pictures.set(`${session}/${ids[i]}`, { data: b.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a small and a wide picture', attachments: pics.map(([name, b], i) => ({ id: ids[i], media_type: 'image/png', byte_size: b.length, url: `/v1/chat/sessions/${session}/attachments/${ids[i]}`, name })) }];
  const wheel = async (x, y, modifiers) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -100, modifiers });
  };
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    const img = d?.querySelector('.viewer-stage img');
    if (!img || !img.complete || !img.naturalWidth) return null;
    const r = img.getBoundingClientRect();
    return { name: img.getAttribute('alt'), x: r.x, y: r.y, w: r.width, h: r.height, width: Math.round(r.width), pill: d.querySelector('.viewer-zoom')?.textContent ?? null };
  });
  const settle = (want, what) => until(async () => { const v = await seen(); return v && want(v); }, 5000, what).catch(() => {}).then(seen);
  // How far the picture's point that sat under (px, py) in `was` now is from (px, py) in `now`.
  const drift = (was, now, px, py) => {
    if (!was || !now || !was.w || !was.h) return null;
    const fx = (px - was.x) / was.w, fy = (py - was.y) / was.h;
    return Math.hypot(now.x + fx * now.w - px, now.y + fy * now.h - py);
  };
  const openTile = async (n) => {
    const tile = () => ev((n) => { const r = document.querySelectorAll('.turn-attached .picture-tiles .tile-open')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
  };
  try {
    await open(`${base}/`);
    await openTile(0);
    const fitted = await settle((v) => v.name === 'small.png' && v.width === 64, 'the fitted picture');
    precondition('the viewer opens at the 64 px picture, fitted at 64 with no pill', fitted?.width === 64 && fitted.pill === null, { fitted });
    const px = fitted.x + fitted.w / 2, py = fitted.y + fitted.h / 2;
    await wheel(px, py, 0);
    await new Promise((ok) => setTimeout(ok, 400));
    const plain = await seen();
    check('control: a plain wheel over the 64 px picture keeps it 64 with no pill', plain?.width === 64 && plain.pill === null, { plain });
    await wheel(px, py, CTRL);
    const up = await settle((v) => v.width > 64 && v.pill !== null, 'wider');
    const moved = drift(plain, up, px, py);
    check('a Ctrl wheel step up over the 64 px picture draws it wider than 64 with a % pill, the point under the pointer moving 2 px at most',
      up?.width > 64 && /^\d+%$/.test(up.pill ?? '') && moved !== null && moved <= 2, { up, moved });
    await key('Escape');
    await until(() => ev(() => !document.querySelector('[role=dialog].viewer')), 5000, 'the viewer closed').catch(() => {});
    await openTile(1);
    const wide = await settle((v) => v.name === 'wide.png' && v.w > 0 && v.pill === null, 'the fitted wide picture');
    precondition('the viewer opens at the wide picture, fitted narrower than its 3000 with no pill', wide?.name === 'wide.png' && wide.w < 3000 && wide.pill === null, { wide });
    const qx = wide.x + wide.w / 4, qy = wide.y + wide.h / 2;
    await wheel(qx, qy, META);
    const big = await settle((v) => v.w > wide.w * 1.5, 'zoomed');
    const kept = drift(wide, big, qx, qy);
    check('a Command wheel step over the wide picture a quarter across zooms it about the pointer: that point moves 2 px at most',
      big?.w > wide.w * 1.5 && kept !== null && kept <= 2, { wide, big, kept });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
