// An SVG dropped on the conversation waits as a PNG drawing of it (logo.svg -> logo.png) and is stored
// as a PNG: before, it was refused as a picture BarkBot cannot send (Barkpark takes PNG, JPEG, GIF and
// WebP only). Control: a HEIC, and an SVG that cannot be drawn, are still refused with that line.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after dropAnywhere).
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#e33"/></svg>';
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export async function svgPicture({ check, precondition, ev, open, base, until, key, stub, page }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && document.querySelectorAll('.convo > .composer-wrap .attach-pic, .convo > .composer-wrap .attach-file').length === 0);
  precondition('the conversation shows its transcript and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  // Files dropped on the transcript as a browser drops them: [name, type, text] each.
  const drop = (files) => ev((fs) => {
    const dt = new DataTransfer();
    for (const [n, t, x] of fs) dt.items.add(new File([x], n, { type: t }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, files);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
    src: document.querySelector('.convo > .composer-wrap .attach-pic img')?.getAttribute('src')?.slice(0, 22) ?? null,
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
  }));

  await drop([['logo.svg', 'image/svg+xml', LOGO]]);
  await until(async () => (await seen()).waiting.length === 1, 5000, 'the drawn picture').catch(() => {});
  const waits = await seen();
  // Control: a HEIC and a broken SVG, dropped together, are refused with today's line; logo.png still waits.
  await drop([['control.heic', 'image/heic', 'not a picture we send'], ['broken.svg', 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><rect']]);
  await until(async () => /broken\.svg/.test((await seen()).line ?? ''), 5000, 'the refusal line').catch(() => {});
  const refused = await seen();

  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
  await page.send('Input.insertText', { text: 'logo' }); await key('Enter');
  await until(() => stub.sent.length > sent0, 8000, 'the message to reach the stand-in').catch(() => {});
  const id = stub.uploads.length === up0 + 1 ? stub.uploads.at(-1) : null;
  const stored = id ? [...stub.pictures].find(([k]) => k.endsWith(`/${id}`))?.[1] : null;
  const bytes = stored ? Buffer.from(stored.data, 'base64') : Buffer.alloc(0);
  const png = { id, media_type: stored?.media_type, signature: PNG_SIGNATURE.every((b, i) => bytes[i] === b), width: bytes.length > 24 ? bytes.readUInt32BE(16) : 0, height: bytes.length > 24 ? bytes.readUInt32BE(20) : 0 };
  const named = stub.sent.slice(sent0).map((m) => m.attachments);

  check('a 64x64 SVG dropped on the conversation waits as logo.png and its upload to the stand-in starts with the PNG signature, drawn 64 by 64 (an SVG was refused before); control: a HEIC and a broken SVG are still refused with the cannot-send line',
    waits.waiting.length === 1 && waits.waiting[0] === 'logo.png' && waits.src === 'data:image/png;base64,' && waits.line === null
      && /control\.heic and broken\.svg are pictures BarkBot cannot send/.test(refused.line ?? '') && refused.waiting.length === 1 && refused.waiting[0] === 'logo.png'
      && png.signature && png.media_type === 'image/png' && png.width === 64 && png.height === 64
      && named.length === 1 && JSON.stringify(named[0]) === JSON.stringify([id]), { waits, refused, png, named });
  // Leave the box empty for what runs next.
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
}
