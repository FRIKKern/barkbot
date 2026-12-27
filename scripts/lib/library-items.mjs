// Library lists the open conversation's pictures and files, newest first, by name; Search narrows
// them, and with none left it reads No matches for “<query>”. A press on a picture opens our viewer
// at it; a press on a file opens it at our route as its card does.
// Before each name stands a mark of 16 by 20, the size of 1.11.1's grey sheet: a picture is its own mark, filling it, a
// file has a sheet. The name begins 10 after it.
// Control: an empty conversation shows the empty line, once no stored row has come for a second (stored-known.ts).
// Under 792 wide, where the panel is 148 to 279 (styles/library.css): no button of the head lies under another, the search field has room, no tab
// moves by itself, and with Search open after a download that failed the first and the last item can still be scrolled to.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the picture viewer).
import { createHash } from 'node:crypto';

/** The pictures and files put in the stand-in, the stored rows and the window's size are taken back whatever stops the rule. */
export async function libraryItems(given) {
  const { stub, page, session } = given;
  const ids = ['notes.txt', 'first.png', 'second.png'].map((s) => createHash('sha256').update(`library ${s}`).digest('hex'));
  try {
    await items(given, ids);
  } finally {
    stub.rows = [];
    for (const p of ids) stub.pictures.delete(`${session}/${p}`);
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  }
}

