// A zoom step in the picture viewer is said through its polite status, not only shown in the pill
// (which has no role): a 1200x900 picture, + and + read 125% then 150%, and 0 reads Fitted. Control:
// Right to the next picture still says its name and place, "two.png, 2 of 2". (Before, the status
// stayed empty on every zoom step.) Run on the live page against the stand-in Barkpark (behaviour.mjs,
// right after viewerZoomSteps).
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

const KEY = { '+': ['Equal', 187, 8], '0': ['Digit0', 48, 0] };
const PICS = [['one.png', 1200, 900], ['two.png', 64, 64]];

export async function viewerZoomSaid({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pics = PICS.map(([name, w, h]) => ({ name, data: png(w, h), id: createHash('sha256').update(`viewer zoom said ${name}`).digest('hex') }));
  pics.forEach((p) => stub.pictures.set(`${session}/${p.id}`, { data: p.data.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two pictures', attachments: pics.map((p) => ({ id: p.id, media_type: 'image/png', byte_size: p.data.length, url: `/v1/chat/sessions/${session}/attachments/${p.id}`, name: p.name })) }];
  const press = async (k) => {
    const [code, vk, modifiers] = KEY[k];
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers, text: k });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
  };
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      const img = d?.querySelector('.viewer-stage img');
      if (!img || !img.complete || !img.naturalWidth) return null;
      const s = d.querySelector('.viewer-said');
      const r = img.getBoundingClientRect();
      return {
        width: r.width, x: r.x + r.width / 2, y: r.y + r.height / 2, pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
        natural: img.naturalWidth, said: s?.textContent ?? null, role: s?.getAttribute('role') ?? null,
        line: d.querySelector('.viewer-caption')?.textContent ?? null, focus: document.activeElement?.getAttribute('aria-label') ?? null,
      };
    });
    const settle = (want, what) => until(async () => { const v = await seen(); return v && want(v); }, 5000, what).catch(() => {}).then(seen);
    const start = await settle((v) => v.natural === 1200, 'the 1200x900 picture');
    precondition('the viewer opens at the 1200x900 picture, "one.png · 1 / 2", its status empty and the Prompt focused',
      start?.natural === 1200 && start.line === 'one.png · 1 / 2' && start.said === '' && start.role === 'status' && start.focus === 'Prompt', { start });
    await press('+');
    const one = await settle((v) => v.said === '125%', '125%');
    await press('+');
    const two = await settle((v) => v.said === '150%', '150%');
    await press('0');
    const fitted = await settle((v) => v.said === 'Fitted', 'Fitted');
    check('in the viewer of a 1200x900 picture, +, + and 0 make its polite status read 125%, 150%, then Fitted (the status said nothing on a zoom step before)',
      one?.said === '125%' && two?.said === '150%' && fitted?.said === 'Fitted', { one, two, fitted });
    await key('ArrowRight');
    const next = await settle((v) => v.said === 'two.png, 2 of 2', 'the next picture');
    check('control: Right to the next picture still makes the status say its name and place, "two.png, 2 of 2"',
      next?.said === 'two.png, 2 of 2' && next.line === 'two.png · 2 / 2', { next });

    // Start on the second picture, with no percentage left over from the first.
    await until(async () => {
      const v = await seen();
      return v?.natural === 64 && v.width === 64 && v.pill === null && v.said === 'two.png, 2 of 2';
    }, 10000, 'the fitted second picture without a pill');
    // Keep real timer ids and cancellation. Even if the second elapses, the callback must wait for release.
    await ev(() => {
      const original = window.setTimeout;
      let release;
      const held = new Promise(resolve => { release = resolve; });
      window.setTimeout = Object.assign((fn, ms, ...args) => {
        if (ms !== 1000) return original(fn, ms, ...args);
        window.setTimeout.held++;
        return original(() => held.then(() => fn(...args)), ms);
      }, { held: 0, restore: () => { window.setTimeout = original; release(); } });
    });
    try {
      await press('+');
      await until(async () => (await seen())?.width === 80, 10000, 'the second picture enlarged by a quarter');
      const enlarged = await seen();
      const held = await ev(() => window.setTimeout.held);
      check('control: + leaves 125% on the enlarged second picture while the timer is held',
        held > 0 && enlarged?.width === 80 && enlarged.pill === '125%' && enlarged.said === '125%', { held, enlarged });
      const { x, y } = enlarged;
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      await until(async () => (await seen())?.width === 64, 10000, 'the picture fitted by the click');
      const back = await seen();
      check('clicking the enlarged picture fits it and removes the old percentage before its timer fires',
        enlarged.pill === '125%' && back?.natural === 64 && back.width === 64 && back.pill === null, { enlarged, back });
    } finally {
      await ev(() => { window.setTimeout.restore(); });
    }
    await key('Escape');
  } finally {
    stub.rows = [];
    pics.forEach((p) => stub.pictures.delete(`${session}/${p.id}`));
  }
}
