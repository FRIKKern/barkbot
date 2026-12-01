// The Library tab reads its item count and carries a dot while items came since it was last open.
// With Activity on show, a stored row bringing two files makes the tab read Library 2 (drawn from
// data-count) with the dot, named "Library, 2 items, 2 new"; opening Library clears the dot, and
// back on Activity it reads Library 2 with no dot. Control: a conversation with no files shows
// Library with no number and no dot.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside the Library rules).
import { createHash } from 'node:crypto';

export async function libraryCount({ check, precondition, ev, open, base, until, stub, session }) {
  const TXT = Buffer.from('library count\n');
  const id = (s) => createHash('sha256').update(`library count ${s}`).digest('hex');
  const [oneId, twoId] = ['one.txt', 'two.txt'].map(id);
  const ref = (aid, name) => ({ id: aid, media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });

  const look = () => ev(() => {
    const tabs = [...document.querySelectorAll('aside.details [role=tab]')];
    const lib = tabs.find((t) => t.textContent.trim() === 'Library');
    const after = lib ? getComputedStyle(lib, '::after').content : null;
    const before = lib ? getComputedStyle(lib, '::before') : null;
    return {
      tab: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() ?? null,
      count: lib?.dataset.count ?? null,
      drawn: after && after !== 'none' && after !== 'normal' ? after : null,
      dot: !!lib?.hasAttribute('data-new') && before?.content !== 'none' && before?.display !== 'none',
      name: lib ? lib.getAttribute('aria-label') ?? lib.textContent.trim() : null,
      attached: document.querySelectorAll('.turn-attached').length,
    };
  });
  const toTab = async (n) => {
    await ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === n)?.click(), n);
    await until(async () => (await look()).tab === n, 5000, `the ${n} tab`).catch(() => {});
  };

  // Control: no files, the tab reads Library alone.
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => (await look()).tab !== null, 30000, 'the panel').catch(() => {});
  const bare = await look();
  check('control: a conversation with no files shows Library with no number and no dot', bare.tab === 'Activity' && bare.count === null && bare.drawn === null && !bare.dot && bare.name === 'Library', bare);

  // A stored row with two files arrives while Activity is on show.
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'two files', attachments: [ref(oneId, 'one.txt'), ref(twoId, 'two.txt')] }];
  await open(`${base}/`);
  await until(async () => (await look()).count === '2', 30000, 'the stored row').catch(() => {});
  const fresh = await look();
  precondition('the stored row is on the page with Activity on show', fresh.tab === 'Activity' && fresh.attached >= 1, fresh);
  check('with Activity open, a stored row adding two files makes the tab read Library 2 with a dot, named "Library, 2 items, 2 new"', fresh.count === '2' && fresh.drawn !== null && fresh.dot && fresh.name === 'Library, 2 items, 2 new', fresh);

  await toTab('Library');
  const opened = await look();
  check('opening Library clears the dot and keeps the count (control: the dot was there)', fresh.dot && opened.tab === 'Library' && !opened.dot && opened.count === '2' && opened.name === 'Library, 2 items', opened);

  await toTab('Activity');
  const back = await look();
  check('back on Activity the tab reads Library 2 with no dot: the two were seen', back.tab === 'Activity' && back.count === '2' && !back.dot && back.name === 'Library, 2 items', back);

  stub.rows = [];
}
