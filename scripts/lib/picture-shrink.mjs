// A PNG, JPEG or WebP over 3 MB is redrawn smaller in the browser (app/src/chat/shrink.ts) and waits in
// the composer under its own name, with a note that it was made smaller. Before, every one was refused
// as over 3 MB. Control: a text file over 3 MB is still refused as over 3 MB.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after a drop anywhere).
export async function pictureShrink({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  // A 4 MB PNG drawn in the page: noise does not compress, so its bytes stay over 3 MB.
  const made = await ev(async () => {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1100;
    const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height);
    let x = 2463534242;
    for (let i = 0; i < img.data.length; i += 4) {
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      img.data[i] = x & 255; img.data[i + 1] = (x >>> 8) & 255; img.data[i + 2] = (x >>> 16) & 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    window.__bigPng = new File([blob], 'big-photo.png', { type: 'image/png' });
    window.__bigTxt = new File(['a'.repeat(4_000_000)], 'big-notes.txt', { type: 'text/plain' });
    return { png: window.__bigPng.size, txt: window.__bigTxt.size, empty: document.querySelectorAll('.convo > .composer-wrap .attach-pic, .convo > .composer-wrap .attach-file').length === 0 };
  });
  precondition('a PNG and a text file over 3 MB are made in the page, and nothing waits in the composer', made.png > 3_000_000 && made.txt > 3_000_000 && made.empty, { made });
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const drop = (which) => ev((w) => {
    const dt = new DataTransfer();
    dt.items.add(window[w]);
    const e = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.querySelector('.convo [role=log]').dispatchEvent(e);
    return e.defaultPrevented;
  }, which);
  const seen = () => ev(() => ({
    pictures: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
    files: document.querySelectorAll('.convo > .composer-wrap .attach-file').length,
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
  }));

  // Control first: the text file over 3 MB is refused as before, and nothing waits.
  await drop('__bigTxt');
  await until(async () => (await seen()).line?.includes('big-notes.txt'), 5000, 'the refusal line').catch(() => {});
  const txt = await seen();
  check('control: a 4 MB text file dropped on the conversation is still refused as over 3 MB, and nothing waits',
    (txt.line ?? '').includes('big-notes.txt is over 3 MB') && txt.pictures.length === 0 && txt.files === 0, { txt });

  // The 4 MB PNG waits as one picture under its own name, with a note that it was made smaller.
  await drop('__bigPng');
  await until(async () => (await seen()).pictures.length === 1, 15000, 'the shrunk picture').catch(() => {});
  const png = await seen();
  check('a 4 MB PNG dropped on the conversation waits as one picture under its name, said to be made smaller (it was refused as over 3 MB before)',
    png.pictures.length === 1 && /big-photo\.png/.test(png.pictures[0] ?? '') && (png.line ?? '').includes('big-photo.png was made smaller to fit under 3 MB')
      && !(png.line ?? '').includes('is over 3 MB') && stub.uploads.length === up0 && stub.sent.length === sent0, { png });

  // Sent: its upload to the stand-in is under 3 MB, and the message names it.
  await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Send message"]')?.click());
  await until(() => stub.sent.length > sent0, 10000, 'the send').catch(() => {});
  const ids = stub.uploads.slice(up0);
  const stored = ids.map((id) => [...stub.pictures].find(([k]) => k.endsWith(`/${id}`))?.[1]).map((p) => p && { type: p.media_type, bytes: Buffer.from(p.data, 'base64').length });
  check('sent, the shrunk picture is stored once as a picture under 3 MB and the message names it',
    ids.length === 1 && stored[0] && /^image\/(png|jpeg|webp)$/.test(stored[0].type) && stored[0].bytes > 0 && stored[0].bytes <= 3_000_000
      && stub.sent.length === sent0 + 1 && JSON.stringify(stub.sent[sent0].attachments) === JSON.stringify(ids), { ids, stored, sent: stub.sent.slice(sent0) });
  await ev(() => { delete window.__bigPng; delete window.__bigTxt; document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()); });
}
