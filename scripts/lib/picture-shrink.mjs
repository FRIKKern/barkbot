// A PNG, JPEG or WebP picture over 3 MB is redrawn smaller in the page (chat/shrink.ts) and waits in
// the composer under its own name, with a line that says it was made smaller; before, it was refused
// as over 3 MB. Control: a 4 MB text file is still refused as over 3 MB.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside dropAnywhere).
export async function pictureShrink({ check, precondition, ev, open, base, until, key, page, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the conversation stream').catch(() => {});
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 0);
  precondition('the conversation shows its transcript and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
  }));

  // Control: a 4 MB text file dropped on the transcript is still refused as over 3 MB.
  await ev(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(['a'.repeat(4_000_000)], 'big.txt', { type: 'text/plain' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await until(async () => (await seen()).line?.includes('big.txt'), 5000, 'the refusal line').catch(() => {});
  const text = await seen();

  // A PNG of noise (it does not compress) drawn in the page, over 3 MB, dropped on the transcript.
  const drawn = await ev(async () => {
    const c = document.createElement('canvas');
    c.width = c.height = 1200;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(1200, 1200);
    for (let i = 0; i < img.data.length; i += 65536) crypto.getRandomValues(img.data.subarray(i, i + 65536));
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], 'photo.png', { type: 'image/png' }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return blob.size;
  });
  precondition('the PNG drawn in the page is over 3 MB', drawn > 3_000_000, { drawn });
  await until(async () => (await seen()).waiting.length === 1, 15000, 'the picture made smaller').catch(() => {});
  const pic = await seen();
  // Sent: the picture the stand-in stores is under 3 MB and is still a PNG.
  const up0 = stub.uploads.length, sent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'smaller' }); await key('Enter');
  await until(() => stub.sent.length > sent0, 15000, 'the message to reach the stand-in').catch(() => {});
  // The page has its answer too: with a message on its way, the next rule's page would be met by "Leave site?".
  await until(() => ev(() => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].at(-1)?.textContent.trim() === 'smaller'), 5000, 'the message to be taken').catch(() => {});
  await ev(() => new Promise((ok) => setTimeout(ok, 100)));
  const ids = stub.uploads.slice(up0);
  const stored = [...stub.pictures].filter(([k]) => ids.some((id) => k.endsWith(`/${id}`))).map(([, v]) => ({ bytes: Buffer.from(v.data, 'base64').length, type: v.media_type }));
  check('a 4 MB PNG dropped on the conversation waits as one picture, said to be made smaller, and its upload to the stand-in is under 3 MB; control: a 4 MB text file is still refused as over 3 MB (the PNG was refused as over 3 MB before)',
    (text.line ?? '').includes('big.txt is over 3 MB') && text.waiting.length === 0
      && pic.waiting.length === 1 && /photo\.png/.test(pic.waiting[0] ?? '') && (pic.line ?? '').includes('photo.png was over 3 MB and was made smaller to fit')
      && ids.length === 1 && stored.length === 1 && stored[0].bytes < 3_000_000 && stored[0].type === 'image/png' && stub.sent.length === sent0 + 1,
    { drawn, text, pic, stored, sent: stub.sent.length - sent0 });
}
