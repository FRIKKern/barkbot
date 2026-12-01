// A picture whose bytes cannot be loaded says so in the viewer: a stored message with two pictures,
// the first missing at the stand-in (its route answers 404), opened on the first: the stage shows one
// plain line, no <img>, and Download is disabled; Right shows the second picture, loaded, and Download
// is enabled again (the control). Before, the stage showed the browser's broken-image mark and
// Download saved the error page.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after pictureViewer).
import { createHash } from 'node:crypto';

const NAMES = ['gone.png', 'here.png'];
const LINE = 'This picture could not be loaded';

export async function viewerBroken({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer broken ${n}`).digest('hex'));
  // Only the second is held: the first answers 404.
  stub.pictures.delete(`${session}/${ids[0]}`);
  stub.pictures.set(`${session}/${ids[1]}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a missing and a held picture', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tiles').catch(() => {});
    const at = await tile();
    precondition('the stored row with two pictures shows its tiles', !!at, { at });
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      if (!d) return { open: false };
      const img = d.querySelector('.viewer-stage img');
      const dl = d.querySelector('[aria-label="Download media"]');
      return {
        open: true,
        caption: d.querySelector('.viewer-caption')?.textContent,
        stage: d.querySelector('.viewer-stage')?.textContent.trim(),
        img: img ? { alt: img.alt, loaded: img.complete && img.naturalWidth > 0 } : null,
        download: dl ? { disabled: dl.disabled } : null,
        thumbs: d.querySelectorAll('.viewer-thumb').length,
      };
    });
    await until(async () => (await seen()).stage === LINE, 5000, 'the could-not-be-loaded line').catch(() => {});
    const first = await seen();
    check(`a picture whose route answers 404, opened in the viewer: the stage says "${LINE}" with no picture in it, the caption and strip stay, and Download is disabled (a broken-image mark and a Download of the error page before)`,
      first.open && first.stage === LINE && first.img === null && first.caption === `${NAMES[0]} · 1 / 2` && first.thumbs === 2 && first.download?.disabled === true, { first });
    await key('ArrowRight');
    await until(async () => (await seen()).img?.loaded, 5000, 'the second picture').catch(() => {});
    const second = await seen();
    check('control: Right shows the second picture, loaded, no could-not-be-loaded line, and Download enabled',
      second.open && second.img?.alt === NAMES[1] && second.img.loaded && second.stage === '' && second.caption === `${NAMES[1]} · 2 / 2` && second.download?.disabled === false, { second });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
