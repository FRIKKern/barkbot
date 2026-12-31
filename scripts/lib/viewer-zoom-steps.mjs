// Any picture in the viewer zooms in steps, not only one larger than the stage: a 64 px picture, + twice
// shows it 1.5 times as wide (96) with a '150%' pill; 0 fits it back to its 64. Control: with words in
// the viewer's Prompt, + types into the Prompt and the picture stays 64. (A picture that fit the stage
// could not be enlarged at all before.) Run on the live page against the stand-in Barkpark
// (behaviour.mjs, right after zoomMiddle).
import { createHash } from 'node:crypto';
import { viewerHyphen } from './viewer-hyphen.mjs';
import { png } from './zoom-middle.mjs';

const KEY = { '+': ['Equal', 187, 8], '0': ['Digit0', 48, 0] };

export async function viewerZoomSteps({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const pic = png(64, 64);
  const id = createHash('sha256').update('viewer zoom steps small.png').digest('hex');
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
    const fitted = await settle((v) => v.width === 64, 'the fitted picture');
    precondition('the viewer opens at the 64 px picture, fitted at 64, the Prompt focused and empty', fitted?.width === 64 && fitted.focus === 'Prompt' && fitted.words === '', { fitted });
    await press('+');
    await press('+');
    const up = await settle((v) => v.width === 96, '150%');
    await press('0');
    const back = await settle((v) => v.width === 64 && v.pill === '100%', 'fitted again');
    check('in the viewer of a 64 px picture, + twice shows it 1.5 times as wide (96) with a 150% pill, and 0 brings it back to its fitted 64 (it could not be enlarged before)',
      up?.width === 96 && up.pill === '150%' && up.words === '' && back?.width === 64, { up, back });
    await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
    await page.send('Input.insertText', { text: 'words' });
    await press('+');
    const typed = await settle((v) => v.words === 'words+', 'the typed plus');
    check('control: + while the viewer\'s Prompt holds words types into the Prompt, and the picture stays 64', typed?.words === 'words+' && typed.width === 64, { typed });
    await ev(() => { const b = document.querySelector('[role=dialog].viewer .prompt'); if (b) { b.replaceChildren(); b.dispatchEvent(new Event('input', { bubbles: true })); } });
    await key('Escape');
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
  await viewerHyphen({ check, precondition, ev, open, base, until, key, stub, click, session, page });
}
