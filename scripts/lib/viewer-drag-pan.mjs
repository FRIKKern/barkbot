// A zoomed picture pans by a pointer drag, and the drag's click does not fit it back (A2): the
// 2000x1500 picture zoomed, dragged 300 px left, scrolls its stage about 300 px right and still reads
// "Zoom out". Control: a press without moving fits it back. Then use distinct touch pointers on
// the picture and Prompt, including a cancellation and closing the viewer with a finger still down.
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

export async function viewerDragPan({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pic = png(2000, 1500);
  const id = createHash('sha256').update('viewer drag pan large.png').digest('hex');
  const path = `${session}/${id}`, rows = stub.rows, previous = stub.pictures.get(path);
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
  const showing = () => ev(() => !!document.querySelector('[role=dialog].viewer'));
  // A detached stage cannot scroll. Count the actual window listeners before and after Escape.
  const listeners = async () => {
    const { result } = await page.send('Runtime.evaluate', { includeCommandLineAPI: true, returnByValue: true,
      expression: `['pointermove', 'pointerup', 'pointercancel'].map(type => (getEventListeners(window)[type] || []).length)` });
    precondition('window pointer listener counts available', result.value?.length === 3 && result.value.every(Number.isInteger), result);
    return result.value;
  };
  try {
    stub.pictures.set(path, { data: pic.toString('base64'), media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a large picture to drag', attachments: [{ id, media_type: 'image/png', byte_size: pic.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'large.png' }] }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile');
    const at = await tile();
    precondition('the picture tile before opening the viewer', at && !await showing(), at);
    await click(...at);
    // The picture's label and width, the stage's scroll, and the stage's middle to press and drag from.
    const seen = () => ev(() => {
      const st = document.querySelector('[role=dialog].viewer .viewer-stage');
      const img = st?.querySelector('img');
      if (!st || !img || !img.complete || !img.naturalWidth) return null;
      const s = st.getBoundingClientRect();
      return { alt: img.alt, label: img.getAttribute('aria-label'), zoomed: st.classList.contains('zoomed'), width: Math.round(img.getBoundingClientRect().width),
        clicked: st.hasAttribute('data-drag-click'), hit: document.elementFromPoint(s.x + s.width / 2, s.y + s.height / 2) === img,
        left: Math.round(st.scrollLeft), room: st.scrollWidth - st.clientWidth, mid: [s.x + s.width / 2, s.y + s.height / 2] };
    });
    const settle = async (want) => {
      let v;
      await until(async () => { v = await seen(); return v?.alt === 'large.png' && want(v); }, 10000, 'the picture');
      return v;
    };
    const enlarge = async () => {
      const fitted = await settle((v) => v.label === 'Zoom in' && !v.zoomed && v.width < 2000 && v.hit);
      await click(...fitted.mid);
      await settle((v) => v.zoomed);
      await ev(() => { document.querySelector('[role=dialog].viewer .viewer-stage').scrollLeft = 0; });
      const zoomed = await seen();
      precondition('the 2000x1500 picture zoomed in the viewer, "Zoom out", its stage at its left edge with room to scroll 300 px',
        zoomed?.zoomed && zoomed.hit && zoomed.label === 'Zoom out' && zoomed.width === 2000 && zoomed.left === 0 && zoomed.room >= 320, { fitted, zoomed });
      return zoomed;
    };
    const zoomed = await enlarge();
    const [x, y] = zoomed.mid;
    await mouse('mouseMoved', x, y, 0);
    const before = await seen();
    precondition('mouse over the enlarged picture before dragging, no drag click yet', before?.hit && before.zoomed && before.left === 0 && !before.clicked, before);
    // React stops the drag's click on the way down. See it at the window, before that guard.
    let dragged;
    try {
      await ev(() => {
        const stage = document.querySelector('.viewer-stage');
        window.viewerDragClick = (e) => {
          if (e.isTrusted && e.target === stage.querySelector('img')) stage.setAttribute('data-drag-click', '');
        };
        window.addEventListener('click', window.viewerDragClick, true);
      });
      try {
        await mouse('mousePressed', x, y, 1);
        for (let i = 1; i <= 10; i++) await mouse('mouseMoved', x - 30 * i, y, 1);
      } finally {
        await mouse('mouseReleased', x - 300, y, 0);
      }
      dragged = await settle((v) => v.clicked);
    } finally {
      await ev(() => {
        window.removeEventListener('click', window.viewerDragClick, true);
        delete window.viewerDragClick;
        document.querySelector('.viewer-stage')?.removeAttribute('data-drag-click');
      });
    }
    check('a zoomed 2000x1500 picture dragged 300 px left: its stage\'s scrollLeft grows by about 300 and it still reads "Zoom out" (the drag\'s click does not fit it back)',
      dragged?.zoomed === true && dragged.label === 'Zoom out' && Math.abs(dragged.left - 300) <= 4, { zoomed, dragged });
    precondition('the enlarged picture still under the next press', dragged.hit && dragged.zoomed && dragged.label === 'Zoom out', dragged);
    await click(...dragged.mid);
    const pressed = await settle((v) => v.label === 'Zoom in');
    check('control: a press without moving on the zoomed picture fits it back, "Zoom in"',
      pressed?.zoomed === false && pressed.label === 'Zoom in' && pressed.width < 2000, { dragged, pressed });
    await enlarge();
    const idle = await listeners();
    const touches = await ev(() => {
      const stage = document.querySelector('[role=dialog].viewer .viewer-stage');
      const img = stage.querySelector('img'), prompt = document.querySelector('.viewer-composer .prompt');
      const box = prompt.getBoundingClientRect(), area = stage.getBoundingClientRect();
      const x = Math.round(box.x + box.width / 2), y = Math.round(area.y + area.height / 2);
      const send = (target, type, pointerId, dx, start) => {
        const clientX = x + dx, clientY = target === img ? y : box.y + box.height / 2;
        if (type === 'pointerdown' && (stage.scrollLeft !== start || !target.contains(document.elementFromPoint(clientX, clientY)) ||
          img.getAttribute('aria-label') !== 'Zoom out' || !stage.classList.contains('zoomed'))) throw new Error(`unexpected start for finger ${pointerId}: ${stage.scrollLeft}`);
        const event = new PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId, clientX, clientY,
          button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0 });
        let arrived = false;
        const observe = (e) => { if (e === event) arrived = true; };
        window.addEventListener(type, observe);
        try { target.dispatchEvent(event); } finally { window.removeEventListener(type, observe); }
        if (!arrived) throw new Error(`finger ${pointerId}: ${type} did not reach window`);
        return stage.scrollLeft;
      };
      // Prove the first drag works, return to the edge, cancel, then move just two pixels in Prompt.
      send(img, 'pointerdown', 11, 100, 0);
      const first = send(img, 'pointermove', 11, 60);
      send(img, 'pointermove', 11, 100);
      send(img, 'pointercancel', 11, 100);
      send(prompt, 'pointerdown', 12, -98, 0);
      const cancelled = send(prompt, 'pointermove', 12, -100);
      send(prompt, 'pointerup', 12, -100);
      stage.scrollLeft = 0;
      send(img, 'pointerdown', 13, 100, 0);
      const fresh = send(img, 'pointermove', 13, 30);
      send(img, 'pointerup', 13, 30);
      // Reusing the same id outside the picture must not revive a released drag.
      send(prompt, 'pointerdown', 13, -98, 70);
      const released = send(prompt, 'pointermove', 13, -100);
      send(prompt, 'pointerup', 13, -100);
      stage.scrollLeft = 0;
      send(img, 'pointerdown', 14, 100, 0);
      send(img, 'pointerdown', 15, 50, 0);
      const other = send(img, 'pointermove', 15, 20);
      send(img, 'pointerup', 15, 20);
      const owner = send(img, 'pointermove', 14, 40);
      send(img, 'pointerup', 14, 40);
      stage.scrollLeft = 0;
      send(img, 'pointerdown', 16, 100, 0);
      send(prompt, 'pointerdown', 17, 0, 0);
      send(prompt, 'pointercancel', 17, 0);
      const held = send(img, 'pointermove', 16, 10);
      return { first, cancelled, fresh, released, other, owner, held, label: img.getAttribute('aria-label') };
    });
    check('a real pan precedes cancellation and a fresh drag works afterwards', touches.first === 40 && touches.fresh === 70, touches);
    check('after cancellation a new finger moving in Prompt leaves the picture at the edge', touches.cancelled === 0, touches);
    check('after release the same pointer id in Prompt leaves the picture in place', touches.released === 70, touches);
    check('a second finger on the picture neither pans it nor ends the first drag', touches.other === 0 && touches.owner === 60, touches);
    const active = await listeners();
    precondition('another finger cancelled, the original still dragging before Escape',
      touches.held === 90 && touches.label === 'Zoom out' && active[0] > idle[0] && active[1] > idle[1] && await showing(), { touches, idle, active });
    await key('Escape');
    await until(async () => !await showing(), 10000, 'the viewer to close during the drag');
    const closed = await listeners();
    check('closing mid-drag removes the window move, up and cancel listeners', closed.every((n, i) => n === idle[i]), { idle, active, closed });
  } finally {
    stub.rows = rows;
    if (previous === undefined) stub.pictures.delete(path);
    else stub.pictures.set(path, previous);
    await ev(() => {
      for (let pointerId = 11; pointerId <= 17; pointerId++) window.dispatchEvent(new PointerEvent('pointerup', { pointerId, pointerType: 'touch' }));
    });
    if (await showing()) await key('Escape');
  }
}
