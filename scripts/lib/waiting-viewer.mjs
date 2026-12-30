// A press on a picture waiting in the composer opens it in the picture viewer (Viewer.tsx) on the
// waiting pictures at the one pressed, from their data URLs; the viewer's own message box is not
// shown for pictures not yet sent; Escape closes it and gives focus back to the thumbnail. Nothing
// is sent or removed. Before this the thumbnail was a button with no action: a press did nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the picture viewer).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function waitingViewer({ check, precondition, ev, open, base, until, key, stub, click }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  // Two pictures dropped on the main composer's box wait there as thumbnails.
  await ev((b64) => {
    const dt = new DataTransfer();
    for (const n of ['first.png', 'second.png']) dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), n], n, { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  const thumbs = () => ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-open')].map((b) => { const r = b.getBoundingClientRect(); return { src: b.querySelector('img')?.getAttribute('src') ?? null, at: [r.x + r.width / 2, r.y + r.height / 2] }; }));
  await until(async () => (await thumbs()).length === 2, 5000, 'the two waiting pictures').catch(() => {});
  const t = await thumbs();
  precondition('two pictures wait in the composer, each a thumbnail from its data URL', t.length === 2 && t.every((x) => x.src?.startsWith('data:image/png;base64,')), { t });
  if (t.length !== 2) return;

  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    const pics = [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-open')];
    return {
      open: !!d,
      line: d?.querySelector('.viewer-caption')?.textContent ?? null,
      img: d?.querySelector('.viewer-stage img')?.getAttribute('src') ?? null,
      strip: d ? d.querySelectorAll('.viewer-thumb').length : 0,
      box: d ? d.querySelectorAll('.viewer-compose, .viewer-composer, .prompt').length : null,
      waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      focus: pics.indexOf(document.activeElement),
    };
  });
  await click(...t[1].at);
  await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
  const v = await seen();
  await key('Escape');
  await until(async () => !(await seen()).open, 3000, 'the viewer to close').catch(() => {});
  const shut = await seen();
  check('two pictures waiting, a press on the second opens the viewer at 2 / 2 on its data URL with no message box; Escape closes it and the thumbnail has focus; both still wait, nothing sent (a press did nothing before)',
    v.open && v.line === 'second.png · 2 / 2' && v.img === t[1].src && v.strip === 2 && v.box === 0
      && !shut.open && shut.focus === 1 && JSON.stringify(shut.waiting) === JSON.stringify(['first.png', 'second.png'])
      && stub.sent.length === sent0 && stub.uploads.length === up0, { v, shut, sent: stub.sent.length - sent0 });
  // Leave the box empty for what runs next.
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
}
