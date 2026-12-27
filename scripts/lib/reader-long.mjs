// A long text file opens at once in the reader (components/TextFile.tsx): it draws only the lines in view
// and a margin, inside a spacer as tall as every line, so a 50,000-line file holds a few hundred lines in
// the page, not 50,000. Scrolled to the bottom, line 50000 is drawn and in view with its text. All of it chosen
// with Command+A and copied is the whole file, one line chosen is that line. Control: a 30-line file draws all 30. Run inside the stand-in's open conversation (behaviour.mjs, after textReader).
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const file = (n) => Buffer.from(Array.from({ length: n }, (_, i) => `row ${i + 1}\n`).join(''));

export async function readerLong({ check, precondition, ev, open, base, until, stub, page, click, session }) {
  const LONG = file(50000);
  const SHORT = file(30);
  const [longId, shortId] = [LONG, SHORT].map(sha);
  for (const [id, bytes] of [[longId, LONG], [shortId, SHORT]]) stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
  const ref = (id, bytes, name) => ({ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read these', attachments: [ref(longId, LONG, 'long.txt'), ref(shortId, SHORT, 'short.txt')] }];
  await open(`${base}/`);
  const cards = () => ev(() => [...document.querySelectorAll('.turn-attached .file-card')].map((x) => x.getAttribute('aria-label')));
  await until(async () => (await cards()).length === 2, 30000, 'the two file cards').catch(() => {});
  precondition('the stored row shows long.txt and short.txt as cards', JSON.stringify(await cards()) === '["Open long.txt","Open short.txt"]', { cards: await cards() });

  const press = async (i) => {
    const at = await ev((n) => { const r = document.querySelectorAll('.turn-attached .file-card')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, i);
    if (at) await click(...at);
  };
  // The drawn lines, and the last one: its number, text, and whether it sits inside the scroll's view.
  const reader = () => ev(() => {
    const box = document.querySelector('.text-reader .reader-text');
    if (!box) return null;
    const lines = box.querySelectorAll('.reader-line');
    const end = lines[lines.length - 1];
    const v = box.getBoundingClientRect(), r = end?.getBoundingClientRect();
    return {
      drawn: lines.length,
      num: end?.querySelector('.reader-num')?.textContent ?? null,
      text: end?.querySelector('.reader-code')?.textContent ?? null,
      inView: !!r && r.top >= v.top && r.bottom <= v.bottom + 1,
      nums: [...lines].map((l) => l.querySelector('.reader-num')?.textContent),
    };
  });
  const escape = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); };
  const closed = () => until(async () => !(await ev(() => !!document.querySelector('.text-reader'))), 5000, 'the reader to close').catch(() => {});

  await press(0);
  await until(async () => ((await reader())?.drawn ?? 0) > 0, 15000, 'the reader to show long.txt').catch(() => {});
  const top = await reader();
  // Everything chosen by the keys here at the top, and copied from the far end, where none of the lines first drawn are left.
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers });
  await ev(() => { const b = document.querySelector('.text-reader .reader-text'); if (b) b.scrollTop = b.scrollHeight; });
  await until(async () => (await reader())?.num === '50000', 5000, 'line 50000 to be drawn').catch(() => {});
  const bottom = await reader();
  // What a copy of the chosen text gives: the reader's own answer to the copy, else what the browser would take. Nothing goes to the machine's clipboard.
  const copied = () => ev((n) => {
    const chosen = getSelection(), at = chosen.anchorNode, clipboardData = new DataTransfer();
    const e = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData });
    (at instanceof Element ? at : at?.parentElement ?? document.body).dispatchEvent(e);
    const text = e.defaultPrevented ? clipboardData.getData('text/plain') : String(chosen);
    return { length: text.length, start: text.slice(0, 12), end: text.slice(-12), file: text === Array.from({ length: n }, (_, i) => `row ${i + 1}\n`).join('') };
  }, 50000);
  const all = await copied();
  await ev(() => { const last = [...document.querySelectorAll('.text-reader .reader-code')].at(-1); if (last) getSelection().selectAllChildren(last); });
  const part = await copied();
  await escape();
  await closed();
  check('a stored 50,000-line text file: the reader holds fewer than 1,000 .reader-line elements and scrolling to the bottom shows line 50000 with its text',
    top?.drawn > 0 && top.drawn < 1000 && top.nums[0] === '1' && bottom?.drawn > 0 && bottom.drawn < 1000 && bottom.num === '50000' && bottom.text === 'row 50000' && bottom.inView,
    { top: top && { ...top, nums: top.nums.slice(0, 3) }, bottom: bottom && { ...bottom, nums: bottom.nums.slice(-3) } });
  check('Command+A (Ctrl+A off a Mac) in it, scrolled to its end and copied: all 50,000 lines are in the copy, not the few that are drawn; one line chosen is copied alone',
    all.file && all.length === LONG.length && part.length === 9 && part.start === 'row 50000', { all, part, whole: LONG.length });

  await press(1);
  await until(async () => ((await reader())?.drawn ?? 0) > 0, 8000, 'the reader to show short.txt').catch(() => {});
  const short = await reader();
  await escape();
  await closed();
  check('control: a stored 30-line text file draws all 30 lines, numbered 1 to 30',
    short?.drawn === 30 && JSON.stringify(short.nums) === JSON.stringify(Array.from({ length: 30 }, (_, i) => String(i + 1))) && short.text === 'row 30', { short: short && { ...short, nums: short.nums.slice(-3) } });
  stub.rows = [];
  for (const id of [longId, shortId]) stub.pictures.delete(`${session}/${id}`);
}
