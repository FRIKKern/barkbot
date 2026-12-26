// The Library tab's dot remembers what was seen across a reload: the count last on show is kept per
// bot in this browser (localStorage barkbot.librarySeen.<bot id>). Open the Library of a bot with 2
// pictures, go to Activity, reload: no dot. A third picture brings the dot back, "1 new".
// Control: the same bot with its Library never opened in this browser (open() clears the kept count)
// shows the dot on both pictures.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryCount).
import { createHash } from 'node:crypto';

export async function librarySeenReload({ check, precondition, ev, open, reload, base, until, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = (s) => createHash('sha256').update(`library seen reload ${s}`).digest('hex');
  const names = ['one.png', 'two.png', 'three.png'];
  for (const n of names) stub.pictures.set(`${session}/${id(n)}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (n) => ({ id: id(n), media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id(n)}`, name: n });
  const rows = (k) => names.slice(0, k).map((n, i) => ({ seq: i + 1, role: 'user', source_markdown: `picture ${i + 1}`, attachments: [ref(n)] }));

  const look = () => ev(() => {
    const tabs = [...document.querySelectorAll('aside.details [role=tab]')];
    const lib = tabs.find((t) => t.textContent.trim() === 'Library');
    return {
      tab: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() ?? null,
      count: /^Library, (\d+) items?/.exec(lib?.getAttribute('aria-label') ?? '')?.[1] ?? null, // said, not drawn
      dot: lib ? lib.hasAttribute('data-new') : null,
      name: lib?.getAttribute('aria-label') ?? null,
    };
  });
  const tab = async (n) => {
    await ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === n)?.click(), n);
    await until(async () => (await look()).tab === n, 5000, `the ${n} tab`).catch(() => {});
  };
  const counted = (c) => until(async () => (await look()).count === c, 30000, `Library ${c}`).catch(() => {});

  // Control: Library never opened in this browser, two pictures: the dot shows on both.
  stub.rows = rows(2);
  await open(`${base}/`);
  await tab('Activity');
  await counted('2');
  const never = await look();
  precondition('the live page is up with two stored pictures and the panel on Activity', never.tab === 'Activity' && never.count === '2', never);
  check('control: a bot whose Library was never opened in this browser shows the dot, "Library, 2 items, 2 new"', never.dot === true && never.name === 'Library, 2 items, 2 new', never);

  // Open the Library, go to Activity, reload: what was seen is kept, no dot.
  await tab('Library');
  await tab('Activity');
  await reload();
  await tab('Activity');
  await counted('2');
  const kept = await look();
  check('after the Library was opened, a reload on Activity shows Library with no dot, its 2 items said (control: the dot showed before it was opened)', never.dot === true && kept.tab === 'Activity' && kept.count === '2' && kept.dot === false && kept.name === 'Library, 2 items', kept);

  // A third picture, then a reload: the dot is back for the one new picture.
  stub.rows = rows(3);
  await reload();
  await tab('Activity');
  await counted('3');
  const third = await look();
  check('a third picture after the reload brings the dot back, "Library, 3 items, 1 new"', third.tab === 'Activity' && third.count === '3' && third.dot === true && third.name === 'Library, 3 items, 1 new', third);
}
