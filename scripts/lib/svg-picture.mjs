// An SVG dropped on the conversation is drawn as a PNG and waits as name.png, with the same limits;
// before, it was refused as a picture BarkBot cannot send. Control: a HEIC is still refused so.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after dropAnywhere).
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#d33"/><text x="4" y="40">svg-own-words</text></svg>';
const PNG_SIGNATURE = '89504e470d0a1a0a';

export async function svgPicture({ check, precondition, ev, open, base, until, key, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo [role=log]') && !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'the transcript and the box').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && !!document.querySelector('.convo > .composer-wrap .prompt') && document.querySelectorAll('.convo > .composer-wrap .attach-pic').length === 0);
  precondition('the conversation shows its transcript and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const drop = (name, type, text) => ev(([n, t, x]) => {
    const dt = new DataTransfer();
    dt.items.add(new File([x], n, { type: t }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [name, type, text]);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
    srcs: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic img')].map((i) => (i.getAttribute('src') ?? '').slice(0, 30)),
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
    svgWords: document.body.innerHTML.includes('svg-own-words'),
  }));

  await drop('logo.svg', 'image/svg+xml', SVG);
  await until(async () => (await seen()).waiting.length === 1, 5000, 'the drawn picture').catch(() => {});
  await drop('photo.heic', 'image/heic', 'not really a heic');
  await until(async () => (await seen()).line?.includes('photo.heic'), 5000, 'the refusal line').catch(() => {});
  const box = await seen();
  check('a 64x64 SVG dropped on the conversation waits as logo.png, drawn as a PNG, its own words not in the page; control: a HEIC is still refused with the cannot-send line',
    box.waiting.length === 1 && /logo\.png/.test(box.waiting[0] ?? '') && box.srcs.every((s) => s.startsWith('data:image/png;base64,'))
      && (box.line ?? '').includes('photo.heic is a picture BarkBot cannot send') && !(box.line ?? '').includes('logo') && !box.svgWords
      && stub.uploads.length === up0 && stub.sent.length === sent0, { box });

  // Sent, the upload the stand-in takes is a PNG of the SVG's own size.
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
  await key('Enter');
  await until(() => stub.uploads.length > up0 && stub.sent.length > sent0, 8000, 'the upload and the send').catch(() => {});
  const id = stub.uploads[up0];
  const stored = id ? [...stub.pictures].find(([k]) => k.endsWith(`/${id}`))?.[1] : null;
  const bytes = stored ? Buffer.from(stored.data, 'base64') : Buffer.alloc(0);
  const up = { uploads: stub.uploads.length - up0, sent: stub.sent.length - sent0, head: bytes.subarray(0, 8).toString('hex'), w: bytes.length >= 24 ? bytes.readUInt32BE(16) : 0, h: bytes.length >= 24 ? bytes.readUInt32BE(20) : 0, type: stored?.media_type ?? null };
  check('sent, its upload to the stand-in starts with the PNG signature and is 64x64 (before, an SVG was never uploaded)',
    up.uploads === 1 && up.sent === 1 && up.head === PNG_SIGNATURE && up.type === 'image/png' && up.w === 64 && up.h === 64
      && JSON.stringify(stub.sent[sent0]?.attachments) === JSON.stringify([id]), up);
}
