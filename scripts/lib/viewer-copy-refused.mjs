// A refused Copy image in the viewer shows on the page, not only to a screen reader: a stored
// message with one picture, held at the stand-in. With navigator.clipboard.write stubbed to reject,
// Copy image twice. Each press shows Could not copy and changes the polite status, even on the same picture.
// Control: let the clipboard take the picture and repeat both presses for Copied.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopy).
import { createHash } from 'node:crypto';
import { viewerMenu } from './viewer-menu.mjs';

const NAME = 'refused.png';

export async function viewerCopyRefused({ check, precondition, ev, open, base, until, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update(`viewer copy refused ${NAME}`).digest('hex');
  const key = `${session}/${id}`, rows = stub.rows, had = stub.pictures.has(key), picture = stub.pictures.get(key);
  // menu.ask tolerates a missing menu. Here a timeout must fail even if the menu arrives late.
  const menu = viewerMenu({ ev, page, click, until: (...args) => until(...args).catch((error) => check(error.message, false, {})) });
  try {
    stub.pictures.set(key, { data: PNG.toString('base64'), media_type: 'image/png' });
    stub.rows = [{ seq: 1, role: 'user', source_markdown: 'a picture the clipboard refuses', attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAME }] }];
    await open(`${base}/`);
    await ev(() => {
      const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      let watch;
      const clipboard = {
        refuse: true, writes: 0, pressed: null, result: null,
        async write() {
          clipboard.writes++;
          const start = clipboard.pressed;
          watch?.disconnect();
          // Save the fleeting pill in the page, even if the driver next looks after it has gone.
          watch = new MutationObserver(() => {
            const now = clipboard.viewer();
            if (now.pill === null) return;
            clipboard.result = { start, ...now };
            watch.disconnect();
          });
          watch.observe(document.querySelector('.viewer-media'), { childList: true, subtree: true, characterData: true });
          if (clipboard.refuse) throw new DOMException('refused', 'NotAllowedError');
        },
        viewer() {
          const d = document.querySelector('[role=dialog].viewer');
          const img = d?.querySelector('.viewer-stage img');
          return {
            loaded: !!img?.complete && img.naturalWidth > 0,
            pill: d?.querySelector('.viewer-zoom')?.textContent ?? null,
            said: d?.querySelector('.viewer-said[role=status][aria-live=polite]')?.textContent,
            writes: clipboard.writes,
          };
        },
        restoreViewerClipboard() {
          watch?.disconnect();
          document.removeEventListener('click', press, true);
          if (original) Object.defineProperty(navigator, 'clipboard', original);
          else delete navigator.clipboard;
        },
      };
      const press = (event) => {
        if (event.target.closest('[role=menuitem]')?.textContent.trim() === 'Copy image') clipboard.pressed = clipboard.viewer();
      };
      Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
      document.addEventListener('click', press, true);
    });
    const tile = () => ev(() => { const r = document.querySelector('.turn-attached .picture-tiles .tile-open')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
    await until(tile, 30000, 'the tile');
    const at = await tile();
    precondition('the stored row with one picture shows its tile', !!at, { at });
    await click(...at);
    const seen = () => ev(() => navigator.clipboard.viewer());
    await until(async () => (await seen()).loaded, 5000, 'the picture');
    const copy = async (word, writes, previous) => {
      const ready = (s) => s.loaded && s.pill === null && s.said === previous && s.writes === writes - 1;
      const before = await seen();
      precondition('loaded picture, no pill, and only the previous status and writes', ready(before) && !(await menu.rows()), { before });
      const asked = await menu.ask();
      const armed = await ev(() => {
        const c = navigator.clipboard;
        c.pressed = c.result = null;
        return c.viewer();
      });
      precondition('Copy image is ready and opening the menu changed nothing',
        asked?.rows?.some((r) => r.text === 'Copy image' && r.hit) && ready(armed), { armed, asked });
      const picked = await menu.pick('Copy image');
      const result = () => ev(() => navigator.clipboard.result);
      await until(result, 5000, `write ${writes} and its ${word} pill`);
      const after = await result();
      await until(async () => (await seen()).pill === null, 2500, 'the pill to go away');
      const later = await seen();
      check(`Copy image ${writes}: one write shows ${word} and the pill goes away within 2.5 s`,
        picked && after.start && ready(after.start) && after.writes === writes && after.pill === word &&
        later.loaded && later.writes === writes && later.pill === null && later.said === after.said, { before, after, later });
      check(`Copy image ${writes}: the polite status changes to ${word}`,
        after.said !== previous && (writes === 1 ? after.said === word : after.said?.trimEnd() === word), { previous, after });
      return after.said;
    };
    const refused = await copy('Could not copy', 1, '');
    const again = await copy('Could not copy', 2, refused);
    await ev(() => { navigator.clipboard.refuse = false; navigator.clipboard.writes = 0; });
    const ok = await copy('Copied', 1, again);
    await copy('Copied', 2, ok);
  } finally {
    stub.rows = rows;
    if (had) stub.pictures.set(key, picture);
    else stub.pictures.delete(key);
    await ev(() => {
      navigator.clipboard?.restoreViewerClipboard?.();
      document.querySelector('[role=dialog].viewer [aria-label="Back to chat"]')?.click();
    });
  }
}
