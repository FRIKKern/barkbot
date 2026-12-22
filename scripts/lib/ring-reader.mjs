// The text reader's text lies flush with the window's right and bottom edges (cards.css .reader-text): Tab to it
// draws the keyboard's blue ring whole, inside those edges (base.css; the other surfaces: keyboard-ring.mjs).
// Run inside the stand-in's open conversation (behaviour.mjs, after reader-find).
import { createHash } from 'node:crypto';
import { BLUE, keyboard } from './keyboard-ring.mjs';

const FILE = Buffer.from('one\ntwo\nthree\n');

export async function ringReader({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, session }) {
  const id = createHash('sha256').update(FILE).digest('hex');
  const { tab, settled, stop } = keyboard({ ev, page, wait });
  const card = () => ev(() => { const r = document.querySelector('.turn-attached .file-card')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  const reader = () => ev(() => !!document.querySelector('.text-reader .reader-line'));
  stub.pictures.set(`${session}/${id}`, { data: FILE.toString('base64'), media_type: 'text/plain' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read this', attachments: [{ id, media_type: 'text/plain', byte_size: FILE.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'ring.txt' }] }];
  try {
    await open(`${base}/`); await windowFocus(true);
    await until(async () => !!(await card()), 30000, 'the ring.txt card').catch(() => {});
    const at = await card();
    if (at) await click(...at);
    await until(reader, 15000, 'the reader to show ring.txt').catch(() => {});
    precondition('the text reader shows ring.txt', await reader(), {});
    let on = null;
    for (let i = 0; i < 12 && on?.cls !== 'reader-text'; i++) { await tab(); await settled(); on = await stop(); }
    check('Tab to the text reader\'s text draws one whole blue ring, inside the window\'s edges', on?.cls === 'reader-text' && on.ring === `solid 2px ${BLUE}` && on.cut === null && on.reads >= 3, on);
  } finally {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await until(async () => !(await reader()), 5000, 'the reader to close').catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
