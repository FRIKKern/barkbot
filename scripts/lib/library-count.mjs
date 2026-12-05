// The Library tab says how many pictures and files the conversation holds, "Library 2" (none when
// empty), and a dot marks those that came while the Library was not on show, until it is opened.
// The number and dot are drawn by CSS from data-count and data-new, so the tab's text stays Library;
// its accessible name says "Library, 2 items, 2 new".
// Control: a conversation with no files shows Library with no number, no dot and no extra name.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryItems).
import { createHash } from 'node:crypto';

export async function libraryCount({ check, precondition, ev, open, base, until, stub, session }) {
  const TXT = Buffer.from('library count\n');
  const id = (s) => createHash('sha256').update(`library count ${s}`).digest('hex');
  const names = ['plan.txt', 'notes.txt'];
  for (const n of names) stub.pictures.set(`${session}/${id(n)}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  const ref = (n) => ({ id: id(n), media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${id(n)}`, name: n });

  const look = () => ev(() => {
    const tabs = [...document.querySelectorAll('aside.details [role=tab]')];
    const lib = tabs.find((t) => t.textContent.trim() === 'Library');
    return {
      tab: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() ?? null,
      text: lib?.textContent.trim() ?? null,
      count: lib?.getAttribute('data-count') ?? null,
      dot: lib ? lib.hasAttribute('data-new') : null,
      name: lib?.getAttribute('aria-label') ?? null,
      after: lib ? getComputedStyle(lib, '::after').content : null,
    };
  });
  const tab = (n) => ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === n)?.click(), n);
  const toActivity = async () => {
    await tab('Activity');
    await until(async () => (await look()).tab === 'Activity', 5000, 'the Activity tab').catch(() => {});
  };

  // Control: no files, no number and no dot.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'no files here' }];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 1, 30000, 'the stored row').catch(() => {});
  await toActivity();
  const bare = await look();
  precondition('the live page is up with the panel on Activity', bare.tab === 'Activity' && bare.text === 'Library', bare);
  check('control: a conversation with no files shows Library with no number, no dot and no extra name', bare.count === null && bare.dot === false && bare.name === null, bare);

  // A stored row adding two files, the Library never opened on this page: Library 2 with a dot.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two files', attachments: names.map(ref) }];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 1, 30000, 'the stored row').catch(() => {});
  await toActivity();
  await until(async () => (await look()).count === '2', 5000, 'the count').catch(() => {});
  const fresh = await look();
  precondition('the stored row is on the page with the panel on Activity', fresh.tab === 'Activity', fresh);
  check('with Activity open, a stored row adding two files makes the tab read Library 2 with a dot, named "Library, 2 items, 2 new" (control: no number or dot before)', fresh.text === 'Library' && fresh.count === '2' && fresh.dot === true && fresh.name === 'Library, 2 items, 2 new' && bare.count === null, fresh);

  await tab('Library');
  await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  const opened = await look();
  check('opening Library clears the dot and keeps the number', opened.count === '2' && opened.dot === false && opened.name === 'Library, 2 items', opened);
  await toActivity();
  const back = await look();
  check('back on Activity the dot stays gone: nothing came since the Library was on show (control: it showed before the Library opened)', fresh.dot === true && back.tab === 'Activity' && back.count === '2' && back.dot === false && back.name === 'Library, 2 items', back);
}
