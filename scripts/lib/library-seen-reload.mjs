// The Library tab's dot remembers what was seen across a reload: the count last on show is kept per
// bot in this browser (localStorage barkbot.librarySeen.<bot id>). Open the Library of a bot with 2
// pictures, go to Activity, reload: no dot. A third picture brings the dot back, "1 new".
// Control: the same bot with its Library never opened in this browser (open() clears the kept count)
// shows the dot on both pictures.
// A picture delivered to a closed or covered Library stays new. A failed send leaves the next picture new too.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryCount).
import { createHash } from 'node:crypto';

export async function librarySeenReload(args) {
  const { stub, open, base, precondition } = args;
  precondition('no send is held before the Library check', !stub.holdSend && stub.heldSends.length === 0, { held: stub.heldSends.length });
  const before = { rows: stub.rows, pictures: stub.pictures, uploads: stub.uploads, keyed: stub.keyed };
  try {
    stub.pictures = new Map(stub.pictures);
    stub.uploads = [];
    stub.keyed = [];
    await seenOnScreen(args);
  } finally {
    stub.holdSend = false;
    stub.heldSends.splice(0).forEach((answer) => answer(false));
    Object.assign(stub, before);
    await open(`${base}/`); // Leave no restored attachment or Library count for the next rule.
  }
}

