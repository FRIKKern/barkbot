// A PNG over 3 MB dropped on the conversation is redrawn smaller in the page (app/src/chat/shrink.ts) and
// waits in the composer under its own name, the line saying it was made smaller; sent, its upload to the
// stand-in is under 3 MB. Before, every picture over 3 MB was refused as over 3 MB. Control: a 4 MB text
// file is still refused as over 3 MB. Run on the live page against the stand-in (behaviour.mjs, after dropAnywhere).
export async function pictureShrink({ check, precondition, ev, open, base, until, key, stub }) {
  stub.rows = [];
  const streams0 = stub.streams.length;
  await open(`${base}/`);
  await until(() => stub.streams.length > streams0, 30000, 'the conversation stream').catch(() => {});
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
  }));
  // A 1200 by 1200 PNG of noise, drawn in the page: noise does not compress, so it is about 4 MB.
  const made = await ev(async () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 1200;
    const g = c.getContext('2d'); const img = g.createImageData(1200, 1200);
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = Math.random() * 256; img.data[i + 1] = Math.random() * 256; img.data[i + 2] = Math.random() * 256; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    window.__bigPng = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    return { size: window.__bigPng?.size ?? 0, waiting: document.querySelectorAll('.convo > .composer-wrap .attach-pic').length };
  });
  precondition('a PNG over 3 MB is drawn in the page, and nothing waits in the composer', made.size > 3_000_000 && made.waiting === 0, { made });
  if (!(made.size > 3_000_000) || made.waiting) return;
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const drop = (name) => ev((n) => {
    const dt = new DataTransfer();
    dt.items.add(n === 'big.png' ? new File([window.__bigPng], n, { type: 'image/png' }) : new File(['a'.repeat(4_000_000)], n, { type: 'text/plain' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, name);

  // Control first: a 4 MB text file is still refused as over 3 MB, and nothing waits.
  await drop('big.txt');
  await until(async () => (await seen()).line?.includes('big.txt'), 5000, 'the refusal line').catch(() => {});
  const txt = await seen();
  check('control: a 4 MB text file dropped on the conversation is still refused as over 3 MB, and nothing waits',
    (txt.line ?? '').includes('big.txt is over 3 MB') && txt.waiting.length === 0, { txt });

  // The 4 MB PNG waits as one picture under its own name, the line saying it was made smaller.
  await drop('big.png');
  await until(async () => (await seen()).waiting.length === 1, 10000, 'the shrunk picture').catch(() => {});
  const png = await seen();
  const waits = png.waiting.length === 1 && /big\.png/.test(png.waiting[0] ?? '') && (png.line ?? '').includes('big.png was made smaller to fit 3 MB') && !(png.line ?? '').includes('big.png is over 3 MB');
  // Sent alone, it is stored once, and the bytes the stand-in got are under 3 MB.
  await ev(() => document.querySelector('.convo .prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > sent0, 8000, 'the message to reach the stand-in').catch(() => {});
  const id = stub.uploads[up0];
  const stored = id ? [...stub.pictures].find(([k]) => k.endsWith(`/${id}`))?.[1] : undefined;
  const bytes = stored ? Buffer.from(stored.data, 'base64').length : 0;
  check('a 4 MB PNG dropped on the conversation waits as one picture, the line says it was made smaller, and its upload to the stand-in is under 3 MB (it was refused as over 3 MB before)',
    waits && stub.uploads.length === up0 + 1 && bytes > 0 && bytes <= 3_000_000 && /^image\//.test(stored?.media_type ?? '')
      && JSON.stringify(stub.sent.at(-1)?.attachments) === JSON.stringify([id]), { png, made: made.size, bytes, type: stored?.media_type, sent: stub.sent.length - sent0 });
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
}
