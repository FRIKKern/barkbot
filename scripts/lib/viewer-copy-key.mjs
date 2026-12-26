// Copy image in the picture viewer by the keyboard alone (Viewer.tsx .viewer-copy): a Mac has no key that opens the picture's
// menu, and the fourth picture of a message and one still waiting have no menu in the conversation. So the viewer has a button for
// it that nobody sees until Tab reaches it. On the fourth of five sent pictures and on a waiting one: Tab to it, Enter, and one
// image/png is on the clipboard, and the pill and the status say Copied. Control: before that it is nowhere to be seen or pressed.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after viewerCopy).
import { createHash } from 'node:crypto';

const NAMES = ['one.png', 'two.png', 'three.png', 'four.png', 'five.png'];
const B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function viewerCopyKey({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer copy key ${n}`).digest('hex'));
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: B64, media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'five pictures', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: 68, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  const clipboard = () => ev(() => {
    window.__copies = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: async (items) => { for (const i of items) { const b = await i.getType('image/png'); window.__copies.push([b.type, [...new Uint8Array(await b.slice(0, 4).arrayBuffer())].join()]); } } } });
  });
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer'), b = d?.querySelector('.viewer-copy'); if (!b) return { open: !!d };
    const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), img = d.querySelector('.viewer-stage img');
    return { open: true, line: d.querySelector('.viewer-caption').textContent, loaded: !!img?.complete && img.naturalWidth > 0, on: document.activeElement === b, shown: hit === b && getComputedStyle(b).clipPath === 'none', words: b.textContent.trim(), said: d.querySelector('.viewer-said').textContent, pill: d.querySelector('.viewer-zoom')?.textContent ?? null, copies: window.__copies };
  });
  const byKeys = async (line) => {
    await until(async () => { const s = await seen(); return s.line === line && s.loaded; }, 5000, line).catch(() => {});
    const before = await seen();
    for (let i = 0; i < 20 && !(await seen()).on; i++) await key('Tab');
    const reached = await seen();
    await key('Enter');
    await until(async () => (await seen()).said === 'Copied', 5000, 'Copied').catch(() => {});
    return { before, reached, after: await seen() };
  };
  const right = ({ before, reached, after }, line) => before.line === line && !before.shown && !before.on && reached.on && reached.shown && reached.words === 'Copy image' && JSON.stringify(after.copies) === JSON.stringify([['image/png', '137,80,78,71']]) && after.said === 'Copied' && after.pill === 'Copied' && after.line === line;
  const middle = (q, n) => ev(([q, n]) => { const r = document.querySelectorAll(q)[n]?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, [q, n]);
  try {
    await open(`${base}/`); await clipboard();
    const TILE = '.turn-attached .picture-tiles .tile-open';
    await until(() => middle(TILE, 2), 30000, 'the tiles').catch(() => {});
    const tile = await middle(TILE, 2);
    precondition('the message with five pictures shows its third tile', !!tile, { tile });
    if (tile) await click(...tile);
    await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
    await key('ArrowRight');
    const fourth = await byKeys('four.png · 4 / 5');
    check('on the fourth of five pictures, which has no menu in the conversation: Tab reaches a Copy image that shows then and only then, and Enter puts one image/png on the clipboard and says Copied', right(fourth, 'four.png · 4 / 5'), fourth);
    await key('Escape');

    stub.rows = []; await open(`${base}/`); await clipboard();
    await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer')), 15000, 'the composer').catch(() => {});
    await ev((b64) => {
      const dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'waits.png', { type: 'image/png' }));
      document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, B64);
    const THUMB = '.convo > .composer-wrap .attach-pic:not([data-read=reading]) .attach-pic-open';
    await until(() => middle(THUMB, 0), 5000, 'the waiting picture').catch(() => {});
    const thumb = await middle(THUMB, 0);
    precondition('a picture waits in the message box', !!thumb, { thumb });
    if (thumb) await click(...thumb);
    const waiting = await byKeys('waits.png · 1 / 1');
    check('and the same on a picture still waiting to be sent', right(waiting, 'waits.png · 1 / 1'), waiting);
    await key('Escape');
  } finally {
    await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click())).catch(() => {});
    stub.rows = [];
    ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
  }
}
