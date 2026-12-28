// The text reader's Copy (components/TextFile.tsx): a press puts the file's text on the clipboard, the
// button reads Copied and a polite role=status says Copied; 2 s later the button reads Copy again. With
// navigator.clipboard removed (a page over plain http) it falls back to the hidden textarea and the copy
// command (chat/copy-text.ts copyText), and the focus stays in the reader. Refused both ways, at once after a copy that
// worked, the button and the status say Could not copy, not Copied. Control: Download still opens the file at our route. Run inside the stand-in's open conversation (behaviour.mjs, after textReader).
import { createHash } from 'node:crypto';

export async function readerCopy({ check, precondition, ev, open, base, until, wait, stub, click, session }) {
  const TEXT = 'copy me\nsecond line\n';
  const bytes = Buffer.from(TEXT);
  const id = createHash('sha256').update(bytes).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type: 'text/plain' });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'copy this', attachments: [{ id, media_type: 'text/plain', byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'copy.txt' }] }];
  await open(`${base}/`);
  const card = () => ev(() => [...document.querySelectorAll('.turn-attached .file-card')].map((x) => x.getAttribute('aria-label')));
  await until(async () => (await card()).length === 1, 30000, 'the file card').catch(() => {});
  precondition('the stored row shows copy.txt as a card', JSON.stringify(await card()) === '["Open copy.txt"]', { card: await card() });

  await ev(() => {
    window.__opened = [];
    window.open = (...a) => { window.__opened.push(a); return null; };
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__copied.push(t); } } });
  });
  const at = await ev(() => { const r = document.querySelector('.turn-attached .file-card')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (at) await click(...at);
  const look = () => ev(() => {
    const d = document.querySelector('[role="dialog"].text-reader');
    const copy = d ? [...d.querySelectorAll('button')].find((b) => /^(Cop|Could not copy$)/.test(b.textContent.trim())) : null;
    return {
      lines: d ? d.querySelectorAll('.reader-code').length : 0,
      button: copy?.textContent.trim() ?? null,
      said: d?.querySelector('.reader-actions [role="status"]')?.textContent ?? null,
      copied: window.__copied,
      left: document.querySelectorAll('body > textarea[readonly]').length,
      focusIn: !!d && d.contains(document.activeElement),
      opened: window.__opened,
    };
  });
  const press = (word) => ev((w) => [...document.querySelectorAll('.text-reader button')].find((b) => b.textContent.trim() === w)?.click(), word);
  await until(async () => (await look()).lines > 0, 8000, 'the reader to show the text').catch(() => {});
  const shown = await look();
  precondition('the reader shows copy.txt with Copy and an empty status', shown.lines === 2 && shown.button === 'Copy' && shown.said === '', { shown });

  await press('Copy');
  await until(async () => (await look()).said === 'Copied', 3000, 'Copied').catch(() => {});
  const done = await look();
  await wait(2500);
  const later = await look();
  check('in the text reader, Copy puts the whole file on a stub clipboard, the button reads Copied and a role=status says Copied; 2.5 s later the button reads Copy and the status is empty',
    JSON.stringify(done.copied) === JSON.stringify([TEXT]) && done.button === 'Copied' && done.said === 'Copied' && later.button === 'Copy' && later.said === '', { done, later });

  // No clipboard API: the copy command records the hidden textarea's text.
  await ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    document.execCommand = (cmd) => {
      if (cmd !== 'copy') return false;
      window.__copied.push([...document.querySelectorAll('body > textarea[readonly]')].pop()?.value ?? null);
      return true;
    };
    [...document.querySelectorAll('.text-reader button')].find((b) => b.textContent.trim() === 'Copy')?.focus();
  });
  await press('Copy');
  await until(async () => (await look()).said === 'Copied', 3000, 'Copied without the clipboard API').catch(() => {});
  const bare = await look();
  check('with navigator.clipboard removed, the reader\'s Copy still puts the file\'s text on the clipboard through the copy command, says Copied, leaves no textarea and keeps the focus in the reader',
    JSON.stringify(bare.copied) === JSON.stringify([TEXT]) && bare.button === 'Copied' && bare.said === 'Copied' && bare.left === 0 && bare.focusIn, { bare });

  // The copy command refuses too, while the last Copied still stands.
  await ev(() => { window.__copied = []; window.__refused = 0; document.execCommand = () => { window.__refused++; return false; }; });
  await ev(() => document.querySelector('.text-reader .reader-button')?.click()); // by its place: its word is Copied still
  await until(async () => (await look()).said === 'Could not copy', 3000, 'Could not copy').catch(() => {});
  const no = { ...(await look()), refused: await ev(() => window.__refused) };
  check('refused both ways, a moment after a copy that worked: the button and the role=status say Could not copy (before, both went on saying Copied), with no textarea left and the focus in the reader',
    no.refused === 1 && no.copied.length === 0 && no.button === 'Could not copy' && no.said === 'Could not copy' && no.left === 0 && no.focusIn, { no });

  await press('Download');
  const saved = (await look()).opened;
  check('control: the reader\'s Download still opens copy.txt at our route in a new tab',
    saved.length === 1 && saved[0][0] === `/api/chat/${session}/attachments/${id}?name=copy.txt` && saved[0][1] === '_blank' && saved[0][2] === 'noopener,noreferrer', { saved });

  await ev(() => document.querySelector('.text-reader [aria-label="Close"]')?.click());
  stub.rows = [];
  stub.pictures.delete(`${session}/${id}`);
}
