// Home and End in the picture viewer go to the message's first and last picture, as Left and Right
// step: the line, the picture and the strip's current thumb follow, focus stays in the Prompt. With
// words in the viewer's box they move the caret only (the control). Before, Home and End did nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after pictureViewer).
import { createHash } from 'node:crypto';

const NAMES = ['one.png', 'two.png', 'three.png', 'four.png', 'five.png'];

export async function viewerEnds({ check, precondition, ev, open, base, until, key, stub, click, session, page }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer ends ${n}`).digest('hex'));
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' }));
  const route = (id) => `/api/chat/${session}/attachments/${id}`;
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'five pictures', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  await open(`${base}/`);
  const tiles = () => ev(() => [...document.querySelectorAll('.turn-attached .picture-tiles .tile-open')].map((t) => { const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  await until(async () => (await tiles()).length === 3, 30000, 'the three tiles').catch(() => {});
  const t = await tiles();
  precondition('the stored row with five pictures shows three tiles', t.length === 3, { t: t.length });
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    if (!d) return { open: false };
    return {
      open: true,
      line: d.querySelector('.viewer-caption')?.textContent,
      img: d.querySelector('.viewer-stage img')?.getAttribute('src'),
      current: [...d.querySelectorAll('.viewer-thumb')].map((b, i) => (b.getAttribute('aria-current') === 'true' ? i : -1)).filter((i) => i >= 0),
      focus: d.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null,
    };
  });
  const shows = (s, n) => s.open && s.line === `${NAMES[n - 1]} · ${n} / 5` && s.img === route(ids[n - 1]) && s.current.length === 1 && s.current[0] === n - 1 && s.focus === 'Prompt';
  if (t[1]) await click(...t[1]);
  await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
  const start = await seen();
  precondition('the second tile opens the viewer at "two.png · 2 / 5" with the Prompt focused', shows(start, 2), { start });
  await key('End');
  const end = await seen();
  await key('Home');
  const home = await seen();
  check('a five-picture message opened at the second: End shows 5 / 5 and Home shows 1 / 5, the picture and the strip\'s current thumb following, focus kept in the Prompt (both did nothing before)',
    shows(end, 5) && shows(home, 1), { end, home });
  await key('End');
  await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.focus());
  await page.send('Input.insertText', { text: 'words' });
  await key('Home');
  const typed = await seen();
  const boxWords = await ev(() => document.querySelector('[role=dialog].viewer .prompt')?.innerText.trim());
  check('control: with words in the viewer\'s box Home leaves the picture where it is (5 / 5; the caret moves)', boxWords === 'words' && shows(typed, 5), { boxWords, typed });
  await ev(() => { const b = document.querySelector('[role=dialog].viewer .prompt'); if (b) { b.replaceChildren(); b.dispatchEvent(new Event('input', { bubbles: true })); } });
  await key('Escape');
  stub.rows = [];
  ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
}
