// Show in conversation on an Open work row (Details.tsx ShowIn beside parts.tsx Row, the row's
// reply from openWork.ts's `bubble`): with a long conversation pinned to its end, the press on
// acme/app #7 scrolls the transcript to the older reply that linked it, focuses it and marks it
// (data-revealed, reveal.ts).
// Control: before the press that reply is above the transcript's top; acme/app #9, linked in an early
// reply and again in the last one, reveals the last one, not the early one; and the row's own link
// still opens GitHub. Motion is emulated as library-reveal.mjs does: the hosted macOS runner reports
// reduce, which draws no mark.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, the stored-rows section).
export async function openWorkReveal({ check, precondition, ev, open, base, until, stub, page }) {
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const SAYS = {
    2: 'seven-older The fix is up at https://github.com/acme/app/pull/7.',
    4: 'nine-early A first pass is at https://github.com/acme/app/pull/9.',
    40: 'nine-newest Pushed again to https://github.com/acme/app/pull/9.',
  };
  // 40 stored rows, user and reply in turn; replies 2 and 4 and the last one link pull requests.
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: n % 2 ? 'assistant' : 'user',
    source_markdown: SAYS[n + 1] ?? `reveal row ${n + 1}`,
  }));

  // Where a reply (by its first word) sits against the transcript box, and whether it is marked and focused.
  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    if (!box) return null;
    const b = box.getBoundingClientRect();
    const at = (word) => {
      const row = [...box.querySelectorAll('[data-key]')].find((r) => r.textContent.includes(word));
      if (!row) return null;
      const r = row.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), marked: row.hasAttribute('data-revealed'), focused: document.activeElement === row };
    };
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      boxTop: Math.round(b.top), boxBottom: Math.round(b.bottom),
      rows: box.querySelectorAll('[data-key]').length,
      work: card ? [...card.querySelectorAll('.row-label')].map((r) => r.textContent) : [],
      shows: card ? [...card.querySelectorAll('.library-show')].map((s) => s.getAttribute('aria-label')) : [],
      seven: at('seven-older'), early: at('nine-early'), newest: at('nine-newest'),
    };
  });
  const inside = (l, r) => !!r && r.top >= l.boxTop && r.bottom <= l.boxBottom;

  try {
    await motion('no-preference');
    await open(`${base}/`);
    await until(async () => (await look())?.rows >= 40, 30000, 'the stored rows').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look())?.work.length === 2, 5000, 'the Open work card').catch(() => {});
    const before = await look();
    precondition('40 stored rows with Activity open, Open work lists acme/app #9 and acme/app #7, each with Show in conversation',
      !!before && JSON.stringify(before.work) === '["acme/app #9","acme/app #7"]' && JSON.stringify(before.shows) === '["Show acme/app #9 in conversation","Show acme/app #7 in conversation"]', before);

    await ev(() => document.querySelector('aside.details .library-show[aria-label="Show acme/app #7 in conversation"]')?.click());
    await until(async () => { const l = await look(); return !!l && inside(l, l.seven); }, 3000, 'the older reply in view').catch(() => {});
    const seven = await look();
    check('two replies, the older linking a pull request: Show in conversation on its Open work row scrolls to that older reply, focuses it and marks it; control: before the press it is above the transcript\'s top',
      !!before?.seven && before.seven.bottom <= before.boxTop && !before.seven.marked && !!seven && inside(seven, seven.seven) && seven.seven.marked && seven.seven.focused, { before, seven });

    await ev(() => document.querySelector('aside.details .library-show[aria-label="Show acme/app #9 in conversation"]')?.click());
    await until(async () => { const l = await look(); return !!l && inside(l, l.newest) && l.newest.focused; }, 3000, 'the newest reply in view').catch(() => {});
    const nine = await look();
    check('control: a pull request linked in two replies reveals the newest one (focused and marked), not the early one',
      !!nine?.newest && inside(nine, nine.newest) && nine.newest.focused && nine.newest.marked && !!nine.early && !nine.early.marked && !nine.early.focused, nine);

    await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
    await ev(() => {
      const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
      [...(card?.querySelectorAll('a.row') ?? [])].find((a) => a.textContent.includes('acme/app #7'))?.click();
    });
    const opened = await ev(() => window.__opened);
    check('control: the acme/app #7 row\'s link still opens https://github.com/acme/app/pull/7',
      opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/pull/7' && opened[0][1] === '_blank', { opened });
  } finally {
    await motion('').catch(() => {});
    stub.rows = [];
  }
}
