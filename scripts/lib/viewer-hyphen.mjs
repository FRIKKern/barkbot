// A hyphen typed first in the viewer's empty Prompt stays there while the picture fits: the key was taken for zooming out, which a fitted picture
// can not do, and the sign was lost. Control: zoomed in, the same key zooms out and types nothing. Called last in viewerZoomSteps.
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

const KEY = { '+': ['Equal', 187, 8], '-': ['Minus', 189, 0] };

export async function viewerHyphen({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pic = png(64, 64), rows = stub.rows;
  const id = createHash('sha256').update('viewer hyphen small.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: pic.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a small picture', attachments: [{ id, media_type: 'image/png', byte_size: pic.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'small.png' }] }];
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
      return {
        width: Math.round(img.getBoundingClientRect().width), pill: d.querySelector('.viewer-zoom')?.textContent ?? null,
        focus: document.activeElement?.getAttribute('aria-label') ?? null, words: d.querySelector('.prompt')?.innerText.trim() ?? null,
      };
    });
    const settle = (want, what) => until(async () => { const v = await seen(); return v && want(v); }, 5000, what).catch(() => {}).then(seen);
    const fitted = await settle((v) => v.width === 64 && v.focus === 'Prompt', 'the fitted picture');
    precondition('the viewer opens at the 64 px picture, fitted at 64, the Prompt focused and empty, no pill', fitted?.width === 64 && fitted.focus === 'Prompt' && fitted.words === '' && fitted.pill === null, { fitted });

    // The control goes first: it leaves Prompt empty, so nothing has to be cleared away before the hyphen.
    await press('+');
    const up = await settle((v) => v.width === 80, '125%');
    await press('-');
    const back = await settle((v) => v.width === 64 && v.pill === '100%', 'fitted again');
    check('control: with the viewer\'s Prompt empty, + shows a 64 px picture 80 wide, and - brings it back to 64 and types nothing', up?.width === 80 && up.words === '' && back?.width === 64 && back.words === '', { up, back });

    await settle((v) => v.pill === null, 'the pill has gone');
    await press('-');
    const typed = await settle((v) => v.words === '-' || v.pill !== null, 'the typed hyphen');
    check('a hyphen typed first in the viewer\'s empty Prompt stays there while the picture fits: still 64 wide, no pill', typed?.words === '-' && typed.width === 64 && typed.pill === null, { typed });
    await ev(() => { const b = document.querySelector('[role=dialog].viewer .prompt'); if (b) { b.replaceChildren(); b.dispatchEvent(new Event('input', { bubbles: true })); } });
    await key('Escape');
  } finally {
    stub.rows = rows;
    stub.pictures.delete(`${session}/${id}`);
  }
}