async function seenOnScreen({ check, precondition, ev, open, reload, base, until, stub, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const id = (s) => createHash('sha256').update(`library seen reload ${s}`).digest('hex');
  const names = ['one.png', 'two.png', 'three.png', 'visible.png', 'closed.png', 'covered.png', 'next.png'];
  for (const n of names) stub.pictures.set(`${session}/${id(n)}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (n) => ({ id: id(n), media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id(n)}`, name: n });
  const rows = (k) => names.slice(0, k).map((n, i) => ({ seq: i + 1, role: 'user', source_markdown: `picture ${i + 1}`, attachments: [ref(n)] }));

  const look = () => ev(() => {
    const tabs = [...document.querySelectorAll('aside.details [role=tab]')];
    const lib = tabs.find((t) => t.textContent.trim() === 'Library');
    return {
      open: document.querySelector('.app')?.dataset.panel === 'open',
      covered: !!document.querySelector('.bot-page'),
      inert: document.querySelector('aside.details')?.inert,
      listed: [...document.querySelectorAll('aside.details .library-name')].map((n) => n.textContent),
      tab: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.textContent.trim() ?? null,
      count: /^Library, (\d+) items?/.exec(lib?.getAttribute('aria-label') ?? '')?.[1] ?? null, // said, not drawn
      dot: lib ? lib.hasAttribute('data-new') : null,
      name: lib?.getAttribute('aria-label') ?? null,
    };
  });
  const onTab = async (tab, count) => {
    const s = await look();
    precondition(`the open panel is on ${tab} with ${count} items`, s.open && !s.covered && s.inert === false && s.tab === tab && s.count === String(count), s);
    return s;
  };
  const tab = async (n, count) => {
    await onTab(n === 'Library' ? 'Activity' : 'Library', count);
    await ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === n).click(), n);
    await until(async () => (await look()).tab === n, 15000, `the ${n} tab`);
    return onTab(n, count);
  };
  const counted = (c) => until(async () => (await look()).count === String(c), 30000, `Library ${c}`);

  // Control: Library never opened in this browser, two pictures: the dot shows on both.
  stub.rows = rows(2);
  await open(`${base}/`);
  await counted('2');
  const never = await onTab('Activity', 2);
  precondition('the live page is up with two stored pictures and the panel on Activity', never.tab === 'Activity' && never.count === '2', never);
  check('control: a bot whose Library was never opened in this browser shows the dot, "Library, 2 items, 2 new"', never.dot === true && never.name === 'Library, 2 items, 2 new', never);

  // Open the Library, go to Activity, reload: what was seen is kept, no dot.
  await tab('Library', 2);
  await tab('Activity', 2);
  await reload();
  await counted('2');
  const kept = await look();
  check('after the Library was opened, a reload on Activity shows Library with no dot, its 2 items said (control: the dot showed before it was opened)', never.dot === true && kept.tab === 'Activity' && kept.count === '2' && kept.dot === false && kept.name === 'Library, 2 items', kept);

  // A third picture, then a reload: the dot is back for the one new picture.
  stub.rows = rows(3);
  await reload();
  await counted('3');
  const third = await look();
  check('a third picture after the reload brings the dot back, "Library, 3 items, 1 new"', third.tab === 'Activity' && third.count === '3' && third.dot === true && third.name === 'Library, 3 items, 1 new', third);

  const deliver = (message) => {
    const streams = stub.streams.filter((s) => s.sid === session && !s.destroyed);
    precondition('the conversation has a stream', streams.length > 0, { session });
    const row = { ...message, seq: stub.rows.length + 1 };
    stub.rows = [...stub.rows, row];
    for (const s of streams) s.write(`id: ${row.seq}\nevent: message\ndata: ${JSON.stringify(row)}\n\n`);
  };
  const cleared = (s, count) => s.dot === false && s.name === `Library, ${count} items`;
  const fresh = (s, count) => s.dot === true && s.name === `Library, ${count} items, 1 new`;
  const arrive = async (count) => {
    const before = await look();
    precondition('the previous count has no new mark', cleared(before, count - 1), before);
    deliver(rows(count).at(-1));
    await counted(count);
  };
  await tab('Library', 3);
  await arrive(4);
  const visible = await onTab('Library', 4);
  const back = await tab('Activity', 4);
  check('control: a picture arriving in view is already seen on Activity', visible.listed[0] === 'visible.png' && cleared(visible, 4) && cleared(back, 4), { visible, back });

  for (const [count, cover] of [[5, false], [6, true]]) {
    const shown = await tab('Library', count - 1);
    precondition('Library is showing the previous picture and the new mark is gone', shown.listed[0] === names[count - 2] && cleared(shown, count - 1), shown);
    await ev((cover) => document.querySelector(cover ? 'aside.details .bot-gear' : 'aside.details button[aria-label="Close"]').click(), cover);
    const hidden = (s) => s.tab === 'Library' && s.inert && s.open === cover && s.covered === cover;
    await until(async () => hidden(await look()), 15000, 'Library to be inert');
    await arrive(count);
    // The next render flushes the picture's effects before the reload can interrupt them.
    const marker = `after ${names[count - 1]}`;
    const received = () => ev((m) => document.querySelector('.transcript')?.textContent.includes(m), marker);
    precondition('the later message is absent', (await received()) === false, { marker });
    deliver({ role: 'user', source_markdown: marker });
    await until(received, 30000, marker);
    const behind = await look();
    precondition('the new picture reached the hidden list', hidden(behind) && behind.listed[0] === names[count - 1], behind);
    await reload();
    await counted(count);
    const again = await onTab('Activity', count);
    check(`a picture arriving while Library is ${cover ? 'covered' : 'closed'} is new after reload`, fresh(again, count), { behind, again });
  }

  // Upload succeeds, then the send fails after the person leaves Library.
  const start = await tab('Library', 6);
  precondition('opening Library cleared its mark and the box is empty', cleared(start, 6) && start.listed.length === 6 &&
    await ev(() => !document.querySelector('.composer-attachments [role=listitem], .composer-refused, .convo .round-send[aria-label="Send message"]')), start);
  await ev(() => {
    const input = document.querySelector('.convo > .composer-wrap input[type=file]'), dt = new DataTransfer();
    dt.items.add(new File(['library send'], 'pending.txt', { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const ready = () => ev(() => !!document.querySelector('.convo .attach-file[aria-label="pending.txt"]:not([data-read=reading])'));
  await until(ready, 15000, 'pending.txt read in the box');
  const before = await onTab('Library', 6);
  precondition('no previous upload, send, failure or pending row', !stub.uploads.length && !stub.keyed.length && !stub.heldSends.length && !before.listed.includes('pending.txt') && cleared(before, 6) &&
    await ev(() => !document.querySelector('.composer-refused') && !!document.querySelector('.convo .round-send[aria-label="Send message"]')), before);
  stub.holdSend = true;
  await ev(() => document.querySelector('.convo .round-send[aria-label="Send message"]').click());
  await until(() => stub.heldSends.length === 1, 30000, 'the send after upload');
  await counted(7);
  const pending = await onTab('Library', 7);
  precondition('the uploaded file is listed and counted while the send is held', stub.uploads.length === 1 && stub.keyed.length === 1 && stub.keyed[0].to === session && pending.listed.length === 7 &&
    pending.listed[0] === 'pending.txt' && cleared(pending, 7) && !(await ready()), pending);
  const away = await tab('Activity', 7);
  check('the pending file is in the total but adds no new mark', cleared(away, 7), away);
  precondition('the send is still held and the box has neither the file nor a failure', stub.heldSends.length === 1 &&
    await ev(() => !document.querySelector('.convo .attach-file, .composer-refused')), away);
  stub.holdSend = false;
  stub.heldSends.shift()(false);
  await until(async () => await ready() && await ev(() => !!document.querySelector('.composer-refused')?.textContent.trim()), 30000, 'the failed file back in the box');
  await counted(6);
  await onTab('Activity', 6);
  await arrive(7);
  const next = await onTab('Activity', 7);
  check('a failed send leaves the next picture new', fresh(next, 7), next);
  const opened = await tab('Library', 7);
  check('opening Library clears the mark for the replacement picture', opened.listed.length === 7 && opened.listed[0] === 'next.png' && !opened.listed.includes('pending.txt') && cleared(opened, 7), opened);
}
