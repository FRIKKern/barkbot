// Any picture in the viewer zooms in steps, not only one larger than the stage: + (and =) by 25% of
// its fitted size, 0 fits it back, and a short '150%' pill shows after a step. In the viewer of a
// 64 px picture, + twice shows it 96 px wide with a 150% pill, 0 brings it back to 64; with words in
// Prompt, + is typed there and zooms nothing. (A picture that fitted the stage could not grow at all,
// so a small screenshot's text stayed small.) Run on the live page against the stand-in Barkpark
// (behaviour.mjs, right after zoomMiddle).
import { createHash } from 'node:crypto';
import { png } from './zoom-middle.mjs';

const KEYS = { '+': ['Equal', 187, 8], '0': ['Digit0', 48, 0] };

export async function viewerZoomSteps({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = png(64, 64);
  const id = createHash('sha256').update('viewer zoom steps small.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a small picture', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'small.png' }] }];
  const press = async (k) => {
    const [code, vk, modifiers] = KEYS[k];
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text: k, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
    await new Promise((r) => setTimeout(r, 60));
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
      return { alt: img.alt, width: Math.round(img.getBoundingClientRect().width), pill: d.querySelector('.viewer-zoom')?.textContent ?? null, prompt: d.querySelector('.prompt')?.innerText ?? null };
    });
    const settle = (want) => until(async () => { const v = await seen(); return v && want(v); }, 5000, 'the viewer').catch(() => {}).then(seen);
    const fitted = await settle((v) => v.alt === 'small.png' && v.width === 64);
    precondition('the viewer opens at the 64 px picture, 64 px wide, no zoom pill', fitted?.width === 64 && fitted.pill === null, { fitted });
    await press('+');
    await press('+');
    const up = await settle((v) => v.width === 96);
    check('in the viewer of a 64 px picture, + twice shows it 1.5 times as wide (96 px) with a 150% pill (it could not grow before)', up?.width === 96 && up.pill === '150%', { fitted, up });
    await press('0');
    const back = await settle((v) => v.width === 64);
    check('0 brings it back to its fitted width, 64 px', back?.width === 64, { back });
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: 'look' });
    await press('+');
    const typed = await settle((v) => (v.prompt ?? '').includes('+'));
    check('+ while Prompt holds words types into Prompt and zooms nothing', (typed?.prompt ?? '').trim() === 'look+' && typed.width === 64, { typed });
    await key('Escape');
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
