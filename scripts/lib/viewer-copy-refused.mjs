// A refused Copy image in the viewer shows on the button, not only to a screen reader: a stored
// message with one picture, held at the stand-in. With navigator.clipboard.write stubbed to reject,
// a press on Copy image makes the button's label and title read Could not copy and the polite status
// say Could not copy; 2.5 s later the label and title read Copy image again.
// Control: with a resolving stub, the next press reads Copied.
// Before, a refusal set only the hidden status, so the button still read Copy image.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopy).
import { createHash } from 'node:crypto';

const NAME = 'refused.png';
const LABELS = ['Copy image', 'Copied', 'Could not copy'];

export async function viewerCopyRefused({ check, precondition, ev, open, base, until, wait, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer copy refused ${NAME}`).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture the clipboard refuses', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
  try {
    await open(`${base}/`);
    // The clipboard is stubbed to refuse every write, as a browser does without permission.
    const clipboard = (refuse) => ev((no) => {
      window.__writes = 0;
      const write = async () => { window.__writes++; if (no) throw new DOMException('refused', 'NotAllowedError'); };
      Object.defineProperty(navigator, 'clipboard', { value: { write }, configurable: true });
    }, refuse);
    await clipboard(true);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile').catch(() => {});
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    if (at) await click(...at);
    const seen = () => ev((labels) => {
      const d = document.querySelector('[role=dialog].viewer');
      if (!d) return { open: false };
      const img = d.querySelector('.viewer-stage img');
      const btn = [...d.querySelectorAll('.viewer-actions button')].find((b) => labels.includes(b.getAttribute('aria-label')));
      const r = btn?.getBoundingClientRect();
      return {
        open: true,
        loaded: !!img && img.complete && img.naturalWidth > 0,
        copy: btn ? { label: btn.getAttribute('aria-label'), title: btn.getAttribute('title'), disabled: btn.disabled, at: [r.x + r.width / 2, r.y + r.height / 2] } : null,
        said: d.querySelector('.viewer-said')?.textContent,
        writes: window.__writes,
      };
    }, LABELS);
    await until(async () => (await seen()).loaded, 5000, 'the picture').catch(() => {});
    const before = await seen();
    precondition('the viewer is open on the picture, loaded, with Copy image enabled', before.open && before.loaded && before.copy?.label === 'Copy image' && before.copy.disabled === false, { before });
    if (before.copy) await click(...before.copy.at);
    await until(async () => (await seen()).said === 'Could not copy', 5000, 'Could not copy').catch(() => {});
    const refused = await seen();
    await wait(2500);
    const later = await seen();
    check('navigator.clipboard.write stubbed to reject: Copy image\'s label and title read Could not copy and the status says Could not copy; 2.5 s later the label and title read Copy image again',
      refused.writes === 1 && refused.said === 'Could not copy' && refused.copy?.label === 'Could not copy' && refused.copy.title === 'Could not copy'
        && later.copy?.label === 'Copy image' && later.copy.title === 'Copy image', { refused, later });
    await clipboard(false);
    if (later.copy) await click(...later.copy.at);
    await until(async () => (await seen()).said === 'Copied', 5000, 'Copied').catch(() => {});
    const ok = await seen();
    check('control: with a resolving stub, the next press reads Copied on the label and title and in the status',
      ok.writes === 1 && ok.said === 'Copied' && ok.copy?.label === 'Copied' && ok.copy.title === 'Copied', { ok });
    await ev(() => document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click());
  } finally {
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
