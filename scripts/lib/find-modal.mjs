// Command+F (Ctrl+F off a Mac) while a sent text file's reader is open (components/TextFile.tsx) opens
// the reader's own find: FindBar.tsx leaves the key alone, so no find bar waits behind the inert
// page, also after Close. Control: with no dialog, Command+F opens the bar and takes the key. Run
// inside the stand-in's open conversation (behaviour.mjs, beside text-reader.mjs).
import { createHash } from 'node:crypto';

/** In the page: whether the open reader hears its keys. It is drawn before it does: it makes the page behind inert and starts to
 *  listen in one go, a moment later, and leaves Command+F alone until its text is there (TextFile.tsx). */
export const readerHears = () => {
  const reader = document.querySelector('[role="dialog"].text-reader');
  return !!reader?.querySelector('.reader-text') && [...document.body.children].some((c) => c !== reader && c.hasAttribute('inert'));
};

export async function findModal({ check, precondition, ev, open, base, until, stub, page, click, session }) {
  const NOTE = Buffer.from('oak line\nsecond line\n');
  const id = createHash('sha256').update(NOTE).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: NOTE.toString('base64'), media_type: 'text/plain' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'read this', attachments: [{ id, media_type: 'text/plain', byte_size: NOTE.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'note.txt' }] }];
  await open(`${base}/`);
  const card = () => ev(() => { const r = document.querySelector('.turn-attached .file-card')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  await until(async () => !!(await card()), 30000, 'the note.txt card').catch(() => {});
  precondition('the stored row shows note.txt as a card and no find bar', !!(await card()) && !(await ev(() => !!document.querySelector('.find-bar'))), {});

  // Registered after FindBar's own window listener and before the reader's, so it reads the key once FindBar has had it.
  await ev(() => { window.__findKeys = []; window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f') window.__findKeys.push(e.defaultPrevented); }); });
  const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2;
  const press = async (key, code, vk, mods = 0) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers: mods });
  };
  const read = () => ev(() => ({ reader: !!document.querySelector('[role="dialog"].text-reader'), bar: !!document.querySelector('.find-bar'), find: !!document.querySelector('.text-reader .reader-find'), prevented: window.__findKeys.at(-1) ?? null, keys: window.__findKeys.length }));

  const at = await card();
  if (at) await click(...at);
  let hears = false;
  await until(async () => (hears = await ev(readerHears)), 15000, 'the reader to hear its keys').catch(() => {});
  await press('f', 'KeyF', 70, modifiers);
  await until(async () => { const s = await read(); return s.keys === 1 && s.find; }, 3000, 'the key to arrive and the reader find').catch(() => {});
  const over = await read();
  await ev(() => document.querySelector('.text-reader [aria-label="Close"]')?.click());
  await until(async () => !(await read()).reader, 5000, 'the reader to close').catch(() => {});
  await until(async () => (await read()).bar, 1000, 'a find bar').catch(() => {});
  const after = await read();
  check('open a sent text file, Command+F: FindBar leaves the key, the reader\'s find opens and no .find-bar exists, also after Close',
    over.reader && over.keys === 1 && over.prevented === false && over.find && !over.bar && !after.reader && !after.bar, { hears, over, after });

  await press('f', 'KeyF', 70, modifiers);
  await until(async () => (await read()).bar, 3000, 'the find bar').catch(() => {});
  const plain = await read();
  check('control: with no dialog Command+F opens the bar and takes the key', plain.keys === 2 && plain.prevented === true && plain.bar, { plain });
  await press('Escape', 'Escape', 27);
  await until(async () => !(await read()).bar, 3000, 'the bar closed').catch(() => {});
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
