// A Library with items starts right under its tabs. The space captured on the oracle's empty Library (oracle-library: the
// tab panel 100.6 lower than on Activity, held by Gate A) stood over a full one too. Control: the empty Library keeps it.
// A filter or a search that finds nothing in a full Library does not bring the space back, so the list does not jump. The
// filter row is our own. The search field over it is 1.11.1's too, from the same frame: 288 by 36, 16 in, 20 under the
// tabs, the glass and the word Search in it, the card 52 under its foot. The card the items lie in, and the size of their names, are 1.11.1's (film-libtab's last frame,
// 22 December 2026: a card 288 wide, 16 in from the panel's edges, as Activity's; names 13/18). The full one is the same Shell with six
// made-up items, drawn on the dev server's page by its own React; nothing moves in it, and the next open drops it.
export async function libraryTop({ check, precondition, ev, open, base, until, wait }) {
  const read = () => ev(() => {
    const at = (sel) => document.querySelector(sel)?.getBoundingClientRect(), r1 = (n) => Math.round(n * 10) / 10;
    const tabs = at('.tabs-row'), panel = at('.tabpanel.library'), kinds = at('.library-kinds'), find = at('.library-find'), side = at('aside.details');
    return tabs && panel ? { space: r1(panel.top - tabs.bottom), kinds: kinds ? r1(kinds.top - tabs.bottom) : null, find: find ? [find.left - side.left, find.top - tabs.bottom, find.width, find.height].map(r1) : null, items: document.querySelectorAll('.library-item').length, says: document.querySelector('.library-empty p')?.textContent ?? null } : null;
  });
  await open(`${base}/gate/oracle-library`);
  await until(async () => !!(await read()), 15000, 'the empty Library').catch(() => {});
  const empty = await read();
  precondition('the oracle scene shows an empty Library', empty?.items === 0 && !!empty.says, empty);
  check('control: the empty Library keeps the captured 100.6 under its tabs', Math.abs(empty.space - 100.6) <= 0.1, empty);

  await ev(async () => {
    const src = await (await fetch('/src/gate/behaviour.tsx')).text();
    const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
    const [{ Shell }, { oracle }, { jsxDEV }, { createRoot }] = [await import('/src/components/Shell.tsx'), await import('/src/gate/scenes/oracle.ts'), await dep('react_jsx-dev-runtime'), await dep('react-dom_client')];
    const bubbles = Array.from({ length: 3 }, (_, i) => ({ key: `m${i}`, role: 'assistant', text: `Page: https://example.com/page-${i}`, at: '2026-12-22T04:00:00.000Z', files: [{ id: `f${i}`, name: `Notes ${i}.txt`, size: '2 KB' }] }));
    document.body.innerHTML = '<div id="full"></div>';
    createRoot(document.getElementById('full')).render(jsxDEV(Shell, { scene: { ...oracle, tab: 'library' }, library: { bubbles, picture: (id) => `/none/${id}` } }));
  });
  await until(async () => (await read())?.items === 6, 15000, 'the full Library').catch(() => {});
  const full = await read();
  precondition('the same Library with six made-up items is up', full?.items === 6, full);
  check('a Library with items starts right under its tabs, its filter row under the search field', full.space === 0 && full.kinds === 11 + 36 + 16, full);
  const field = await ev(() => {
    const find = document.querySelector('.library-find'), input = find?.querySelector('input'), glass = find?.querySelector('.icon path');
    if (!input || !glass) return null;
    const f = find.getBoundingClientRect(), g = glass.getBoundingClientRect(), i = input.getBoundingClientRect(), t = document.querySelector('.tab').getBoundingClientRect(), l = document.querySelector('.library-items').getBoundingClientRect(), cs = getComputedStyle(find), is = getComputedStyle(input);
    return { tabs: f.top - t.bottom, glass: (g.left + g.right) / 2 - f.left, middle: (g.top + g.bottom) / 2 - (f.top + f.bottom) / 2, word: i.left - f.left + parseFloat(is.paddingLeft), fills: i.width === f.width && i.height === f.height, card: l.top - f.bottom,
      ground: cs.backgroundColor, edge: cs.boxShadow, corner: cs.borderTopLeftRadius, type: `${is.fontSize}/${is.lineHeight}`, ink: getComputedStyle(input, '::placeholder').color, glassInk: getComputedStyle(glass).stroke, says: input.placeholder, button: !!document.querySelector('.details-head .lib-search') };
  });
  const by = (a, b, d = 1) => Math.abs(a - b) <= d;
  check("the search field is always there, under the tabs, as in 1.11.1: 16 in, 288 by 36, 20 under the tabs, its ends round, ground 22 with an edge, the glass 21.5 in and Search from 41 in, 14/20, both grey; no Search button in the head", JSON.stringify(full.find) === JSON.stringify([16, 11, 288, 36])
    && !!field && by(field.tabs, 20) && by(field.glass, 21.5, 0.5) && by(field.middle, -0.5, 0.5) && field.word === 41 && field.fills && by(field.card, 52, 0.5) && field.ground === 'rgb(22, 22, 22)' && /inset/.test(field.edge) && parseFloat(field.corner) >= 18
    && field.type === '14px/20px' && field.ink === 'rgba(245, 245, 245, 0.54)' && field.glassInk === field.ink && field.says === 'Search' && !field.button, { find: full.find, field });
  const card = await ev(() => {
    const box = (e) => e.getBoundingClientRect(), panel = box(document.querySelector('aside.details')), list = document.querySelector('.library-items'), l = box(list), rows = [...list.querySelectorAll('li')].map(box);
    const cs = getComputedStyle(list), name = getComputedStyle(list.querySelector('.library-name')), r1 = (n) => Math.round(n * 10) / 10;
    return { left: r1(l.left - panel.left), right: r1(panel.right - l.right), ground: cs.backgroundColor, edge: cs.boxShadow, corner: cs.borderTopLeftRadius,
      inset: [rows[0].left - l.left, l.right - rows[0].right, rows[0].top - l.top].map(r1), line: devicePixelRatio >= 2 ? 0.5 : 1, size: `${name.fontSize}/${name.lineHeight}` };
  });
  check("the items lie in one card as Activity's: 16 in on both sides, its ground 31 with an edge, the corners 12, the rows 4 inside its edge, the names 13/18", card.left === 16 && card.right === 16 && card.ground === 'rgb(31, 31, 31)' && /inset/.test(card.edge) && card.corner === '12px'
    && card.inset.every((n) => n === 4 + card.line) && card.size === '13px/18px', card);
  await ev(() => [...document.querySelectorAll('.library-kind')].find((b) => b.textContent.trim() === 'Pictures')?.click()); await wait(200);
  const none = await read();
  check('a filter that finds nothing leaves the field and the filter row where they were', none?.items === 0 && !!none.says && none.kinds === full.kinds && !!full.find && JSON.stringify(none.find) === JSON.stringify(full.find), { full, none });
}
