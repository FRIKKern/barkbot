// A sent text file opens in a reader inside BarkBot (TextFile.tsx), never as a download: a press on a
// stored note.txt card opens a dialog named note.txt with its lines numbered, no tab and no download,
// and Escape closes it with focus back on the card. A file that is not UTF-8 says so, Download only.
// Before this the card opened the route in a new tab, whose headers download it.
// Run inside the stand-in's open conversation (behaviour.mjs, after openFiles).
import { createHash } from 'node:crypto';

const sha = (b) => createHash('sha256').update(b).digest('hex');

export async function textReader({ check, precondition, ev, open, base, until, stub, page, click, session }) {
  const TEXT = Buffer.from('first line of the note\n  second, indented\n');
  const BAD = Buffer.from([0x68, 0x69, 0xff, 0xfe, 0x0a]);
  const [textId, badId] = [TEXT, BAD].map(sha);
  for (const [id, bytes] of [[textId, TEXT], [badId, BAD]]) stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
  const ref = (id, bytes, name) => ({ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two notes', attachments: [ref(textId, TEXT, 'note.txt'), ref(badId, BAD, 'odd.txt')] }];
  await open(`${base}/`);
  const cardAt = (i) => ev((n) => { const r = document.querySelectorAll('.turn-attached .file-card')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, i);
  await until(async () => !!(await cardAt(1)), 30000, 'the two file cards').catch(() => {});
  const at = await cardAt(0);
  precondition('the stored row shows its note.txt card', !!at, { at });
  if (!at) return;

  // Nothing may leave the page: no new tab, no link clicked to save, no navigation.
  await ev(() => {
    window.__opened = []; window.__saved = [];
    window.open = (...a) => { window.__opened.push(a); return null; };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.__saved.push(this.href); if (!this.download) click.call(this); };
  });
  const href0 = await ev(() => location.href);
  await click(...at);
  const dialog = () => ev(() => {
    const d = document.querySelector('[role=dialog].reader');
    if (!d) return null;
    return {
      name: document.getElementById(d.getAttribute('aria-labelledby') ?? '')?.textContent ?? null,
      modal: d.getAttribute('aria-modal'),
      lines: [...d.querySelectorAll('.reader-lines li')].map((li) => [li.querySelector('.reader-n')?.textContent, li.querySelector('.reader-line')?.textContent]),
      buttons: [...d.querySelectorAll('button')].map((b) => b.getAttribute('aria-label')),
    };
  });
  await until(async () => ((await dialog())?.lines.length ?? 0) > 0, 8000, 'the reader').catch(() => {});
  const seen = await dialog();
  const left = await ev(() => ({ opened: window.__opened.length, saved: window.__saved.length, href: location.href }));
  check('pressing a stored note.txt card opens a dialog named note.txt whose lines read the file with numbers 1 and 2, with Copy, Download and Close, and nothing downloads', seen?.name === 'note.txt' && seen.modal === 'true' && JSON.stringify(seen.lines) === JSON.stringify([['1', 'first line of the note'], ['2', '  second, indented']]) && JSON.stringify(seen.buttons) === JSON.stringify(['Copy', 'Download', 'Close']) && left.opened === 0 && left.saved === 0 && left.href === href0, { seen, left, href0 });

  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(async () => !(await dialog()), 3000, 'the reader to close').catch(() => {});
  const after = await ev(() => ({ open: !!document.querySelector('[role=dialog].reader'), focus: document.activeElement?.getAttribute('aria-label') ?? null, inert: document.querySelectorAll('.app > [inert]').length }));
  check('Escape closes the reader with the focus back on the note.txt card, and nothing behind it is left inert', !after.open && after.focus === 'Open note.txt' && after.inert === 0, { after });

  // A file that is not UTF-8: one plain line, Download and Close only, no lines.
  const bad = await cardAt(1);
  if (bad) await click(...bad);
  await until(() => ev(() => !!document.querySelector('.reader .reader-why')), 8000, 'the not-UTF-8 line').catch(() => {});
  const odd = { ...(await dialog()), why: await ev(() => document.querySelector('.reader .reader-why')?.textContent ?? null) };
  check('a sent file that is not UTF-8 opens the reader saying so, with Download and Close only and no lines', odd.name === 'odd.txt' && /not UTF-8/.test(odd.why ?? '') && odd.lines?.length === 0 && JSON.stringify(odd.buttons) === JSON.stringify(['Download', 'Close']), { odd });
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(async () => !(await dialog()), 3000, 'the reader to close').catch(() => {});

  stub.rows = [];
  for (const id of [textId, badId]) stub.pictures.delete(`${session}/${id}`);
}
