// Library lists the open conversation's pictures and files, newest first, by name; Search narrows
// them, and with none left it reads No matches for “<query>”. A press on a picture opens our viewer
// at it; a press on a file opens it as its card does: a text file in the reader, with the focus back on the row after, a PDF
// at our route in a new tab. Enter held down opens it once. Another bot picked closes the reader for good; a file that leaves the
// list by itself closes it too, and the focus is on the Library tab. If the window hid the panel, its button gets focus instead.
// Before each name stands a mark of 16 by 20, the size of 1.11.1's grey sheet: a picture is its own mark, filling it, a
// file has a sheet. The name begins 10 after it.
// Control: an empty conversation shows the empty line, once no stored row has come for a second (stored-known.ts).
// Under 792 wide, where the panel is 148 to 279 (styles/library.css): no button of the head lies under another, the search field has room, no tab
// moves by itself, and with Search open after a download that failed the first and the last item can still be scrolled to.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the picture viewer).
import { createHash } from 'node:crypto';
import { readerHears } from './find-modal.mjs';

// In the page: new tabs are noted, from none, and not opened; and the browser's own way put back.
const watchTabs = () => { window.__ownOpen ??= window.open; window.__tabs = []; window.open = (...a) => { window.__tabs.push(a); return null; }; };
const letTabs = () => { if (window.__ownOpen) window.open = window.__ownOpen; delete window.__ownOpen; delete window.__tabs; };
// In the page: each keydown from now on, first or again and where it landed, and how often a reader has come and gone; and no more of it.
const watchHeld = () => {
  const held = window.__held = { keys: [], came: 0, went: 0 }, isReader = (n) => n.nodeType === 1 && n.matches('.text-reader');
  held.hear = (e) => held.keys.push(`${e.repeat ? 'again' : 'first'} ${e.target.closest('.text-reader') ? 'reader' : e.target.matches('.library-item') ? 'row' : 'elsewhere'}`);
  held.see = new MutationObserver((all) => { for (const m of all) { held.came += [...m.addedNodes].filter(isReader).length; held.went += [...m.removedNodes].filter(isReader).length; } });
  window.addEventListener('keydown', held.hear, true);
  held.see.observe(document.body, { childList: true });
};
const letHeld = () => { const held = window.__held; if (held) { window.removeEventListener('keydown', held.hear, true); held.see.disconnect(); } delete window.__held; };
/** In the page: the open reader and what it says, whether the panel stands open, what is searched for, the Library row with the focus, where else the focus is, and the tabs asked for. */
const readNow = () => {
  const d = document.querySelector('[role="dialog"].text-reader'), panel = document.querySelector('aside.details'), on = document.activeElement;
  const pill = document.querySelector('main.convo button.bot-pill[aria-label="View conversation details"]');
  return {
    reader: d && { name: d.querySelector('.reader-name')?.textContent, size: d.querySelector('.reader-size')?.textContent, lines: [...d.querySelectorAll('.reader-code')].map((l) => l.textContent), buttons: [...d.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()) },
    panel: document.querySelector('.app')?.getAttribute('data-panel') === 'open' && !!panel && !panel.inert,
    hidden: innerWidth === 720 && !!panel?.inert && pill?.getAttribute('aria-expanded') === 'false',
    onPill: !!pill && on === pill,
    onClose: !!d && on === d.querySelector('button[aria-label="Close"]'),
    search: panel?.querySelector('.details-head input[aria-label="Search"]')?.value ?? null,
    names: [...(panel?.querySelectorAll('.library-items .library-name') ?? [])].map((n) => n.textContent),
    row: on?.matches('aside.details .library-item') ? on.querySelector('.library-name').textContent : null,
    at: !on || on === document.body ? 'nowhere' : on.closest('.text-reader') ? 'reader' : on.matches('aside.details [role=tab]') ? `${on.textContent.trim()} tab` : on.getAttribute('aria-label') ?? on.localName,
    tabs: window.__tabs ?? null,
  };
};
/** Whether it came in time: the answer is always part of a check or a precondition, so a wait that runs out is a red. */
const inTime = (until, f, what) => until(f, 8000, what).then(() => true, () => false);
const pressKey = async (page, key, vk, text) => {
  try {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: vk, ...(text && { text }) });
  } finally {
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: vk });
  }
};
/** Enter goes down, or is held still (`autoRepeat`); it goes up only with liftEnter. */
const holdEnter = (page, autoRepeat) => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat });
const liftEnter = (page) => page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
const pressIn = (ev, label) => ev((l) => [...document.querySelectorAll('.text-reader button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === l).click(), label);
const tabTo = (session, id, name) => JSON.stringify([[`/api/chat/${session}/attachments/${id}?name=${name}`, '_blank', 'noopener,noreferrer']]);

/** The pictures and files put in the stand-in, the stored rows and the window's size are taken back whatever stops the rule. */
export async function libraryItems(given) {
  const { stub, page, session, ev } = given;
  const ids = ['notes.txt', 'first.png', 'second.png', 'a report.pdf', 'another report.pdf'].map((s) => createHash('sha256').update(`library ${s}`).digest('hex'));
  try {
    await items(given, ids);
    await asItsCard(given, ids);
  } finally {
    stub.rows = [];
    for (const p of ids) stub.pictures.delete(`${session}/${p}`);
    try { await page.send('Emulation.clearDeviceMetricsOverride'); } finally { await ev(letTabs); }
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

  // A press on the file opens it in the reader, as its card does, and asks for no tab; the reader's Download has our route, by its name, in a
  // new tab with no opener. Escape closes the reader alone.
  await ev(watchTabs);
  const before = await ev(readNow);
  precondition('before the press there is no reader and no tab, the panel is open, the search says notes, and notes.txt is the one row', !before.reader && before.tabs?.length === 0 && before.panel && before.search === 'notes' && before.names.join() === 'notes.txt' && before.row === null, before);
  const file = await mid('aside.details .library-item');
  if (file) await click(...file);
  const came = await inTime(until, () => ev(readerHears), 'the reader');
  const opened = await ev(readNow);
  check('a press on the file opens it in the reader, as its card does: its name, its words, and no new tab', came && opened.reader?.name === 'notes.txt' && opened.reader.lines.join('|') === 'library note' && opened.tabs.length === 0, opened);
  if (came) await pressIn(ev, 'Download');
  const saved = await ev(readNow);
  check('the reader\'s Download opens the file at our route by its name, and the reader stays open', came && saved.reader?.name === 'notes.txt' && JSON.stringify(saved.tabs) === tabTo(session, fileId, 'notes.txt'), saved);
  if (came) await pressKey(page, 'Escape', 27);
  const shut = came && await inTime(until, async () => !(await ev(readNow)).reader, 'the reader to close');
  const after = await ev(readNow);
  check('Escape closes the open reader alone: the panel is open, the search still says notes, and the focus is on the row', saved.reader?.name === 'notes.txt' && saved.at === 'reader' && shut && after.panel && after.search === 'notes' && after.row === 'notes.txt', after);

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

/** A text file and two PDFs of one name, each opened from its row: the text file as from its card, the PDFs in a new tab. Then Enter held down, a
 *  row that leaves by itself, and another bot. */
async function asItsCard({ check, precondition, ev, open, base, until, stub, click, page, session }, [fileId, , , pdfId, otherId]) {
  const TXT = Buffer.from('library note\n'), PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
  const attachments = [[fileId, 'text/plain', TXT, 'notes.txt'], [pdfId, 'application/pdf', PDF, 'report.pdf'], [otherId, 'application/pdf', PDF, 'report.pdf']].map(([id, media_type, bytes, name]) => {
    stub.pictures.set(`${session}/${id}`, { data: bytes.toString('base64'), media_type });
    return { id, media_type, byte_size: bytes.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name };
  });
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'three files', attachments }];
  const CARD = '.turn-attached .file-card[aria-label="Open notes.txt"]', NAMES = 'report.pdf (2),report.pdf (1),notes.txt';
  const now = () => ev(readNow);
  /** The page anew at `url`, the three files on it and in the Library, no reader open and no tab asked for. */
  const start = async (url) => {
    await open(url);
    const cards = await inTime(until, () => ev((q) => document.querySelectorAll('.turn-attached .file-card').length === 3 && !!document.querySelector(q), CARD), 'the three cards');
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    const listed = await inTime(until, async () => (await now()).names.join() === NAMES, 'the three rows');
    await ev(watchTabs);
    const s = await now();
    precondition('three files stand as cards and in the open Library, with no reader open and no tab asked for', cards && listed && s.panel && !s.reader && s.tabs?.length === 0, { cards, listed, s });
  };
  const press = async (name) => {
    const at = await ev((n) => { const r = [...document.querySelectorAll('aside.details .library-item')].find((b) => b.querySelector('.library-name').textContent === n)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, name);
    precondition(`${name} has its row`, !!at, { at });
    await click(...at);
  };
  const reads = () => inTime(until, () => ev(readerHears), 'the reader');
  const closes = () => inTime(until, async () => !(await now()).reader, 'the reader to close');

  await page.send('Emulation.clearDeviceMetricsOverride');
  await start(`${base}/`);
  // The card's reader is what the row's is held against.
  await ev((q) => document.querySelector(q).click(), CARD);
  const cardReads = await reads(), card = await now();
  if (cardReads) await pressIn(ev, 'Close');
  const cardShut = cardReads && await closes(), clear = await now();
  precondition('the card opens its reader, and Close takes it away', cardShut && card.reader.lines.join('|') === 'library note' && card.reader.size === '13B' && !clear.reader && clear.row === null && clear.tabs.length === 0, { card, clear });
  await press('notes.txt');
  const rowReads = await reads(), row = await now();
  check('a text file\'s row opens the very reader its card opens: the same name, size, words and buttons, and no new tab', rowReads && JSON.stringify(row.reader) === JSON.stringify(card.reader) && row.tabs.length === 0, { row, card });
  if (rowReads) await pressKey(page, 'Escape', 27);
  const escaped = rowReads && await closes(), left = await now();
  check('Escape gives the focus back to the row, and the panel stays open', row.reader?.name === 'notes.txt' && row.at === 'reader' && escaped && left.panel && left.row === 'notes.txt', left);
  if (escaped) await pressKey(page, 'Enter', 13, '\r');
  const keyReads = escaped && await reads(), byKey = await now();
  if (keyReads) await pressIn(ev, 'Close');
  const closed = keyReads && await closes(), last = await now();
  check('Enter on the row opens it too, and Close gives the focus back to the row', closed && byKey.reader?.name === 'notes.txt' && last.panel && last.row === 'notes.txt' && last.tabs.length === 0, { byKey, last });

  // Enter held down on a row. The press opens the reader and its Close has the focus; what the key repeats lands there, and on the row
  // again once the reader is closed with the key still down. Each keydown is seen to land before what came of it is read.
  const held = () => ev(() => ({ keys: window.__held.keys.join(), came: window.__held.came, went: window.__held.went }));
  const toRow = async (name) => {
    await ev((n) => [...document.querySelectorAll('aside.details .library-item')].find((b) => b.querySelector('.library-name').textContent === n)?.focus(), name);
    const s = await now();
    precondition(`the focus is on the row of ${name}, with no reader open and no tab asked for`, s.row === name && !s.reader && s.tabs.length === 0 && s.panel, s);
    await ev(watchHeld);
  };
  try {
    await toRow('notes.txt');
    await holdEnter(page, false);
    const down = await reads(), first = { ...await now(), ...await held() };
    precondition('Enter goes down on the row: the reader opens once with focus on Close', down && first.reader?.name === 'notes.txt' && first.at === 'reader' && first.onClose && first.came === 1 && first.went === 0 && first.keys === 'first row' && first.tabs.length === 0, first);
    for (let n = 0; n < 3; n++) await holdEnter(page, true);
    const stays = { ...await now(), ...await held() };
    check('Enter held down on a text file\'s row opens the reader once, and it stays open', stays.reader?.name === 'notes.txt' && stays.came === 1 && stays.went === 0 && stays.keys === 'first row,again reader,again reader,again reader' && stays.tabs.length === 0, stays);
    precondition('Close still has focus before the press', stays.reader?.name === 'notes.txt' && stays.onClose, stays);
    await pressIn(ev, 'Close');
    const away = await closes(), onRow = { ...await now(), ...await held() };
    precondition('Close removed the reader and returned to notes.txt without opening a tab', away && !onRow.reader && onRow.went === 1 && onRow.row === 'notes.txt' && onRow.tabs.length === 0, onRow);
    for (let n = 0; n < 2; n++) await holdEnter(page, true);
    const still = { ...await now(), ...await held() };
    check('control: closed with the key still down, the repeats open neither reader nor tab', !still.reader && still.came === onRow.came && still.row === 'notes.txt' && still.keys === `${onRow.keys},again row,again row` && still.tabs.length === 0, { onRow, still });
    await liftEnter(page);
    const lifted = await now();
    precondition('the row has the focus and no reader or tab is open before Enter is pressed anew', !still.reader && still.row === 'notes.txt' && !lifted.reader && lifted.row === 'notes.txt' && lifted.tabs.length === 0, lifted);
    await holdEnter(page, false); await liftEnter(page);
    const anew = await reads(), opened = { ...await now(), ...await held() };
    check('control: let go and pressed anew, Enter opens it again without a tab', anew && opened.reader?.name === 'notes.txt' && opened.came === still.came + 1 && opened.keys === `${still.keys},first row` && opened.tabs.length === 0, { still, opened });
    if (anew) await pressIn(ev, 'Close');
    precondition('the reader is closed again', anew && await closes(), {});
    await ev(letHeld);
    await toRow('report.pdf (1)');
    await holdEnter(page, false);
    const asked = await inTime(until, async () => (await now()).tabs.length > 0, 'the first Enter to open the PDF');
    const initial = { ...await now(), ...await held() };
    check('control: the first Enter on report.pdf (1) alone opens one tab at its own route', asked && initial.keys === 'first row' && initial.row === 'report.pdf (1)' && !initial.reader && JSON.stringify(initial.tabs) === tabTo(session, pdfId, 'report.pdf'), initial);
    for (let n = 0; n < 2; n++) await holdEnter(page, true);
    const pdf = { ...await now(), ...await held() };
    check('control: Enter held down on a PDF\'s row leaves that one tab alone', pdf.keys === 'first row,again row,again row' && JSON.stringify(pdf.tabs) === tabTo(session, pdfId, 'report.pdf') && pdf.tabs.length === initial.tabs.length && !pdf.reader && pdf.came === 0, { initial, pdf });
  } finally {
    try { await liftEnter(page); } finally { await ev(letHeld); }
  }

  // Two of one name are told apart by a number in the list, and are PDFs all the same.
  for (const [name, id] of [['report.pdf (1)', pdfId], ['report.pdf (2)', otherId]]) {
    await ev(watchTabs);
    const still = await now();
    precondition(`no reader is open and no tab asked for before ${name} is pressed`, !still.reader && still.tabs.length === 0 && still.panel, still);
    await press(name);
    const asked = await inTime(until, async () => (await now()).tabs.length > 0, `the tab of ${name}`), pdf = await now();
    check(`control: ${name} opens at our route in one new tab, by its name as sent, and no reader`, asked && !pdf.reader && JSON.stringify(pdf.tabs) === tabTo(session, id, 'report.pdf'), pdf);
  }

  // Cross 792 with the reader open. Wait for Shell to turn the panel inert before either way out.
  const hidePanel = async (name, names) => {
    const wide = await now();
    precondition('the reader has focus over the open panel before narrowing', wide.panel && wide.at === 'reader' && wide.reader?.name === name && wide.names.join() === names, wide);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 700, deviceScaleFactor: 0, mobile: false });
    await until(async () => (await now()).hidden, 8000, 'the panel to turn inert at 720');
    const small = await now();
    precondition('the panel is inert and the reader still has focus over the same rows', small.hidden && !small.onPill && small.at === 'reader' && small.reader?.name === name && small.names.join() === names && small.tabs.length === 0, small);
  };
  const onButton = (s) => s.hidden && s.onPill && !s.reader && s.names.join() === NAMES && s.tabs.length === 0;
  try {
    await ev(watchTabs);
    const ready = await now();
    precondition('notes.txt is listed with no reader or tab before the press', ready.panel && !ready.reader && ready.tabs.length === 0 && ready.names.join() === NAMES, ready);
    await press('notes.txt');
    precondition('the reader hears Escape', await reads(), await now());
    await hidePanel('notes.txt', NAMES);
    await pressKey(page, 'Escape', 27);
    const placed = await inTime(until, async () => onButton(await now()), 'the panel button after Escape');
    const after = await now();
    check('Escape after narrowing closes the reader and puts focus on the panel button with the row still listed', placed && onButton(after), after);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  // A row that leaves by itself. A file sent from here stands in the Library while its message is on its way; Barkpark does not take it, so
  // the message goes back to the box, and its row goes, with the reader open on it.
  const loseRow = async (narrow) => {
    await start(`${base}/`);
    const box = () => ev(() => {
      const wrap = document.querySelector('.convo > .composer-wrap:not(.composer-opening)');
      if (!wrap?.querySelector('.prompt') || wrap.querySelector('.attach-file[data-read=reading]')) return null;
      return [...wrap.querySelectorAll('.attach-file')].map((x) => x.getAttribute('aria-label')).join();
    });
    precondition('the box is ready and empty', await inTime(until, async () => await box() === '', 'the empty composer'), {});
    await ev(() => {
      const input = document.querySelector('.convo > .composer-wrap input[type=file]'), dt = new DataTransfer();
      dt.items.add(new File(['sent from here\n'], 'sent.txt', { type: 'text/plain' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const waits = await inTime(until, async () => await box() === 'sent.txt', 'sent.txt in the box');
    precondition('sent.txt waits in the box, and no message is held', waits && stub.heldSends.length === 0, { waits, held: stub.heldSends.length });
    stub.holdSend = true;
    await ev(() => document.querySelector('.convo > .composer-wrap .prompt').focus());
    await pressKey(page, 'Enter', 13, '\r');
    const going = await inTime(until, () => stub.heldSends.length === 1, 'the message on its way');
    const there = await inTime(until, async () => (await now()).names.join() === `sent.txt,${NAMES}`, 'its row');
    const four = await now();
    precondition('the message is on its way, its file is first in the Library, and no reader is open', going && there && four.panel && four.names.join() === `sent.txt,${NAMES}` && !four.reader && four.tabs.length === 0 && await box() === '', { going, four });
    await press('sent.txt');
    const reading = await reads(), on = await now();
    precondition('the reader is open on sent.txt, with the focus in it, and the message is on its way still', reading && on.reader?.name === 'sent.txt' && on.reader.lines.join('|') === 'sent from here' && on.at === 'reader' && on.names.join() === `sent.txt,${NAMES}` && stub.heldSends.length === 1, on);
    if (narrow) await hidePanel('sent.txt', `sent.txt,${NAMES}`);
    precondition('the send still waits for its answer and the box is empty', stub.heldSends.length === 1 && await box() === '', { held: stub.heldSends.length });
    stub.holdSend = false;
    stub.heldSends.splice(0).forEach((answer) => answer(false));
    const back = await inTime(until, async () => await box() === 'sent.txt', 'sent.txt back in the box');
    const went = await inTime(until, async () => { const s = await now(); return !s.reader && s.names.join() === NAMES; }, 'its row and the reader to go');
    const target = narrow ? onButton : (s) => s.panel && !s.reader && s.names.join() === NAMES && s.at === 'Library tab';
    const where = narrow ? 'the panel button with the panel hidden' : 'the Library tab in the open panel';
    const placed = await inTime(until, async () => target(await now()), `the focus on ${where}`);
    const alone = await now();
    check(`${narrow ? '' : 'control: '}a file leaves while it is read, the reader closes, the other files stay and focus goes to ${where}`, back && went && placed && target(alone), { back, went, placed, alone });
    precondition('sent.txt is back before removing it', await box() === 'sent.txt', alone);
    await ev(() => document.querySelector('.convo > .composer-wrap .attach-file-remove[aria-label="Remove sent.txt"]').click());
    precondition('the box is empty again', await inTime(until, async () => await box() === '', 'the box to be empty'), {});
  };
  const before = { fleet: stub.fleet, uploads: stub.uploads, keyed: stub.keyed, holdSend: stub.holdSend, pictures: stub.pictures };
  precondition('no earlier send is held', !stub.holdSend && stub.heldSends.length === 0, { held: stub.heldSends.length });
  try {
    Object.assign(stub, { fleet: 'idle', uploads: [...stub.uploads], keyed: [...stub.keyed], pictures: new Map(stub.pictures) });
    await loseRow(false);
    await loseRow(true);
  } finally {
    Object.assign(stub, before);
    stub.heldSends.splice(0).forEach((answer) => answer(false));
    try { await page.send('Emulation.clearDeviceMetricsOverride'); } finally {
      await ev(() => document.querySelector('.convo > .composer-wrap .attach-file-remove[aria-label="Remove sent.txt"]')?.click());
    }
  }

  // Another bot picked while the reader is open. The rail is out of a person's reach then, but the browser's Back is not; the tile's own
  // click stands for it. Her page is held on its way: the panel is hers and the list is empty. Then the first bot is picked again.
  const VERA = '00000000-0000-4000-8000-0000000007b1', HERS = '00000000-0000-4000-8000-0000000007b2';
  const was = { prefs: stub.prefs, sessions: stub.sessions, holdHosts: stub.holdHosts };
  let letGo;
  try {
    const own = await ev(() => document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')?.dataset.bot);
    const record = stub.prefs.get(`barkbot.bot.${own}`), list = stub.prefs.get('barkbot.bots')?.ids, talk = stub.sessions.find((x) => x.id === session);
    precondition('the open bot has its record, its place in the list and its conversation', !!record && !!list?.includes(own) && !!talk, { own, record, list });
    stub.prefs = new Map(stub.prefs).set('barkbot.bots', { ids: [...list, VERA] }).set(`barkbot.bot.${VERA}`, { ...record, name: 'Vera', session_id: HERS });
    stub.sessions = [...stub.sessions, { ...talk, id: HERS }];
    stub.rowsBy.set(HERS, []);
    await start(`${base}/?bot=${own}`);
    const bots = () => ev((id) => {
      const vera = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === 'Vera');
      return { vera: !!vera, panelHers: document.querySelector('.who-name')?.value === 'Vera', pageOwn: document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')?.dataset.bot === id, ownTile: !!document.querySelector('.rail-main .rail-tile[aria-current=page]') };
    }, own);
    const two = await bots();
    precondition('Vera is in the rail, and the first bot is open', two.vera && !two.panelHers && two.pageOwn && two.ownTile, two);
    await press('notes.txt');
    const open2 = await reads(), over = await now();
    let gone = null, held = false, free = false, back = false, again = null;
    if (open2) {
      const asked = stub.hostReads;
      stub.holdHosts = new Promise((ok) => { letGo = ok; });
      await ev(() => [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === 'Vera').click());
      held = await inTime(until, async () => { const b = await bots(); return stub.hostReads > asked && b.panelHers && b.pageOwn; }, 'Vera on her way');
      gone = await now();
      free = await inTime(until, () => ev(() => ![...document.body.children].some((c) => c.hasAttribute('inert'))), 'the page to be let go');
      await ev(() => document.querySelector('.rail-main .rail-tile').click());
      // The list and a reader that came back with it would be drawn at once.
      back = await inTime(until, async () => !(await bots()).panelHers && (await now()).names.join() === NAMES, 'the first bot\'s files again');
      again = await now();
    }
    check('another bot picked closes the reader, and the page behind it can be used', open2 && over.reader?.name === 'notes.txt' && held && gone.names.length === 0 && !gone.reader && free, { over, held, gone, free });
    check('and with the first bot picked again its files are listed, and the reader stays closed', back && gone.reader === null && again.names.join() === NAMES && !again.reader, { gone, again });
  } finally {
    Object.assign(stub, was);
    letGo?.();
    stub.rowsBy.delete(HERS);
  }
}
