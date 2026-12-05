// A sent text file opens in a reader inside BarkBot (components/TextFile.tsx), read from our attachment
// route, never as a download in a new tab: its name and size at the top, its lines numbered, Copy,
// Download and Close; Escape closes it and the focus goes back to the card. A file that is not UTF-8
// says so, with Download only. Run inside the stand-in's open conversation (behaviour.mjs, after openFiles).
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');

/** In an open reader: press Download, then Close (file-numbers*.mjs read the tab Download opens). */
export const downloadAndClose = (ev) => ev(() => {
  const d = document.querySelector('.text-reader');
  [...(d?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === 'Download')?.click();
  d?.querySelector('[aria-label="Close"]')?.click();
});

export async function textReader({ check, precondition, ev, open, base, until, stub, page, click, session }) {
  const NOTE = Buffer.from('first line\nsecond line\n');
  const ODD = Buffer.from([0xff, 0xfe, 0x00, 0x41]);
  const [noteId, oddId] = [NOTE, ODD].map(sha);
  for (const [id, bytes] of [[noteId, NOTE], [oddId, ODD]]) stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
  const ref = (id, bytes, name) => ({ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read these', attachments: [ref(noteId, NOTE, 'note.txt'), ref(oddId, ODD, 'odd.txt')] }];
  await open(`${base}/`);
  const cards = () => ev(() => [...document.querySelectorAll('.turn-attached .file-card')].map((x) => x.getAttribute('aria-label')));
  await until(async () => (await cards()).length === 2, 30000, 'the two file cards').catch(() => {});
  precondition('the stored row shows note.txt and odd.txt as cards', JSON.stringify(await cards()) === '["Open note.txt","Open odd.txt"]', { cards: await cards() });

  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const reader = () => ev(() => {
    const d = document.querySelector('[role="dialog"].text-reader');
    if (!d) return null;
    const label = document.getElementById(d.getAttribute('aria-labelledby'))?.textContent ?? null;
    const nums = [...d.querySelectorAll('.reader-num')].map((n) => n.textContent);
    const lines = [...d.querySelectorAll('.reader-code')].map((n) => n.textContent);
    const buttons = [...d.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim());
    return { label, nums, lines, buttons, why: d.querySelector('.reader-why')?.textContent ?? null, focusIn: d.contains(document.activeElement) };
  });
  const press = async (i) => {
    const at = await ev((n) => { const r = document.querySelectorAll('.turn-attached .file-card')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, i);
    if (at) await click(...at);
  };
  const escape = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); };
  const focused = () => ev(() => document.activeElement?.getAttribute('aria-label') ?? null);

  await press(0);
  await until(async () => ((await reader())?.lines.length ?? 0) > 0, 8000, 'the reader to show the text').catch(() => {});
  const shown = await reader();
  const opened = await ev(() => window.__opened);
  await escape();
  await until(async () => (await reader()) === null, 5000, 'the reader to close').catch(() => {});
  const after = await reader();
  const back = await focused();
  check('pressing a stored note.txt card opens a dialog named note.txt whose lines read the file with numbers 1 and 2, with Copy, Download and Close, nothing downloads, and Escape closes it with the focus back on the card',
    shown?.label === 'note.txt' && JSON.stringify(shown.nums) === '["1","2"]' && JSON.stringify(shown.lines) === '["first line","second line"]' && JSON.stringify(shown.buttons) === '["Copy","Download","Close"]' && shown.focusIn && opened.length === 0 && after === null && back === 'Open note.txt', { shown, opened, after, back });

  // A file that is not UTF-8: a line says so, no lines and no Copy; Download opens it at our route.
  await press(1);
  await until(async () => (await reader())?.why?.includes('UTF-8'), 8000, 'the reader to say it is not UTF-8').catch(() => {});
  const odd = await reader();
  await ev(() => [...document.querySelectorAll('.text-reader button')].find((b) => b.textContent.trim() === 'Download')?.click());
  const saved = await ev(() => window.__opened);
  await escape();
  check('a sent file that is not UTF-8 opens the reader saying so, with Download and Close only and no lines; its Download opens the file at our route in a new tab',
    odd?.label === 'odd.txt' && /not UTF-8/.test(odd.why ?? '') && odd.lines.length === 0 && JSON.stringify(odd.buttons) === '["Download","Close"]' && saved.length === 1 && saved[0][0] === `/api/chat/${session}/attachments/${oddId}?name=odd.txt` && saved[0][2] === 'noopener,noreferrer', { odd, saved });
  stub.rows = [];
  for (const id of [noteId, oddId]) stub.pictures.delete(`${session}/${id}`);
}
