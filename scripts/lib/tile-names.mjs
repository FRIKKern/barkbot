// A screen reader tells a message's picture tiles apart (Cards.tsx PictureTiles): each tile keeps the
// oracle's label, Open image full screen, and its accessible description names its picture and place,
// "red.png, 1 of 3". A picture waiting in the composer (Attachments.tsx) is described by its file name.
// Before this every tile read the same label with alt="" and nothing else, so three pictures were three
// identical buttons. Name and description are read through the Accessibility domain, the browser's own
// reading, not from an attribute. Control: the label is still Open image full screen (Gate A compares it).
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the picture viewer's rules).
import { createHash } from 'node:crypto';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const NAMES = ['red.png', 'green.png', 'blue.png'];
const LABEL = 'Open image full screen';
const TILES = '.turn-attached .picture-tiles .tile-open';
const WAITING = '.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-open';

export async function tileNames({ check, precondition, ev, open, base, until, stub, session, page }) {
  // The accessible name and description the browser gives each element matching `sel`, in order.
  const read = async (sel) => {
    const r = await page.send('Runtime.evaluate', { expression: `[...document.querySelectorAll(${JSON.stringify(sel)})]` });
    const listId = r.result?.objectId;
    if (!listId) return [];
    const { result: props } = await page.send('Runtime.getProperties', { objectId: listId, ownProperties: true });
    const out = [];
    for (const p of props.filter((x) => /^\d+$/.test(x.name)).sort((a, b) => a.name - b.name)) {
      const ax = await page.send('Accessibility.getPartialAXTree', { objectId: p.value.objectId, fetchRelatives: false });
      out.push({ name: ax.nodes?.[0]?.name?.value ?? null, description: ax.nodes?.[0]?.description?.value ?? null });
    }
    await page.send('Runtime.releaseObject', { objectId: listId }).catch(() => {});
    return out;
  };

  const ids = NAMES.map((n) => createHash('sha256').update(`tile names ${n}`).digest('hex'));
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: PNG, media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'three pictures', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: 68, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  await open(`${base}/`);
  await page.send('Accessibility.enable').catch(() => {});
  await until(async () => (await ev((s) => document.querySelectorAll(s).length, TILES)) === 3, 30000, 'the three tiles').catch(() => {});
  const tiles = await read(TILES);
  precondition('a stored message with three named pictures shows three tiles', tiles.length === 3, { tiles });
  check('a message with 3 named pictures: each tile\'s accessible description names its picture and n of 3, "red.png, 1 of 3" (none before)',
    tiles.length === 3 && tiles.every((t, i) => t.description === `${NAMES[i]}, ${i + 1} of 3`), { tiles });
  check(`control: each tile's accessible name is still "${LABEL}"`, tiles.length === 3 && tiles.every((t) => t.name === LABEL), { tiles });

  // A picture dropped on the main composer waits as a thumbnail, described by its file name.
  stub.rows = [];
  await open(`${base}/`);
  await page.send('Accessibility.enable').catch(() => {});
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length;
  await ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'waiting-red.png', { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  await until(async () => (await ev((s) => document.querySelectorAll(s).length, WAITING)) === 1, 5000, 'the waiting thumbnail').catch(() => {});
  const waiting = await read(WAITING);
  precondition('a dropped waiting-red.png waits in the composer as one thumbnail', waiting.length === 1, { waiting });
  check(`a waiting picture's thumbnail is described by its file name, waiting-red.png, and still named "${LABEL}"; nothing is sent`,
    waiting.length === 1 && waiting[0].description === 'waiting-red.png' && waiting[0].name === LABEL && stub.sent.length === sent0, { waiting, sent: stub.sent.length - sent0 });
  // Leave the composer empty for the rules after this one.
  await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove waiting-red.png"]')?.click());
  await until(async () => (await ev((s) => document.querySelectorAll(s).length, WAITING)) === 0, 3000, 'the thumbnail to go').catch(() => {});
}
