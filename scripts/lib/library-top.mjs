// A Library with items starts right under its tabs. The space captured on the oracle's empty Library (oracle-library: the
// tab panel 100.6 lower than on Activity, held by Gate A) stood over a full one too. Control: the empty Library keeps it.
// A filter or a search that finds nothing in a full Library does not bring the space back, so the list does not jump. The
// oracle's Library with items was never captured: this is our own layout. The full one is the same Shell with six
// made-up items, drawn on the dev server's page by its own React; nothing moves in it, and the next open drops it.
export async function libraryTop({ check, precondition, ev, open, base, until, wait }) {
  const read = () => ev(() => {
    const at = (sel) => document.querySelector(sel)?.getBoundingClientRect(), r1 = (n) => Math.round(n * 10) / 10;
    const tabs = at('.tabs-row'), panel = at('.tabpanel.library'), kinds = at('.library-kinds');
    return tabs && panel ? { space: r1(panel.top - tabs.bottom), kinds: kinds ? r1(kinds.top - tabs.bottom) : null, items: document.querySelectorAll('.library-item').length, says: document.querySelector('.library-empty p')?.textContent ?? null } : null;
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
  check('a Library with items starts right under its tabs, its filter row 10 below them as Activity\'s cards are', full.space === 0 && full.kinds === 10, full);
  await ev(() => [...document.querySelectorAll('.library-kind')].find((b) => b.textContent.trim() === 'Pictures')?.click()); await wait(200);
  const none = await read();
  check('a filter that finds nothing leaves the filter row where it was', none?.items === 0 && !!none.says && none.kinds === full.kinds, { full, none });
}
