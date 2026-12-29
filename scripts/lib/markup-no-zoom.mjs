// While marking up, Command+scroll and a pinch (a wheel with ctrlKey) zoom nothing (Viewer.tsx): a
// stored message with one 120x80 white picture; Mark up, then a Ctrl wheel step up on the stage's
// margin beside the picture. The picture keeps its fitted 120x80 and the mark-up canvas box still
// equals the picture's box, so strokes land where they are drawn. Control: Escape leaves mark-up, the
// same wheel zooms the picture past 100%. Before, the wheel zoomed the picture under the canvas, which
// is placed from the picture's box, and the two drifted apart.
// Shift+Tab from Red pen skips the picture while drawing. The accessibility tree used to offer the
// same dead Zoom in button. After Escape the button is back and Enter zooms again.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after markupKept).
import { createHash } from 'node:crypto';

const NAME = 'no-zoom.png';
const CTRL = 2;

export async function markupNoZoom({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const id = createHash('sha256').update(`markup no zoom ${NAME}`).digest('hex');
  const rows = stub.rows, address = `${session}/${id}`;
  precondition('the picture belongs to this run', !stub.pictures.has(address), { id });
  try {
    stub.rows = [];
    await open(`${base}/`);
    const data = await ev(() => { const c = document.createElement('canvas'); c.width = 120; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 120, 80); return c.toDataURL('image/png').split(',')[1]; });
    const bytes = Buffer.from(data, 'base64');
    stub.pictures.set(address, { data, media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture to mark up', attachments: [{ id, media_type: 'image/png', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile');
    const at = await tile();
    precondition('the stored row shows its picture tile outside the viewer', !!at && await ev(() => !document.querySelector('.viewer')), { at });
    await click(...at);
    const buttons = async () => {
      const { nodes } = await page.send('Accessibility.getFullAXTree');
      return nodes.filter((n) => !n.ignored && n.role?.value === 'button').map((n) => n.name?.value);
    };
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; };
      const stage = d?.querySelector('.viewer-stage');
      const img = stage?.querySelector('img');
      const canvas = d?.querySelector('.markup-canvas');
      const focus = d?.contains(document.activeElement) ? document.activeElement : null;
      const s = box(stage), i = box(img);
      // A point on the stage beside the picture: halfway between the stage's left edge and the picture's.
      const margin = s && i && i.x - s.x > 16 ? [Math.round((s.x + i.x) / 2), Math.round(i.y + i.h / 2)] : null;
      const hit = margin ? document.elementFromPoint(...margin) : null;
      return {
        open: !!d,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        img: i,
        canvas: box(canvas),
        onCanvas: !!canvas && !!i && document.elementFromPoint(i.x + i.w / 2, i.y + i.h / 2) === canvas,
        focus: focus?.getAttribute('aria-label') ?? focus?.textContent.trim() ?? null,
        zoom: img?.getAttribute('aria-label'),
        mark: (() => { const b = box(d?.querySelector('[aria-label="Mark up image"]')); return b ? [b.x + b.w / 2, b.y + b.h / 2] : null; })(),
        margin,
        onStage: !!hit && !!stage?.contains(hit) && hit !== img,
        pill: d?.querySelector('.viewer-zoom')?.textContent ?? null,
        shown: window.__markWheel?.pill ?? null,
      };
    });
    await until(async () => (await seen()).loaded, 5000, 'the picture');
    const start = await seen(), before = await buttons();
    const fitted = (v) => v.open && v.loaded && Math.round(v.img?.w) === 120 && Math.round(v.img?.h) === 80;
    precondition('the viewer is open on the loaded picture, fitted at 120x80, with stage beside it',
      fitted(start) && !!start.mark && !!start.margin && start.onStage && !start.canvas && before.includes('Zoom in') && !before.includes('Red pen'), { start, before });
    // The stage cancels the wheel even while drawing. Record its arrival and any short-lived
    // pill, including one that disappears before the next look on a slow machine.
    await ev(() => {
      const stage = document.querySelector('.viewer-stage');
      const log = window.__markWheel = { listener: new AbortController() };
      stage.parentElement.addEventListener('wheel', (e) => {
        if (e.target === stage && e.ctrlKey && e.deltaY < 0 && e.defaultPrevented) log.taken = true;
      }, { signal: log.listener.signal });
      log.watch = new MutationObserver((changes) => {
        for (const change of changes) for (const n of change.addedNodes) {
          if (n.nodeType === 1 && n.matches('.viewer-zoom')) log.pill = n.textContent;
        }
      });
      log.watch.observe(stage.parentElement, { childList: true });
    });
    const wheel = async ([x, y]) => {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await ev(() => { window.__markWheel.taken = false; window.__markWheel.pill = null; });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -100, modifiers: CTRL });
      await until(() => ev(() => window.__markWheel.taken), 5000, 'the stage to take this Ctrl wheel');
    };
    const same = (a, b) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 1);

    await click(...start.mark);
    await until(async () => (await seen()).focus === 'Red pen', 5000, 'the first pen to take focus');
    const marking = await seen();
    precondition('Mark up lays its canvas over the fitted picture and leaves the margin clear',
      fitted(marking) && same(marking.canvas, marking.img) && marking.onCanvas && marking.onStage && marking.pill === null && marking.focus === 'Red pen', { marking });
    await ev(() => {
      const log = window.__markWheel;
      document.querySelector('.markup-tools [aria-label="Red pen"]').addEventListener('keydown', (e) => {
        log.plus = e.key === '+';
      }, { once: true, signal: log.listener.signal });
    });
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: '+', code: 'Equal', windowsVirtualKeyCode: 187, modifiers: 8 });
    await until(() => ev(() => window.__markWheel.plus), 5000, 'the + key on Red pen');
    const plus = await seen();
    precondition('Ctrl wheel starts beside the fitted picture after + on Red pen',
      fitted(plus) && plus.onCanvas && plus.onStage && plus.focus === 'Red pen' && plus.pill === null && plus.shown === null, { plus });
    await wheel(plus.margin);
    const drawing = await buttons(), pen = await seen();
    check('while drawing, a screen reader finds Red pen and Back to chat without a Zoom button',
      drawing.includes('Red pen') && drawing.includes('Back to chat') && !drawing.includes('Zoom in') && !drawing.includes('Zoom out'), { drawing });
    precondition('Shift+Tab starts on Red pen over the fitted picture', pen.focus === 'Red pen' && fitted(pen) && pen.onCanvas, { pen });
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    await until(async () => { const v = await seen(); return !!v.focus && v.focus !== 'Red pen'; }, 5000, 'Shift+Tab to move focus');
    const after = await seen();
    check('Shift+Tab from Red pen goes straight to Back to chat', after.focus === 'Back to chat', { after });
    check('Mark up on a 120x80 picture, + and a Ctrl wheel on the stage margin: the picture keeps its fitted 120x80, no % pill, and the canvas box equals the picture box',
      !!after.canvas && fitted(after) && after.pill === null && after.shown === null && same(after.canvas, after.img), { after });

    // Whichever button got the focus, exercise the controls on the old viewer too.
    precondition('Escape starts in Mark up on the button before Red pen',
      after.onCanvas && ['Back to chat', 'Zoom in'].includes(after.focus), { after });
    await key('Escape');
    await until(async () => !(await seen()).canvas, 5000, 'mark-up to end');
    const left = await seen(), restored = await buttons();
    precondition('Escape leaves mark-up, the viewer stays open on the fitted picture', fitted(left) && !left.canvas, { left });
    check('control: Escape returns focus to Mark up image and exposes Zoom in again',
      left.focus === 'Mark up image' && restored.includes('Zoom in') && !restored.includes('Red pen'), { left, restored });
    for (const from of ['Mark up image', 'Download media', 'Back to chat', 'Copy image']) {
      const here = await seen();
      precondition(`Tab starts on ${from}`, here.focus === from && !here.canvas && fitted(here), { here });
      await key('Tab');
    }
    const ready = await seen();
    precondition('Tab reaches Zoom in on the fitted picture', ready.focus === 'Zoom in' && fitted(ready) && !ready.canvas, { ready });
    await key('Enter');
    await until(async () => (await seen()).img?.w > 120, 5000, 'Enter to enlarge the picture');
    const large = await seen();
    check('control: Enter on Zoom in enlarges the picture and offers Zoom out', large.img?.w > 120 && large.zoom === 'Zoom out', { large });
    precondition('Enter starts on Zoom out', large.focus === 'Zoom out' && large.img?.w > 120 && !large.canvas, { large });
    await key('Enter');
    await until(async () => fitted(await seen()), 5000, 'Enter to fit the picture again');
    const back = await seen();
    precondition('the same stage margin is clear beside the fitted picture, with no pill',
      fitted(back) && back.onStage && !back.canvas && back.zoom === 'Zoom in' && back.pill === null && back.shown === null, { back });
    await wheel(back.margin);
    await until(async () => { const v = await seen(); return v.img?.w > 120 && !!v.shown; }, 5000, 'the wheel zoom and its pill');
    const control = await seen();
    check('control: the same Ctrl wheel without Mark up zooms the picture past 100%',
      control.img?.w > 120 && /^\d+%$/.test(control.shown ?? '') && parseInt(control.shown, 10) > 100, { control });
  } finally {
    stub.rows = rows;
    stub.pictures.delete(address);
    await ev(() => {
      window.__markWheel?.listener.abort();
      window.__markWheel?.watch?.disconnect();
      delete window.__markWheel;
      document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click();
    });
  }
}
