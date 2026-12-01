// Share in the top bar copies the open conversation as plain text: each message as '<who>, <time>:'
// then its words, a sent file as its name in brackets; a 'Copied' tooltip shows under Share.
// Control: an empty conversation copies nothing and says 'Nothing to share yet'.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the Library).
import { createHash } from 'node:crypto';

export async function shareCopy({ check, precondition, ev, open, base, until, stub, session }) {
  const TXT = Buffer.from('share note\n');
  const fileId = createHash('sha256').update('share notes.txt').digest('hex');
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });

  // A stub clipboard: what Share writes lands in window.__copied.
  const stubClipboard = () => ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  const press = () => ev(() => document.querySelector('header.convo-head button.share')?.click());
  const look = () => ev(() => ({
    copied: window.__copied ?? null,
    tip: document.querySelector('.tip[role=tooltip]')?.textContent ?? null,
  }));

  // Control: no stored rows, Share copies nothing.
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => !!(await ev(() => document.querySelector('header.convo-head button.share'))), 30000, 'the Share button').catch(() => {});
  await stubClipboard();
  await press();
  await until(async () => (await look()).tip !== null, 3000, 'the share note').catch(() => {});
  const bare = await look();
  check('control: an empty conversation: Share copies nothing and says Nothing to share yet', Array.isArray(bare.copied) && bare.copied.length === 0 && bare.tip === 'Nothing to share yet', bare);

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'please read this', inserted_at: '2026-11-30T10:00:00Z', attachments: [{ id: fileId, media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${fileId}`, name: 'notes.txt' }] },
    { seq: 2, role: 'assistant', source_markdown: 'read it, all good', inserted_at: '2026-11-30T10:01:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 1, 30000, 'the stored rows').catch(() => {});
  const shown = await ev(() => document.querySelectorAll('.turn-attached').length);
  precondition('the stored rows are on the page', shown >= 1, { shown });
  await stubClipboard();
  await press();
  await until(async () => (await look()).copied?.length === 1, 3000, 'the copy').catch(() => {});
  await until(async () => (await look()).tip === 'Copied', 3000, 'the Copied note').catch(() => {});
  const done = await look();
  const text = done.copied?.[0] ?? '';
  const blocks = text.split('\n\n');
  check('stored rows with two messages and a file: Share writes both messages and [notes.txt] to the clipboard and shows Copied',
    done.copied?.length === 1 && done.tip === 'Copied' && blocks.length === 2
      && /^You, .+:\n\[notes\.txt\]\nplease read this$/.test(blocks[0])
      && /^.+, .+:\nread it, all good$/.test(blocks[1]) && !blocks[1].startsWith('You'),
    { done, blocks });

  stub.rows = [];
  stub.pictures.delete(`${session}/${fileId}`);
}
