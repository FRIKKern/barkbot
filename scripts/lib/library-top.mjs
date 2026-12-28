// A Library with items starts right under its tabs. The space captured on the oracle's empty Library (oracle-library: the
// tab panel 100.6 lower than on Activity, held by Gate A) stood over a full one too. Control: the empty Library keeps it.
// A filter or a search that finds nothing in a full Library does not bring the space back, so the list does not jump. The
// filter row is our own. The card the items lie in, and the size of their names, are 1.11.1's (film-libtab's last frame,
// 22 December 2026: a card 288 wide, 16 in from the panel's edges, as Activity's; names 13/18). The full one is the same Shell with six
// made-up items, drawn on the dev server's page by its own React.
export async function libraryTop({ check, precondition, ev, open, base, until }) {
  const read = () => ev(() => {
    const at = (sel) => document.querySelector(sel)?.getBoundingClientRect(), r1 = (n) => Math.round(n * 10) / 10;
    const tabs = at('.tabs-row'), panel = at('.tabpanel.library'), kinds = at('.library-kinds');
    return tabs && panel ? { space: r1(panel.top - tabs.bottom), kinds: kinds ? r1(kinds.top - tabs.bottom) : null, items: document.querySelectorAll('.library-item').length, says: document.querySelector('.library-empty p')?.textContent ?? null } : null;
  });
  await open(`${base}/gate/oracle-library`);
  await until(async () => !!(await read())?.says, 15000, 'the empty Library');
  const empty = await read();
  precondition('the oracle scene shows an empty Library', empty?.items === 0 && !!empty.says, empty);
  check('control: the empty Library keeps the captured 100.6 under its tabs', Math.abs(empty.space - 100.6) <= 0.1, empty);

  try {
    await ev(async () => {
      const src = await (await fetch('/src/gate/behaviour.tsx')).text();
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const [{ Shell }, { oracle }, { jsxDEV }, { createRoot }] = [await import('/src/components/Shell.tsx'), await import('/src/gate/scenes/oracle.ts'), await dep('react_jsx-dev-runtime'), await dep('react-dom_client')];
      const bubbles = Array.from({ length: 3 }, (_, i) => ({ key: `m${i}`, role: 'assistant', text: `Page: https://example.com/page-${i}`, at: '2026-12-22T04:00:00.000Z', files: [{ id: `f${i}`, name: `Notes ${i}.txt`, size: '2 KB' }] }));
      document.documentElement.dataset.theme = 'dark';
      document.body.innerHTML = '<div id="full"></div>';
      createRoot(document.getElementById('full')).render(jsxDEV(Shell, { scene: { ...oracle, tab: 'library' }, library: { bubbles, picture: (id) => `/none/${id}` } }));
    });
    await until(async () => (await read())?.items === 6, 15000, 'the full Library');
    const full = await read();
    precondition('the same Library with six made-up items is up', full?.items === 6, full);
    check('a Library with items starts right under its tabs, its filter row 10 below them as Activity\'s cards are', full.space === 0 && full.kinds === 10, full);
    const card = await ev(() => {
      const list = document.querySelector('.library-card');
      if (!list || document.querySelectorAll('.library-card').length !== 1 || list.querySelectorAll('.library-items > li').length !== 6) return null;
      const box = (e) => e.getBoundingClientRect(), panel = box(document.querySelector('aside.details')), l = box(list), rows = [...list.querySelectorAll('li')].map(box);
      const cs = getComputedStyle(list), name = getComputedStyle(list.querySelector('.library-name')), r1 = (n) => Math.round(n * 10) / 10;
      return { left: r1(l.left - panel.left), right: r1(panel.right - l.right), ground: cs.backgroundColor, edge: cs.boxShadow, corner: cs.borderTopLeftRadius,
        inset: [rows[0].left - l.left, l.right - rows[0].right, rows[0].top - l.top].map(r1), line: devicePixelRatio >= 2 ? 0.5 : 1, size: `${name.fontSize}/${name.lineHeight}` };
    });
    check("the six items lie in one card as Activity's, 16 in on both sides, ground 31, corners 12, rows 4 inside its edge, names 13/18", card?.left === 16 && card.right === 16 && card.ground === 'rgb(31, 31, 31)' && /inset/.test(card.edge) && card.corner === '12px'
      && card.inset.every((n) => n === 4 + card.line) && card.size === '13px/18px', card);
    await ev(() => [...document.querySelectorAll('.library-kind')].find((b) => b.textContent.trim() === 'Pictures').click());
    await until(async () => (await read())?.items === 0, 5000, 'the empty Pictures filter');
    const none = await read();
    check('a filter that finds nothing leaves the filter row where it was', none?.items === 0 && !!none.says && none.kinds === full.kinds, { full, none });
  } finally { await open(`${base}/gate/oracle-library`); }
}
