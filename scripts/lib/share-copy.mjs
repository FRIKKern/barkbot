// Share in the top bar copies the open conversation as plain text: each message as '<who>, <time>:'
// then its words, a sent file as its name in brackets; a 'Copied' tooltip shows under Share. An
// answered question copies as its question under the bot, then 'You, <time>:' over the chosen letter
// and label (a plain reply still copies under the bot alone); a stored picture with no
// name copies as [picture]. A message from an earlier year names its year in the time; this year's
// messages name none.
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

  // An answered question (Barkpark keeps the chosen answers on its stored row) and a stored
  // picture whose row has no name. Control: the question's card is on the page.
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const picId = createHash('sha256').update('share nameless picture').digest('hex');
  stub.pictures.set(`${session}/${picId}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'pick one', inserted_at: '2026-11-30T11:00:00Z', attachments: [{ id: picId, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${picId}` }] },
    { seq: 2, role: 'question', source_markdown: 'AskUserQuestion', inserted_at: '2026-11-30T11:01:00Z', metadata: { request_id: 'q-share', tool_name: 'AskUserQuestion', approval_status: 'allowed', input: { questions: [{ question: 'Which fruit?', multiSelect: false, options: [{ label: 'apple' }, { label: 'pear' }, { label: 'plum' }] }] }, answers: { 'Which fruit?': 'pear' } } },
  ];
  await open(`${base}/`);
  await until(async () => !!(await ev(() => document.querySelector('[aria-label="Your answer"]'))), 30000, 'the answered card').catch(() => {});
  precondition('the answered question card is on the page', !!(await ev(() => document.querySelector('[aria-label="Your answer"]'))), {});
  await stubClipboard();
  await press();
  await until(async () => (await look()).copied?.length === 1, 3000, 'the copy').catch(() => {});
  const asked = await look();
  const qBlocks = (asked.copied?.[0] ?? '').split('\n\n');
  check('a stored answered question copies as <bot>, <time>: then its question, and You, <time>: then B. pear (with a nameless stored picture as [picture])',
    asked.copied?.length === 1 && qBlocks.length === 3
      && /^You, .+:\n\[picture\]\npick one$/.test(qBlocks[0])
      && /^.+, .+:\nWhich fruit\?$/.test(qBlocks[1]) && !qBlocks[1].startsWith('You')
      && /^You, .+:\nB\. pear$/.test(qBlocks[2]),
    { asked, qBlocks });

  // A conversation across New Year: last year's row names its year, this year's names none.
  const Y = new Date().getFullYear();
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'last year line', inserted_at: `${Y - 1}-06-15T12:00:00Z` },
    { seq: 2, role: 'assistant', source_markdown: 'this year line', inserted_at: `${Y}-06-15T12:00:00Z` },
  ];
  await open(`${base}/`);
  await until(async () => /this year line/.test(await ev(() => document.body.innerText)), 30000, 'the two-year rows').catch(() => {});
  precondition('the two-year rows are on the page', /this year line/.test(await ev(() => document.body.innerText)), {});
  await stubClipboard();
  await press();
  await until(async () => (await look()).copied?.length === 1, 3000, 'the copy').catch(() => {});
  const years = await look();
  const yBlocks = (years.copied?.[0] ?? '').split('\n\n');
  check("Share of a conversation across New Year: last year's message names its year, this year's names none",
    years.copied?.length === 1 && yBlocks.length === 2
      && new RegExp(`^You, [A-Z][a-z]{2} \\d+, ${Y - 1}, .+:\\nlast year line$`).test(yBlocks[0])
      && /^.+, [A-Z][a-z]{2} \d+, \d+:\d{2}\s[AP]M:\nthis year line$/.test(yBlocks[1]),
    { years, yBlocks });

  stub.rows = [];
  stub.pictures.delete(`${session}/${fileId}`);
  stub.pictures.delete(`${session}/${picId}`);
}
