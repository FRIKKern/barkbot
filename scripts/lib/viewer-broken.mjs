// A picture whose bytes cannot be loaded says why in the viewer, and offers Try again when the failure
// may pass (Viewer.tsx, app/src/components/pictureFailure.ts). A stored message with three pictures:
// the first missing at the stand-in (its route answers 404), the second held, the third failing just now
// (the stand-in answers 500, so our route answers 502). Opened on the first: the stage says the picture
// is no longer there, with no <img> and nothing to press (a lasting failure), the viewer's own polite
// status says the same once, and Download is disabled. Right shows the second, loaded, Download enabled
// (the control). Right again: the third says it could not be loaded just now, with Try again. The
// stand-in then holds it; Enter on the focused Try again loads it in place (no reload, the viewer
// stays), the focus comes back into the viewer, and Download is enabled.
// Before: every failure read "This picture could not be loaded", with nothing to press and nothing said,
// and a picture failing just now could only come back by closing the viewer and opening it again.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after pictureViewer).
import { createHash } from 'node:crypto';

const NAMES = ['gone.png', 'here.png', 'later.png'];
const GONE = 'This picture is no longer there';
const LATER = 'This picture could not be loaded just now';

export async function viewerBroken({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const held = { data: PNG.toString('base64'), media_type: 'image/png' };
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer broken ${n}`).digest('hex'));
  // The first answers 404; the second is held; the third fails with Barkpark's 500 until it is held.
  stub.pictures.delete(`${session}/${ids[0]}`);
  stub.pictures.set(`${session}/${ids[1]}`, held);
  stub.pictures.set(`${session}/${ids[2]}`, { status: 500 });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a missing, a held and a failing picture', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  try {
    await open(`${base}/`);
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tiles').catch(() => {});
    const at = await tile();
    precondition('the stored row with three pictures shows its tiles', !!at, { at });
    if (at) await click(...at);
    const seen = () => ev(() => {
      const d = document.querySelector('[role=dialog].viewer');
      if (!d) return { open: false };
      const img = d.querySelector('.viewer-stage img');
      const dl = d.querySelector('[aria-label="Download media"]');
      const on = document.activeElement;
      return {
        open: true,
        caption: d.querySelector('.viewer-caption')?.textContent,
        line: d.querySelector('.viewer-broken p')?.textContent ?? null,
        buttons: [...d.querySelectorAll('.viewer-broken button')].map((b) => b.textContent.trim()),
        img: img ? { alt: img.alt, loaded: img.complete && img.naturalWidth > 0 } : null,
        download: dl ? { disabled: dl.disabled } : null,
        thumbs: d.querySelectorAll('.viewer-thumb').length,
        // The polite status inside the dialog (aria-modal hides any region outside it), no-break space aside.
        said: d.querySelector('.viewer-said[role=status]')?.textContent.replace(/ /g, '').trim() ?? null,
        focus: on && on !== document.body && d.contains(on) ? on.className || on.tagName : on === document.body ? 'body' : 'outside',
      };
    });
    await until(async () => (await seen()).line === GONE, 8000, 'the no-longer-there line').catch(() => {});
    const first = await seen();
    check(`a picture whose route answers 404 (gone for good), opened in the viewer: the stage says "${GONE}" with no picture and nothing to press, the viewer's polite status says it, the caption and strip stay, and Download is disabled (one "could not be loaded" line for every failure, said to no one, before)`,
      first.open && first.line === GONE && first.buttons.length === 0 && first.said === GONE && first.img === null && first.caption === `${NAMES[0]} · 1 / 3` && first.thumbs === 3 && first.download?.disabled === true, { first });
    await key('ArrowRight');
    await until(async () => (await seen()).img?.loaded, 5000, 'the second picture').catch(() => {});
    const second = await seen();
    check('control: Right shows the second picture, loaded, no failure line, and Download enabled',
      second.open && second.img?.alt === NAMES[1] && second.img.loaded && second.line === null && second.caption === `${NAMES[1]} · 2 / 3` && second.download?.disabled === false, { second });
    await key('ArrowRight');
    await until(async () => (await seen()).line === LATER, 8000, 'the could-not-be-loaded-just-now line').catch(() => {});
    const third = await seen();
    check(`a picture Barkpark fails just now (our route answers 502): the stage says "${LATER}" with a Try again button, and the polite status says it`,
      third.open && third.line === LATER && third.buttons.join('|') === 'Try again' && third.said === LATER && third.img === null && third.download?.disabled === true, { third });
    // Barkpark answers again: Enter on the focused Try again loads it where it is.
    stub.pictures.set(`${session}/${ids[2]}`, held);
    await ev(() => document.querySelector('.viewer-broken button')?.focus());
    await key('Enter');
    await until(async () => (await seen()).img?.loaded, 8000, 'the third picture after Try again').catch(() => {});
    const back = await seen();
    check('Try again, once the picture can be had: it shows in the viewer, which stays open on it (no reload), Download is enabled, the status says it loaded, and the focus is back in the viewer, not on the page',
      back.open && back.img?.alt === NAMES[2] && back.img.loaded && back.line === null && back.caption === `${NAMES[2]} · 3 / 3` && back.download?.disabled === false && back.said === `${NAMES[2]} loaded` && back.focus !== 'body' && back.focus !== 'outside', { back });
    await key('Escape');
  } finally {
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
