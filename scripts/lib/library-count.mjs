// A dot on the Library tab marks pictures and files that came while the Library was not on show, until it is
// opened. The tab reads Library and no number, as 1.11.1's: how many the conversation holds is only in its
// accessible name, "Library, 2 items, 2 new". The dot is drawn by CSS from data-new.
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
      dot: lib ? lib.hasAttribute('data-new') : null,
      name: lib?.getAttribute('aria-label') ?? null,
      // What is drawn beside the word: the dot before it, and nothing after it (a number stood there).
      after: lib ? getComputedStyle(lib, '::after').content : null,
      dotted: lib ? getComputedStyle(lib, '::before').width === '6px' && getComputedStyle(lib, '::before').backgroundColor !== 'rgba(0, 0, 0, 0)' : null,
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
  check('control: a conversation with no files shows Library with no number, no dot and no extra name', bare.after === 'none' && bare.dot === false && bare.dotted === false && bare.name === null, bare);

  // A stored row adding two files, the Library never opened on this page: Library with a dot.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two files', attachments: names.map(ref) }];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 1, 30000, 'the stored row').catch(() => {});
  await toActivity();
  await until(async () => (await look()).dot === true, 5000, 'the dot').catch(() => {});
  const fresh = await look();
  precondition('the stored row is on the page with the panel on Activity', fresh.tab === 'Activity', fresh);
  check('with Activity open, a stored row adding two files makes the tab read Library with a dot and no number, named "Library, 2 items, 2 new" (control: no dot before)', fresh.text === 'Library' && fresh.after === 'none' && fresh.dot === true && fresh.dotted === true && fresh.name === 'Library, 2 items, 2 new' && bare.dot === false, fresh);

  await tab('Library');
  await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  const opened = await look();
  check('opening Library clears the dot, and the tab still draws no number', opened.after === 'none' && opened.dot === false && opened.dotted === false && opened.name === 'Library, 2 items', opened);
  await toActivity();
  const back = await look();
  check('back on Activity the dot stays gone: nothing came since the Library was on show (control: it showed before the Library opened)', fresh.dot === true && back.tab === 'Activity' && back.after === 'none' && back.dot === false && back.name === 'Library, 2 items', back);
}
