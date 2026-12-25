// An SVG picture dropped on the conversation is drawn in the page (chat/svg-picture.ts) and waits in
// the composer as name.png; its upload is a PNG. Before, it was refused as a picture BarkBot cannot
// send. Control: a HEIC is still refused with that line.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside dropAnywhere).
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#e33"/><text x="4" y="40">svg-own-text</text></svg>';
const SIGNATURE = '89504e470d0a1a0a';

export async function svgPicture({ check, precondition, ev, open, base, until, key, page, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the conversation stream').catch(() => {});
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]')), 15000, 'the composer and transcript').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 0);
  precondition('the conversation shows its transcript and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  const drop = (name, type, text) => ev(([n, t, body]) => {
    const dt = new DataTransfer();
    dt.items.add(new File([body], n, { type: t }));
    document.querySelector('.convo [role=log]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [name, type, text]);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
    ownText: document.body.innerHTML.includes('svg-own-text'),
  }));

  // Control: a HEIC dropped on the transcript is still refused with the cannot-send line.
  await drop('photo.heic', 'image/heic', 'not really a heic');
  await until(async () => (await seen()).line?.includes('photo.heic'), 5000, 'the refusal line').catch(() => {});
  const heic = await seen();

  // A 64x64 SVG dropped on the transcript waits as logo.png.
  await drop('logo.svg', 'image/svg+xml', SVG);
  await until(async () => (await seen()).waiting.length === 1, 10000, 'the SVG drawn as a PNG').catch(() => {});
  const svg = await seen();
  const up0 = stub.uploads.length, sent0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt').focus());
  await page.send('Input.insertText', { text: 'a logo' }); await key('Enter');
  await until(() => stub.sent.length > sent0, 15000, 'the message to reach the stand-in').catch(() => {});
  // The page has its answer too: with a message on its way, the next rule's page would be met by "Leave site?".
  await until(() => ev(() => [...document.querySelectorAll('.bubble-user:not([data-sending]) .bubble-text')].at(-1)?.textContent.trim() === 'a logo'), 5000, 'the message to be taken').catch(() => {});
  await ev(() => new Promise((ok) => setTimeout(ok, 100)));
  const ids = stub.uploads.slice(up0);
  const stored = [...stub.pictures].filter(([k]) => ids.some((id) => k.endsWith(`/${id}`)))
    .map(([, v]) => ({ head: Buffer.from(v.data, 'base64').subarray(0, 8).toString('hex'), type: v.media_type }));
  check("a 64x64 SVG dropped on the conversation waits as logo.png and its upload to the stand-in starts with the PNG signature; control: a HEIC file is still refused with the cannot-send line (the SVG was refused as a picture BarkBot cannot send before)",
    (heic.line ?? '').includes('photo.heic is a picture BarkBot cannot send') && heic.waiting.length === 0
      && svg.waiting.length === 1 && /logo\.png/.test(svg.waiting[0] ?? '') && !(svg.line ?? '').includes('logo.svg') && !svg.ownText
      && ids.length === 1 && stored.length === 1 && stored[0].head === SIGNATURE && stored[0].type === 'image/png' && stub.sent.length === sent0 + 1,
    { heic, svg, stored, sent: stub.sent.length - sent0 });
}
