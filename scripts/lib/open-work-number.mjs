// An Open work row whose words have no room (Details.tsx, parts.tsx Row `end`): the repository gives way with dots and
// the number of the pull request, issue or commit is drawn whole; the whole name is the title of what the pointer rests
// on. Before, the row was cut at its end with no sign of it, so rows of one repository all read the same. The long names
// in Library, which had their dots, have the whole name as a title too. What holds the title is as tall as its row, and
// takes nothing of the row above or under: the first and the last pixel of each row are its own link's.
// Read at the panel's usual 320, there with letters half as large again, and at 720, where the panel is 208.
// Controls, the same before and after: every row's text, address, name to a screen reader, and the places of its icon,
// words and arrow; every row's words stand as high as in a plain copy of it in one piece, and a row that fits draws
// each letter where that copy does.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
import { createHash } from 'node:crypto';

const REPO = 'northwind-studio/harbour-lighthouse';
const PILL = 'button[aria-label="View conversation details"]';
// Newest first, as the card lists one reply's links: its last one is the first row.
const ROWS = [
  { text: 'acme/app #7', href: 'https://github.com/acme/app/pull/7' },
  { text: `${REPO} @abc1234`, href: `https://github.com/${REPO}/commit/abc1234def5678` },
  { text: `${REPO} issue #36505`, href: `https://github.com/${REPO}/issues/36505` },
  { text: `${REPO} #37331`, href: `https://github.com/${REPO}/pull/37331` },
];
const LONG = ROWS.slice(1).map((r) => r.text);
const NORTH = 'Harbour report of the north quay for the week that ends on 2026-12-21';
const SOUTH = 'Harbour report of the north quay for the week that ends on 2026-12-28';
const FILE = 'Harbour report of the north quay for the week that ends on 2026-12-28.txt';
const FILE_ID = createHash('sha256').update('open work number').digest('hex');

export async function openWorkNumber(given) {
  const { ev, page, stub, session } = given;
  const rows = stub.rows, picture = `${session}/${FILE_ID}`;
  try {
    await number(given, picture);
  } finally {
    stub.rows = rows;
    stub.pictures.delete(picture);
    await page.send('Emulation.clearDeviceMetricsOverride');
    await ev(() => document.getElementById('larger-letters')?.remove());
  }
}