async function items({ check, precondition, ev, open, base, until, stub, click, page, session }, [fileId, firstId, secondId]) {
  // Typed into what has the focus (the caller's own type may focus the composer first).
  const type = async (text) => { await page.send('Input.insertText', { text }); await new Promise((r) => setTimeout(r, 30)); };
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const TXT = Buffer.from('library note\n');
  stub.pictures.set(`${session}/${fileId}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  for (const p of [firstId, secondId]) stub.pictures.set(`${session}/${p}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  const ref = (aid, media_type, bytes, name) => ({ id: aid, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${aid}`, name });

  const look = () => ev(() => ({
    tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
    names: [...document.querySelectorAll('aside.details .library-items .library-name')].map((n) => n.textContent),
    empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
    field: !!document.querySelector('aside.details .details-head input[aria-label="Search"]'),
    viewer: document.querySelector('[role=dialog].viewer #viewer-name')?.textContent ?? null,
  }));
  const toLibrary = async () => {
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  };

  // The narrow windows. A step that does not come in time is written in `late`, and that is a red.
  const late = [], PANEL = { 640: 148, 703: 191, 720: 208, 791: 279 };
  const comes = (f, what) => until(f, 3000, what).catch(() => { late.push(what); });
  // The head as it stands, to the part of a pixel: each control's box from the head's own corner, and whether a press in its middle and 3
  // inside each side meets it. The gear is there for a bot with a page of its own: with none, one stands in for it while this reads, and
  // the others are read once more without it.
  const head = () => ev(() => {
    const aside = document.querySelector('aside.details'), h = aside.querySelector('.details-head'), own = h.querySelector('.bot-gear');
    const gear = own ?? h.appendChild(Object.assign(document.createElement('button'), { className: 'close bot-gear' }));
    if (!own) gear.setAttribute('aria-label', 'Bot settings');
    const from = h.getBoundingClientRect();
    const read = () => [...h.querySelectorAll('button, input')].filter((b) => getComputedStyle(b).display !== 'none').map((b) => {
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, meets = (px, py) => { const at = document.elementFromPoint(px, py); return !!at && b.contains(at); };
      return { name: b.getAttribute('aria-label'), left: r.left - from.left, right: r.right - from.left, top: r.top - from.top, bottom: r.bottom - from.top, room: b.localName === 'input' ? b.clientWidth - parseFloat(getComputedStyle(b).paddingLeft) - parseFloat(getComputedStyle(b).paddingRight) : null,
        met: meets(x, y) && meets(r.left + 3, y) && meets(r.right - 3, y) && meets(x, r.top + 3) && meets(x, r.bottom - 3) };
    });
    const parts = read(), was = gear.style.display;
    gear.style.display = 'none';
    const bare = read();
    gear.style.display = was;
    if (!own) gear.remove();
    return { window: innerWidth, panel: aside.getBoundingClientRect().width, width: from.width, height: from.height, tab: aside.querySelector('[role=tab][aria-selected=true]').textContent.trim(),
      tabs: aside.querySelector('[role=tablist]').getBoundingClientRect().top, parts, still: JSON.stringify(bare) === JSON.stringify(parts.filter((p) => p.name !== 'Bot settings')) };
  });
  const press = (sel) => ev((s) => document.querySelector(`aside.details ${s}`)?.click(), sel);
  const PILL = 'button[aria-label="View conversation details"]';
  /** The window `width` wide with the panel open and as wide as it is to be, its sliding done. `first`: the page was wide till now, and a
   *  window made narrow takes the panel away; it is opened again. From one narrow width to another it stays open. */
  const narrow = async (width, height, first = false) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
    await comes(async () => (await ev(() => [innerWidth, innerHeight].join())) === `${width},${height}`, `the window at ${width}`);
    if (first) {
      await comes(() => ev((s) => document.querySelector(s)?.getAttribute('aria-expanded') === 'false', PILL), `the panel away at ${width}`);
      await ev((s) => document.querySelector(s)?.click(), PILL);
    }
    await comes(async () => { const h = await head(); return Math.abs(h.panel - PANEL[width]) < 0.01 && Math.abs(h.width - h.panel) < 0.01; }, `the panel at ${width}`);
  };

  // Control: no stored rows, the Library says its empty line.
  stub.rows = [];
  await open(`${base}/`);
  await until(async () => (await ev(() => !!document.querySelector('aside.details [role=tab]'))), 30000, 'the panel').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).empty !== null, 3000, 'the empty line').catch(() => {});
  const bare = await look();
  check('control: an empty conversation\'s Library lists nothing and shows its empty line', bare.tab === 'Library' && bare.names.length === 0 && bare.empty === 'Pages, files, and apps this Bot makes show up here', bare);
  // The same empty Library at 640: where the tabs stand before a first file has come.
  await narrow(640, 700, true);
  const empty640 = await head();
  await page.send('Emulation.clearDeviceMetricsOverride');

  // A file, then a picture, then another: newest first is second.png, first.png, notes.txt.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'a file', attachments: [ref(fileId, 'text/plain', TXT, 'notes.txt')] },
    { seq: 2, role: 'user', source_markdown: 'a picture', attachments: [ref(firstId, 'image/png', PNG, 'first.png')] },
    { seq: 3, role: 'user', source_markdown: 'another', attachments: [ref(secondId, 'image/png', PNG, 'second.png')] },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 3, 30000, 'the stored rows').catch(() => {});
  await toLibrary();
  await until(async () => (await look()).names.length === 3, 5000, 'the Library items').catch(() => {});
  const listed = await look();
  precondition('the stored rows are on the page with the Library open', listed.tab === 'Library', listed);
  check('stored rows with a file and two pictures: Library lists three names newest first (second.png, first.png, notes.txt), no empty line', JSON.stringify(listed.names) === JSON.stringify(['second.png', 'first.png', 'notes.txt']) && listed.empty === null, listed);

  // The marks: their size, what is in them, and where the name begins, from the row's own left side (8 in, 16 wide, 10 more).
  await until(() => ev(() => [...document.querySelectorAll('aside.details .library-thumb img')].every((i) => i.complete && i.naturalWidth > 0)), 5000, 'the pictures').catch(() => {});
  const marks = await ev(() => [...document.querySelectorAll('aside.details .library-item')].map((row) => {
    const r = row.getBoundingClientRect(), m = row.querySelector('.library-thumb'), b = m.getBoundingClientRect(), img = m.querySelector('img'), i = img?.getBoundingClientRect(), s = m.querySelector('svg')?.getBoundingClientRect();
    return { name: row.querySelector('.library-name').textContent, size: [b.width, b.height], left: Math.round(b.left - r.left), middle: Math.abs(b.top + b.bottom - r.top - r.bottom) / 2, words: Math.round(row.querySelector('.library-name').getBoundingClientRect().left - r.left),
      picture: img ? { size: [i.width, i.height], drawn: img.naturalWidth > 0, fit: getComputedStyle(img).objectFit } : null, sheet: s ? s.left >= b.left - 0.5 && s.right <= b.right + 0.5 && s.top >= b.top && s.bottom <= b.bottom : null };
  }));
  check('before each name stands a mark of 16 by 20, 8 in and in the row\'s middle, the name 10 after it: a picture is its own mark and fills it, not stretched, a file has its sheet, whole', marks.length === 3 && marks.every((m) => m.size.join() === '16,20' && m.left === 8 && m.middle <= 0.5 && m.words === 34)
    && marks.slice(0, 2).every((m) => m.picture?.drawn && m.picture.size.join() === '16,20' && m.picture.fit === 'cover') && marks[2].picture === null && marks[2].sheet === true, marks);

  const mid = (sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  const search = await mid('aside.details .details-head button[aria-label="Search"]');
  if (search) await click(...search);
  await until(async () => (await look()).field, 3000, 'the search field').catch(() => {});
  await type('notes');
  await until(async () => (await look()).names.length === 1, 3000, 'the filter').catch(() => {});
  const narrowed = await look();
  check('Search for the file leaves one: notes.txt (control: three before)', listed.names.length === 3 && JSON.stringify(narrowed.names) === JSON.stringify(['notes.txt']), narrowed);

  // A press on the file opens it at our route by its name, in a new tab with no opener.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  const file = await mid('aside.details .library-item');
  if (file) await click(...file);
  const opened = await ev(() => window.__opened);
  check('a press on the file opens it at our route by its name, as its card does', opened.length === 1 && opened[0][0] === `/api/chat/${session}/attachments/${fileId}?name=notes.txt` && opened[0][1] === '_blank' && opened[0][2] === 'noopener,noreferrer', { opened });

  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')?.focus());
  await type('zzqx');
  await until(async () => { const v = await look(); return !v.names.length && v.empty === 'No matches for “noteszzqx”'; }, 5000, 'the settled miss').catch(() => {});
  const none = await look();
  check('a query no item fits lists none and reads No matches for “noteszzqx”', none.names.length === 0 && none.empty === 'No matches for “noteszzqx”', none);

  // Close search: all three back; a press on first.png opens our viewer at it.
  const closeSearch = await mid('aside.details .details-head button[aria-label="Close search"]');
  if (closeSearch) await click(...closeSearch);
  await until(async () => (await look()).names.length === 3, 3000, 'the full list').catch(() => {});
  const picture = await ev(() => { const b = [...document.querySelectorAll('aside.details .library-item')].find((x) => x.textContent.includes('first.png')); const r = b?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; });
  if (picture) await click(...picture);
  await until(async () => (await look()).viewer !== null, 3000, 'the viewer').catch(() => {});
  const viewed = await look();
  check('a press on a picture in the Library opens our viewer at it (its name in the bar)', /first\.png/.test(viewed.viewer ?? ''), viewed);
  await ev(() => document.querySelector('[role=dialog].viewer button[aria-label="Back to chat"]')?.click());
  await until(async () => (await look()).viewer === null, 3000, 'the viewer to go').catch(() => {});

  // At 640 Download all lay under Close to the pixel, and the field was 6 wide there and 66 at 720.
  const heads = [];
  for (const width of [640, 703, 720, 791]) {
    await narrow(width, 700, heads.length === 0);
    await press('[role=tab]:not([id$="-library"])');
    await comes(async () => (await head()).tab === 'Activity', `Activity at ${width}`);
    const activity = await head();
    await toLibrary();
    await comes(async () => { const h = await head(); return h.tab === 'Library' && h.parts.some((p) => p.name === 'Download all'); }, `the Library at ${width}`);
    const rest = await head();
    await press('.library-kind:nth-child(3)');
    await comes(async () => (await look()).names.join() === 'notes.txt', `Files at ${width}`);
    const files = await head();
    await press('.library-kind');
    await comes(async () => (await look()).names.length === 3, `All at ${width}`);
    await press('.lib-search-hit');
    await comes(async () => (await look()).field && (await head()).height === 104, `the search row at ${width}`);
    const searching = await head();
    await press('.lib-search-close');
    await comes(async () => !(await look()).field && (await head()).height === 60, `the search row gone at ${width}`);
    heads.push({ width, activity, rest, files, searching, closed: await head() });
  }
  // Each pair of boxes, unrounded: how far one lies in over the other, across and down.
  const over = (h) => h.parts.flatMap((p, i) => h.parts.slice(i + 1).filter((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0.01 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.01).map((q) => `${p.name} and ${q.name}`));
  const names = (h) => h.parts.map((p) => p.name).sort().join(), near = (x, y) => Math.abs(x - y) < 0.01;
  const whole = (h) => !over(h).length && h.still && h.parts.every((p) => p.met && p.right - p.left >= 23.99 && p.bottom - p.top >= 23.99 && p.left >= 0 && p.top >= 0 && p.right <= h.width && p.bottom <= h.height);
  const closes = (h) => { const p = h.parts.find((x) => x.name === 'Close'); return near(p.right, h.width - 12) && near(p.left, h.width - 48) && near(p.top, 12) && near(p.bottom, 48); };
  precondition('at 640, 703, 720 and 791 the panel is open, 148, 191, 208 and 279 wide, on the Library with the gear, Search, Download all and Close, and Search gives the field',
    heads.map((h) => `${h.rest.window},${Math.round(h.rest.panel)}`).join(' ') === '640,148 703,191 720,208 791,279'
      && heads.every((h) => names(h.rest) === 'Bot settings,Close,Download all,Search' && names(h.searching) === 'Bot settings,Close,Close search,Search'), heads);
  check('in a panel that narrow every control of the Library\'s head is 24 or more, whole, under no other and what a press on it meets, with and without the gear, and Close keeps its place',
    heads.every((h) => [h.rest, h.files, h.searching, h.closed].every((x) => whole(x) && closes(x))), heads.map((h) => ({ width: h.width, over: [h.rest, h.files, h.searching].map(over), rest: h.rest, searching: h.searching })));
  check('and the search field has 80 or more to write in', heads.every((h) => (h.searching.parts.find((p) => p.room !== null)?.room ?? 0) >= 80), heads.map((h) => h.searching.parts.find((p) => p.room !== null)));
  check('no tab moves by itself: the head is 60 high and the tabs stand at one place on Activity, on the Library, with one kind picked, after a search, and before a first file has come',
    empty640.tab === 'Library' && empty640.height === 60 && near(empty640.tabs, heads[0].rest.tabs) && heads.every((h) => [h.activity, h.rest, h.files, h.closed].every((x) => x.height === 60 && near(x.tabs, h.rest.tabs))),
    { empty: empty640.tabs, heads: heads.map((h) => [h.activity, h.rest, h.files, h.closed].map((x) => [x.height, x.tabs])) });

  // Both pictures fail to come: a line of what was not downloaded stands over the list, a dozen lines of it at 148. Then Search, with
  // nothing written, in a window just over the height from which the list scrolls by itself. The first and the last item must come
  // into view by the two boxes a person can scroll, the list and the panel.
  await narrow(640, 570);
  await ev((ids) => {
    const real = window.fetch;
    window.fetch = (input, init) => (ids.some((p) => String(input?.url ?? input).includes(p)) ? Promise.resolve(new Response(null, { status: 503 })) : real(input, init));
    HTMLAnchorElement.prototype.click = () => {}; // the ZIP itself is not to be saved
  }, [firstId, secondId]);
  await press('.lib-download');
  await comes(() => ev(() => !!document.querySelector('aside.details .library-note') && !document.querySelector('aside.details .library-getting')), 'the line of what was not downloaded');
  await press('.lib-search-hit');
  await comes(async () => (await look()).field && (await head()).height === 104, 'the search row under it');
  const reach = await ev(() => {
    const body = document.querySelector('aside.details .details-body'), list = body.querySelector('.library-items'), rows = [...body.querySelectorAll('.library-item')], tabs = body.querySelector('.tabs-row');
    const seen = [rows[0], rows.at(-1)].map((row) => {
      for (const box of [list, body]) { const r = row.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTop += r.top - b.top - (box.clientHeight - r.height) / 2; }
      const r = row.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { name: row.textContent, top: r.top, bottom: r.bottom, met: !!at && row.contains(at), clear: r.top >= tabs.getBoundingClientRect().bottom - 0.01 && r.bottom <= innerHeight + 0.01 };
    });
    return { window: [innerWidth, innerHeight], items: rows.length, note: body.querySelector('.library-note')?.getBoundingClientRect().height ?? 0, list: list.clientHeight, seen };
  });
  // The rest of the panel takes 418 (two rows of filters), so a line of 152 or more is what left the list none.
  precondition('three items, Search open and a line of 152 or more over them, in a window of 640 x 570', reach.window.join() === '640,570' && reach.items === 3 && reach.note >= 152, reach);
  check('with Search open under a long line of what was not downloaded, the first and the last item can be scrolled to and pressed', reach.seen.every((s) => s.met && s.clear), reach);
  check('each narrow window, tab, search row and line came in time', late.length === 0, late);
}
