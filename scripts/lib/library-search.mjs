// The empty Library: one with things in it has its field under the tabs, always there (1.11.1), and is library-items.mjs's.
// Its header gains a Search button in Grok 1.3.0 (oracle-library: a 36 round button at the
// panel's left, 732,12; since 1.11.1 the gear is there and ours stands 8 right of it, 776,12; a disc as Close is, drawn on a div under a clear button). It belongs to the Library tab: Activity has none.
// What it does, measured on Grok 1.3.0 (2026-11-29, task-5ead377f77510a2d): a press puts a field
// (aria-label and placeholder Search, 760,13 194x34; ours 776,13 178x34, clear of the gear) in its place with the focus in it, and a Close
// search button (954,18 24x24); typing filters the Library live, and with no match it reads
// No matches for “<query>”; clearing keeps the field open; Close search or Escape closes it, the
// Search button back and focused, the panel still open; Activity and back closes it, the query gone;
// a press on Library while on it keeps the field and its query.
// The oracle scene's Library is empty, so here every query matches nothing; a query that leaves some
// items is library-items.mjs's (the live page, stored rows).
// Control: with nothing in it no field stands under the tabs, which is as Gate A holds it.
// Control: on Activity no Search is drawn, and Close stays at the right on both tabs.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell, the panel open on Activity.
export async function librarySearch({ check, precondition, ev, open, base, until, click, key, type }) {
  const look = () => ev(() => {
    const at = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const panel = document.querySelector('aside.details')?.getBoundingClientRect();
    return {
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      panel: panel ? [panel.x, panel.width] : null,
      search: at('aside.details .details-head button[aria-label="Search"]'),
      close: at('aside.details .details-head button[aria-label="Close"]'),
      field: at('aside.details .details-head input[aria-label="Search"]'),
      placeholder: document.querySelector('aside.details .details-head input[aria-label="Search"]')?.placeholder ?? null,
      value: document.querySelector('aside.details .details-head input[aria-label="Search"]')?.value ?? null,
      under: !!document.querySelector('aside.details .tabpanel input'),
      closeSearch: at('aside.details .details-head button[aria-label="Close search"]'),
      focus: (() => { const f = document.activeElement; return f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? ''}`.trim() : null; })(),
      empty: document.querySelector('aside.details .library-empty p')?.textContent ?? null,
      inert: document.querySelector('aside.details')?.inert ?? null,
      // Search as oracle-library draws it: a clear button in white ink over a disc (its parent, the
      // same box) that holds the glyph and paints the raised ground (elements 206 and 209).
      disc: (() => {
        const b = document.querySelector('aside.details .details-head button[aria-label="Search"]');
        const d = b?.parentElement;
        if (!b || !d) return null;
        const r = (e) => { const x = e.getBoundingClientRect(); return [x.x, x.y, x.width, x.height].join(); };
        const bs = getComputedStyle(b), ds = getComputedStyle(d);
        return { button: [bs.backgroundColor, bs.color], disc: d.tagName.toLowerCase(), ground: ds.backgroundColor, ink: ds.color, same: r(b) === r(d), glyph: !!d.querySelector(':scope > svg'), empty: b.childElementCount === 0 };
      })(),
    };
  });
  const tab = (name) => ev((n) => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === n)?.click(), name);

  await open(`${base}/gate/oracle-turn-1040`);
  await until(async () => (await look()).tab === 'Activity', 15000, 'the oracle scene').catch(() => {});
  const activity = await look();
  precondition('the oracle scene is up with the panel open on Activity', activity.tab === 'Activity' && !!activity.close && !!activity.panel, activity);
  check('control: on Activity the panel header has no Search, only Close at its right', activity.search === null && Math.round(activity.close[0] + activity.close[2]) === Math.round(activity.panel[0] + activity.panel[1] - 12), activity);

  await tab('Library');
  await until(async () => (await look()).tab === 'Library', 5000, 'the Library tab').catch(() => {});
  const library = await look();
  const [x, y, w, h] = library.search ?? [];
  check('on Library the header shows Search, 36 round beside the gear at the panel\'s left (56 in, 12 down), and Close stays', library.tab === 'Library' && w === 36 && h === 36 && x === library.panel[0] + 56 && y === 12 && !!library.close, library);

  const disc = library.disc;
  check('Search is drawn as the oracle draws it (oracle-library 206, 209): a clear button in white ink over a div disc of the same box on the raised ground, at 90% ink, holding the glyph',
    !!disc && disc.button[0] === 'rgba(0, 0, 0, 0)' && disc.button[1] === 'rgb(255, 255, 255)' && disc.disc === 'div' && disc.ground === 'rgb(31, 31, 31)' && disc.ink === 'rgba(245, 245, 245, 0.9)' && disc.same && disc.glyph && disc.empty, disc);

  check('control: before a press there is no search field, and the Library says its empty line', library.field === null && !library.under && library.empty === 'Pages, files, and apps this Bot makes show up here', library);

  const mid = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
  const openSearch = async () => { const l = await look(); if (l.search) await click(...mid(l.search)); await until(async () => (await look()).field !== null, 3000, 'the search field').catch(() => {}); return look(); };
  const opened = await openSearch();
  const p = opened.panel?.[0];
  check('a press on Search puts the field in its place, focused, aria-label and placeholder Search, at 776,13 178x34 (Grok 1.3.0\'s 760 to 954, less what the gear takes), with Close search at 954,18 24x24; Close stays',
    opened.search === null && opened.focus === 'input Search' && opened.placeholder === 'Search' && JSON.stringify(opened.field) === JSON.stringify([p + 56, 13, 178, 34]) && JSON.stringify(opened.closeSearch) === JSON.stringify([p + 234, 18, 24, 24]) && !!opened.close, opened);

  await type('zzqx');
  await until(async () => (await look()).empty !== library.empty, 3000, 'the filter').catch(() => {});
  const typed = await look();
  check('typing filters the Library live: with no match it reads No matches for “zzqx”', typed.value === 'zzqx' && typed.empty === 'No matches for \u201czzqx\u201d', typed);

  await ev(() => { const f = document.querySelector('aside.details .details-head input[aria-label="Search"]'); f?.select(); });
  await key('Backspace');
  await until(async () => (await look()).empty === library.empty, 3000, 'the cleared filter').catch(() => {});
  const cleared = await look();
  check('clearing the text brings the Library back, and the field stays open and focused', cleared.value === '' && cleared.empty === library.empty && cleared.focus === 'input Search', cleared);

  // Without a field (the red run on main's code) the rows below fail, they do not throw.
  if (cleared.closeSearch) await click(...mid(cleared.closeSearch));
  await until(async () => (await look()).field === null, 3000, 'the field to close').catch(() => {});
  const shut = await look();
  check('Close search closes the field: Search is back in its place and has the focus, the panel open (control: the field was open before the press)', cleared.field !== null && shut.field === null && shut.closeSearch === null && JSON.stringify(shut.search) === JSON.stringify(library.search) && shut.focus === 'button Search' && shut.inert === false, shut);

  // An input method's Escape (isComposing) drops its word only: the field stays open with its query.
  await openSearch();
  await type('ime');
  const beforeComposing = await look();
  await ev(() => document.querySelector('aside.details .details-head input[aria-label="Search"]')
    ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', isComposing: true, bubbles: true, cancelable: true })));
  await new Promise((r) => setTimeout(r, 300));
  const composing = await look();
  check('an Escape while an input method is composing leaves the field open with its query, the panel open (control: the field was open with ime in it; plain Escape below closes it)', beforeComposing.field !== null && beforeComposing.value === 'ime' && composing.field !== null && composing.value === 'ime' && composing.inert === false, composing);
  if (composing.closeSearch) await click(...mid(composing.closeSearch));
  await until(async () => (await look()).field === null, 3000, 'the field to close').catch(() => {});

  await openSearch();
  await type('q');
  const beforeEscape = await look();
  await key('Escape');
  await until(async () => (await look()).field === null, 3000, 'Escape to close the field').catch(() => {});
  const escaped = await look();
  check('Escape in the field closes it as Close search does, the query gone, and the panel stays open (control: the field was open with q in it)', beforeEscape.field !== null && beforeEscape.value === 'q' && escaped.field === null && escaped.focus === 'button Search' && escaped.inert === false && escaped.empty === library.empty, escaped);

  await openSearch();
  await type('zzqx');
  const beforeSwitch = await look();
  await tab('Library');
  await new Promise((r) => setTimeout(r, 300));
  const same = await look();
  check('a press on Library while on Library keeps the field open with its query and the no-match line (control: the field was open with zzqx in it)', beforeSwitch.field !== null && beforeSwitch.value === 'zzqx' && same.tab === 'Library' && same.field !== null && same.value === 'zzqx' && same.empty === 'No matches for \u201czzqx\u201d', same);
  await tab('Activity');
  await until(async () => (await look()).tab === 'Activity', 5000, 'back to Activity').catch(() => {});
  check('back on Activity the Search goes again', (await look()).search === null, await look());
  await tab('Library');
  await until(async () => (await look()).tab === 'Library', 5000, 'Library again').catch(() => {});
  const again = await look();
  check('a search left open by a switch to Activity is closed back on Library, the query gone (control: the field was open with zzqx in it)', beforeSwitch.field !== null && beforeSwitch.value === 'zzqx' && again.field === null && !!again.search && again.empty === library.empty, again);
}
