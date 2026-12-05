// Show in conversation on an Open work row (Details.tsx, Row's `after`; openWork.ts carries the
// citing reply's key): with a long conversation pinned to its end, the press on an older reply's pull
// request scrolls the transcript to that reply, marks it (data-revealed) and gives it the focus.
// Control: before the press that reply is above the transcript's top; a pull request linked in two
// replies reveals the newer one; the row's own link still opens GitHub.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkReveal({ check, precondition, ev, open, base, until, stub, page }) {
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  // 40 stored rows: the reply in row 4 links acme/app pull 12; acme/app pull 7 is linked in rows 6 and 38.
  const say = (n) => (n === 4 ? 'Opened https://github.com/acme/app/pull/12 (older reply).'
    : n === 6 ? 'First pass at https://github.com/acme/app/pull/7 (early reply).'
    : n === 38 ? 'Updated https://github.com/acme/app/pull/7 (late reply).'
    : `open work reveal row ${n}`);
  stub.rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: say(i + 1) }));

  // Where the reply holding `words` sits against the transcript box, and who has the focus.
  const look = (words) => ev((w) => {
    const box = document.querySelector('[data-transcript]');
    const row = [...document.querySelectorAll('[data-transcript] [data-key]')].find((r) => r.textContent.includes(w));
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    if (!box || !row) return null;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return {
      boxTop: Math.round(b.top), boxBottom: Math.round(b.bottom), top: Math.round(r.top), bottom: Math.round(r.bottom),
      marked: row.hasAttribute('data-revealed'), focused: document.activeElement === row,
      rows: card ? [...card.querySelectorAll('a.row .row-label')].map((x) => x.textContent) : [],
      shows: card ? [...card.querySelectorAll('.library-show')].map((x) => x.getAttribute('aria-label')) : [],
    };
  }, words);
  const press = (name) => ev((n) => document.querySelector(`aside.details .library-show[aria-label="Show ${n} in conversation"]`)?.click(), name);
  const inView = (l) => !!l && l.top >= l.boxTop && l.bottom <= l.boxBottom;

  try {
    await motion('no-preference');
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('[data-transcript] [data-key]').length)) >= 40, 30000, 'the stored rows').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look('older reply'))?.rows.length === 2, 5000, 'the Open work rows').catch(() => {});
    const before = await look('older reply');
    precondition('40 stored rows, Open work lists acme/app #7 and acme/app #12, each with Show in conversation',
      !!before && JSON.stringify(before.rows) === '["acme/app #7","acme/app #12"]'
        && JSON.stringify(before.shows) === '["Show acme/app #7 in conversation","Show acme/app #12 in conversation"]', before);

    await press('acme/app #12');
    await until(async () => inView(await look('older reply')), 3000, 'the older reply in view').catch(() => {});
    const after = await look('older reply');
    check('two replies, the older linking a pull request: Show in conversation on its Open work row scrolls to that older reply, focuses it and marks it; control: before the press it is above the transcript\'s top',
      !!before && before.bottom <= before.boxTop && !before.marked && inView(after) && after.marked && after.focused, { before, after });

    // A pull request linked in rows 6 and 38: its row reveals row 38, not row 6.
    await press('acme/app #7');
    await until(async () => (await look('late reply'))?.focused, 3000, 'the late reply focused').catch(() => {});
    const late = await look('late reply');
    const early = await look('early reply');
    check('control: Show in conversation on a pull request linked in two replies reveals the newest of them',
      !!late && late.focused && late.marked && inView(late) && !!early && !early.focused && !early.marked, { late, early });

    // The row's own link still opens the pull request on GitHub.
    await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
    await ev(() => [...document.querySelectorAll('aside.details a.row')].find((a) => a.textContent.includes('acme/app #12'))?.click());
    const opened = await ev(() => window.__opened);
    check('control: a press on the acme/app #12 row itself still opens https://github.com/acme/app/pull/12 in a new tab',
      opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/pull/12' && opened[0][1] === '_blank', { opened });
  } finally {
    await motion('').catch(() => {});
    stub.rows = [];
  }
}