async function number({ check, precondition, ev, open, base, until, stub, page, session }, picture) {
  const look = () => ev(() => {
    const aside = document.querySelector('aside.details');
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      window: innerWidth,
      panel: aside?.getBoundingClientRect().width ?? null,
      tab: aside?.querySelector('[role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      rows: [...(card?.querySelectorAll('a.row') ?? [])].map((a) => {
        const label = a.querySelector('.row-label'), text = label.textContent, row = a.getBoundingClientRect(), r1 = (n) => Math.round(n * 10) / 10;
        // The words from character `from` to the end, as they lie, against every box over them that cuts what is outside it.
        const shown = (from) => {
          const range = document.createRange(), walk = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
          let at = 0, first = null, last = null;
          for (let n = walk.nextNode(); n; n = walk.nextNode()) {
            if (!first && from < at + n.length) { first = n; range.setStart(n, from - at); }
            at += n.length;
            last = n;
          }
          if (!first) return null;
          range.setEnd(last, last.length);
          const r = range.getBoundingClientRect();
          let left = -Infinity, right = Infinity;
          for (let e = last.parentElement; e; e = e.parentElement) if (getComputedStyle(e).overflowX !== 'visible') { const b = e.getBoundingClientRect(); left = Math.max(left, b.left); right = Math.min(right, b.right); }
          return { whole: r.width > 0 && r.left >= left - 0.5 && r.right <= right + 0.5, words: [r1(r.left - row.left), r1(r.right - row.left)], room: [r1(left - row.left), r1(right - row.left)] };
        };
        const sign = text.search(/[#@]\w+$/), repo = label.firstElementChild, icon = a.querySelector('.row-icon').getBoundingClientRect(), arrow = a.querySelector('.row-chevron').getBoundingClientRect(), box = label.getBoundingClientRect();
        const show = a.nextElementSibling;
        return {
          show: show?.matches('button.library-show') && show.checkVisibility() && show.offsetWidth === 28 && show.offsetHeight === 28 ? show.getAttribute('aria-label') : null,
          text, href: a.getAttribute('href'),
          number: sign < 0 ? null : shown(sign), digits: sign < 0 ? null : shown(sign + 1),
          repository: repo.clientWidth,
          dots: getComputedStyle(repo).textOverflow === 'ellipsis' && getComputedStyle(repo).overflowX === 'hidden' && repo.scrollWidth > repo.clientWidth,
          places: [icon.left - row.left, box.left - row.left, row.right - box.right, row.right - arrow.right, row.height].map(r1).join(),
        };
      }),
    };
  });
  // A step that does not come in time is written here with what stood there instead, and that is a red (the last check).
  const late = [];
  const comes = async (f, what) => {
    try { await until(f, 15000, what); } catch (e) { late.push({ said: e.message, stood: await look() }); }
  };
  const press = (sel) => ev((s) => document.querySelector(s).click(), sel);
  const toTab = async (from, to) => {
    const now = await look();
    precondition(`${from} is the open tab before the press on ${to}`, now.tab === from, now);
    await press(`aside.details [role=tab][id$="-${to.toLowerCase()}"]`);
    await comes(async () => (await look()).tab === to, `the ${to} tab`);
  };
  const listed = async () => (await look()).rows.length === ROWS.length;
  const long = (l) => l.rows.filter((r) => LONG.includes(r.text));
  // The title a pointer gets at a place of an element: that of the topmost thing there, or of the nearest thing round it.
  const titleAt = (sel, n, x, y) => ev((s, i, fx, fy) => {
    const e = document.querySelectorAll(s)[i];
    if (!e) return 'no such row';
    e.scrollIntoView({ block: 'center' });
    // Use the first and last device pixel addresses. At 2x, bottom - 0.25 is halfway to the next address.
    const r = e.getBoundingClientRect(), scale = devicePixelRatio;
    if (!r.width || !r.height) return 'no room for the pointer';
    const y = fy === 'first' ? Math.round(r.top * scale) / scale
      : fy === 'last' ? (Math.round(r.bottom * scale) - 1) / scale : r.top + r.height * fy;
    const hit = document.elementFromPoint(r.left + r.width * fx, y);
    if (!hit || !(e.contains(hit) || hit.contains(e))) return 'something else lies there';
    return hit.closest('[title]')?.title ?? null;
  }, sel, n, x, y);
  // The name and description the browser gives a row's link: its own reading, not an attribute.
  const spoken = async (href) => {
    const r = await page.send('Runtime.evaluate', { expression: `[...document.querySelectorAll('aside.details a.row')].find((a) => a.getAttribute('href') === ${JSON.stringify(href)})` });
    const objectId = r.result?.objectId;
    if (!objectId) return null;
    const { nodes } = await page.send('Accessibility.getPartialAXTree', { objectId, fetchRelatives: false });
    await page.send('Runtime.releaseObject', { objectId });
    return { role: nodes[0]?.role?.value ?? null, name: (nodes[0]?.name?.value ?? '').replace(/\s+/g, ' ').trim(), description: nodes[0]?.description?.value ?? '' };
  };

  const note = Buffer.from('harbour\n');
  stub.pictures.set(picture, { data: note.toString('base64'), media_type: 'text/plain' });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what is open?', attachments: [{ id: FILE_ID, media_type: 'text/plain', byte_size: note.length, url: `/v1/chat/sessions/${session}/attachments/${FILE_ID}`, name: FILE }] },
    { seq: 2, role: 'assistant', source_markdown: `Read [${NORTH}](https://example.com/north), [${SOUTH}](https://example.com/south) and [Notes](https://example.com/notes).` },
    { seq: 3, role: 'assistant', source_markdown: `Opened ${[...ROWS].reverse().map((r) => r.href).join(' and ')} today.` },
  ];
  await open(`${base}/`);
  await comes(listed, 'the four Open work rows');
  await comes(async () => (await look()).panel === 320, 'the panel at its usual 320');
  const usual = await look();
  precondition('Activity is open in a panel of 320, with one short row and three of a long repository', usual.tab === 'Activity' && usual.panel === 320 && usual.rows.length === ROWS.length && long(usual).length === 3, usual);

  // The same on BASE and after.
  check('control: each row\'s text and address are what they were', JSON.stringify(usual.rows.map(({ text, href }) => ({ text, href }))) === JSON.stringify(ROWS), usual);
  check('control: icon 12 in, words 38 in at both sides, arrow 12 in, 36 high, in every row', usual.rows.every((r) => r.places === '12,38,38,12,36'), usual);
  const heard = [];
  for (const r of ROWS) heard.push(await spoken(r.href));
  check('control: the browser gives each row\'s link its whole text as its name, and no description', heard.length === ROWS.length && heard.every((h, i) => h?.role === 'link' && h.name === ROWS[i].text && h.description === ''), heard);
  const copies = [];
  for (const { href } of ROWS) copies.push(await ev((href) => {
    const a = [...document.querySelectorAll('aside.details a.row')].find((x) => x.getAttribute('href') === href), li = a.closest('li'), copy = li.cloneNode(true);
    const letters = (row) => {
      const from = row.getBoundingClientRect(), out = [], walk = document.createTreeWalker(row.querySelector('.row-label'), NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let i = 0; i < n.length; i++) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); const r = g.getBoundingClientRect(); out.push([r.left - from.left, r.right - from.left, r.top - from.top, r.bottom - from.top]); }
      return out;
    };
    const plain = document.createElement('span'), words = document.createElement('span');
    plain.className = 'row-label';
    words.textContent = a.querySelector('.row-label').textContent;
    plain.append(words);
    copy.querySelector('.row-label').replaceWith(plain);
    li.parentElement.append(copy);
    try {
      const real = letters(a), one = letters(copy.querySelector('a.row')), room = plain.getBoundingClientRect().width;
      // How high the first and the last letter stand (the ones between can be behind the dots), against the copy's. A letter the
      // copy lacks is 999 off: Infinity would come over as null, which counts as 0.
      const high = [0, real.length - 1].map((i) => [2, 3].map((k) => Math.abs(real[i][k] - (one[i]?.[k] ?? 999)))).flat();
      return { text: words.textContent, high, tall: real[0][3] - real[0][2], count: real.length, copied: one.length, fits: words.getBoundingClientRect().width < room, off: Math.max(...real.flatMap((r, i) => r.map((v, k) => Math.abs(v - (one[i]?.[k] ?? 999))))) };
    } finally {
      copy.remove();
    }
  }, href));
  const same = copies[0];
  check('control: in every row the words stand as high as in a plain copy in one piece, to a quarter of a pixel', copies.length === ROWS.length && copies.every((c, i) => c.text === ROWS[i].text && c.tall > 0 && c.count === c.text.length && c.copied === c.count && c.high.length === 4 && c.high.every((d) => d <= 0.25)), copies);
  check('control: a row that fits draws every letter where a plain copy in one piece does, to a quarter of a pixel', same.fits && same.count === ROWS[0].text.length && same.copied === same.count && same.off <= 0.25, same);
  check('control: the short row\'s number is whole', usual.rows[0].text === ROWS[0].text && usual.rows[0].number?.whole === true, usual.rows[0]);

  // Red before.
  check('panel 320, a long repository: the number of the pull request, the issue and the commit is drawn whole', long(usual).length === 3 && long(usual).every((r) => r.number?.whole === true), long(usual));
  // 24: room for a letter and the dots, so a repository that is gone is no pass.
  check('and the repository before it gives way with dots', long(usual).length === 3 && long(usual).every((r) => r.dots && r.repository > 24), long(usual));
  const rested = [];
  for (const text of LONG) {
    const n = ROWS.findIndex((r) => r.text === text);
    // On the repository, on the number's part, and over the words in the row's first and last device pixel.
    for (const [x, y] of [[0.2, 0.5], [0.75, 0.5], [0.5, 'first'], [0.5, 'last']]) rested.push({ text, x, y, title: await titleAt('aside.details a.row', n, x, y) });
  }
  check('resting on a cut row gives its whole name', rested.length === 12 && rested.every((r) => r.title === r.text), rested);
  // Two rows that stand on each other: the upper one's last pixel and the lower one's first, every 2 across, clear of the round corners (8).
  // Red where what holds the title reaches up over the row above; before there was a title nothing did.
  const seams = [];
  for (let n = 0; n + 1 < ROWS.length; n++) seams.push(await ev((i) => {
    const [a, b] = [...document.querySelectorAll('aside.details a.row')].slice(i, i + 2);
    a.scrollIntoView({ block: 'center' });
    const up = a.getBoundingClientRect(), low = b.getBoundingClientRect(), wrong = [];
    const scale = devicePixelRatio, edge = Math.round(up.bottom * scale);
    const last = (edge - 1) / scale, first = edge / scale;
    const above = a.querySelector('.row-label').getBoundingClientRect(), below = b.querySelector('.row-label').getBoundingClientRect();
    const inside = above.top >= up.top && above.bottom <= up.bottom && below.top >= low.top && below.bottom <= low.bottom;
    // Compare the old probe outside and inside the label in the same scroll position.
    const old = [up.left + 9, up.left + up.width / 2].map((x) => document.elementFromPoint(x, up.bottom - 0.25)?.closest('a.row')?.textContent);
    const trace = { scale, bottom: up.bottom, top: low.top, labels: [above.bottom, below.top], last, first, old };
    let met = 0;
    for (const [row, y] of [[a, last], [b, first]]) for (let x = up.left + 9; x <= up.right - 9; x += 2) {
      const hit = document.elementFromPoint(x, y), link = hit?.closest('a.row');
      if (link === row) met++;
      else wrong.push({ in: row.textContent, x: Math.round(x - up.left), meets: link ? link.textContent : hit ? `${hit.tagName} ${hit.className}` : 'nothing' });
    }
    return { upper: a.textContent, lower: b.textContent, gap: low.top - up.bottom, inside, trace, met, missed: wrong.length, wrong: wrong.slice(0, 3) };
  }, n));
  precondition('the four rows stand on each other, two and two, with nothing between', seams.length === 3 && seams.every((s, i) => s.upper === ROWS[i].text && s.lower === ROWS[i + 1].text && Math.abs(s.gap) < 0.01), seams);
  if (seams.some((s) => s.trace.old.some((name) => name !== s.upper))) console.log('  · Open work edges', JSON.stringify(seams.map((s) => s.trace)));
  check('the last pixel of a row and the first of the row under it each belong to that row\'s own link', seams.every((s) => s.inside && s.met > 100 && s.missed === 0), seams);

  // Letters half as large again, the panel as wide as before.
  await ev(() => { document.head.append(Object.assign(document.createElement('style'), { id: 'larger-letters', textContent: 'aside.details a.row { font-size: 19.5px !important; }' })); });
  const larger = await look(), size = await ev(() => getComputedStyle(document.querySelector('aside.details a.row .row-label')).fontSize);
  precondition('the rows have letters of 19.5 in the same panel', size === '19.5px' && larger.panel === 320 && long(larger).length === 3, { size, larger });
  check('with letters half as large again the three numbers are whole', long(larger).every((r) => r.number?.whole === true), long(larger));
  await ev(() => document.getElementById('larger-letters').remove());

  // The panel at 208. A window made narrow takes the panel away, and it is opened again.
  await page.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 760, deviceScaleFactor: 0, mobile: false });
  const shut = () => ev((s) => innerWidth === 720 && document.querySelector('aside.details')?.getBoundingClientRect().width === 0 && document.querySelector(s)?.getAttribute('aria-expanded') === 'false', PILL);
  await comes(shut, 'the window at 720 with the panel away');
  precondition('at 720 the panel is away before the press that opens it', await shut(), await look());
  await press(PILL);
  await comes(async () => { const l = await look(); return Math.abs(l.panel - 208) < 0.01 && l.rows.length === ROWS.length; }, 'the panel at 208 with its rows');
  const narrow = await look();
  precondition('the panel stands at 208 with the same rows', narrow.window === 720 && Math.abs(narrow.panel - 208) < 0.01 && long(narrow).length === 3, narrow);
  check('panel 208: every digit of the three numbers is drawn', long(narrow).every((r) => r.digits?.whole === true), long(narrow));
  check('control: at 720 each link keeps its icon, insets, arrow and height', narrow.rows.every((r) => r.places === '12,38,38,12,36'), narrow);
  await page.send('Emulation.clearDeviceMetricsOverride');

  // Library, from a fresh page at the usual width.
  await open(`${base}/`);
  await comes(async () => (await listed()) && (await look()).panel === 320, 'the rows once more, at 320');
  await toTab('Activity', 'Library');
  const names = () => ev(() => [...document.querySelectorAll('aside.details .library-items .library-item')].map((b) => { const n = b.querySelector('.library-name'); return { name: n.textContent, label: b.getAttribute('aria-label'), cut: n.scrollWidth > n.clientWidth }; }));
  const WANT = ['Notes', SOUTH, NORTH, FILE];
  await comes(async () => (await names()).length === WANT.length, 'the four Library names');
  const library = await names();
  precondition('Library lists one short name and three that are cut', library.map((l) => l.name).join('|') === WANT.join('|') && library.map((l) => l.cut).join() === 'false,true,true,true', library);
  check('control: each Library item is still called Open and its name', library.every((l) => l.label === `Open ${l.name}`), library);
  const titles = [];
  for (let n = 0; n < library.length; n++) titles.push({ name: library[n].name, title: await titleAt('aside.details .library-items .library-name', n, 0.5, 0.5) });
  check('resting on a cut name in Library gives the whole name, of a page and of a file', titles.length === WANT.length && titles.slice(1).every((t) => t.title === t.name), titles);

  // At 640 the panel is only 148 wide. Two pull requests for the same project must be distinguishable.
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'what is open?' },
    { seq: 2, role: 'assistant', source_markdown: 'Opened https://github.com/acme/app/pull/7 and https://github.com/acme/app/pull/9 today.' },
  ];
  await page.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 760, deviceScaleFactor: 1, mobile: false });
  await open(`${base}/`);
  await comes(() => ev((s) => document.querySelector(s)?.getAttribute('aria-expanded') === 'false', PILL), 'the panel closed at 640');
  await press(PILL);
  await comes(async () => { const l = await look(); return l.panel === 148 && l.rows.length === 2; }, 'both rows at 148');
  const small = await look(), viewport = await ev(() => [innerWidth, innerHeight, devicePixelRatio]);
  const pulls = [9, 7];
  precondition('at 640 × 760, 1×, Activity has #9 and #7 from the same project in a 148 px panel',
    viewport.join() === '640,760,1' && small.panel === 148 && small.tab === 'Activity' && small.rows.length === 2 &&
    small.rows.every((r, i) => r.text === `acme/app #${pulls[i]}` && r.href === `https://github.com/acme/app/pull/${pulls[i]}`), { viewport, small });
  check('control: each link still has its own 28 × 28 Show button', small.rows.every((r) => r.show === `Show ${r.text} in conversation`), small.rows);
  check('at 640 both #9 and #7 are drawn whole', small.rows.every((r) => r.number?.whole === true), small.rows);
  const centres = [];
  for (const { text, href } of small.rows) centres.push({ text, title: await titleAt(`aside.details a.row[href="${href}"] > .row-label`, 0, 0.5, 0.5) });
  check('at 640 the middle of each label gives its own full title', centres.length === 2 && centres.every((c) => c.title === c.text), centres);
  check('every step came in time', late.length === 0, late);
}
