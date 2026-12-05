// Show in conversation on an Open work row (Details.tsx, parts.tsx Row `after`, reveal.ts): the row
// keeps the key of the reply whose link it lists (openWork.ts `bubble`), and the press scrolls the
// transcript to that reply, marks it (data-revealed) and gives it the focus, as a Library item's does.
// Two replies, the older linking acme/app/pull/7: its row reveals that older reply, which sat above
// the transcript's top. Control: acme/app/pull/9, linked in two replies, reveals the newer one and not
// the older; and the row's link itself still opens GitHub.
// Motion is emulated as no-preference, as library-reveal.mjs does: the hosted macOS runner reports reduce.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after libraryReveal).
export async function openWorkReveal({ check, precondition, ev, open, base, until, stub, page }) {
  const motion = (value) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
  const SAID = {
    4: 'Opened https://github.com/acme/app/pull/7 for review.',
    6: 'Started on https://github.com/acme/app/pull/9 as well.',
    20: 'Pushed again to https://github.com/acme/app/pull/9 just now.',
  };
  // 40 stored rows, every even one the bot's.
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: n % 2 ? 'assistant' : 'user',
    source_markdown: SAID[n + 1] ?? `work row ${n + 1}`,
  }));

  // Each reply's place against the transcript box, whether it is marked or focused, and the card's rows.
  const look = () => ev(() => {
    const box = document.querySelector('[data-transcript]');
    const of = (words) => [...document.querySelectorAll('[data-transcript] .turn[data-key]')].find((r) => r.textContent.includes(words));
    const at = (words) => {
      const row = of(words);
      if (!box || !row) return null;
      const b = box.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      return { boxTop: Math.round(b.top), boxBottom: Math.round(b.bottom), top: Math.round(r.top), bottom: Math.round(r.bottom), marked: row.hasAttribute('data-revealed'), focused: document.activeElement === row };
    };
    const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
    return {
      replies: document.querySelectorAll('[data-transcript] [data-key]').length,
      tab: document.querySelector('aside.details [role=tab][aria-selected=true]')?.textContent.trim() ?? null,
      rows: card ? [...card.querySelectorAll('.row-label')].map((r) => r.textContent) : [],
      shows: card ? [...card.querySelectorAll('.library-show')].map((s) => s.getAttribute('aria-label')) : [],
      seven: at('Opened '), nineOld: at('Started on'), nineNew: at('Pushed again'),
    };
  });
  const show = (label) => ev((l) => document.querySelector(`aside.details .library-show[aria-label="Show ${l} in conversation"]`)?.click(), label);
  const inside = (r) => !!r && r.top >= r.boxTop && r.bottom <= r.boxBottom;

  try {
    await motion('no-preference');
    await open(`${base}/`);
    await until(async () => (await look()).replies >= 40, 30000, 'the stored rows').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Activity')?.click());
    await until(async () => (await look()).rows.length === 2, 5000, 'the Open work rows').catch(() => {});
    const before = await look();
    precondition('40 stored rows with Activity open, Open work lists acme/app #9 and acme/app #7, the transcript pinned to its end',
      before.replies >= 40 && before.tab === 'Activity' && JSON.stringify(before.rows) === '["acme/app #9","acme/app #7"]' && !!before.seven, before);
    check('each Open work row has its own Show in conversation button, named by the row',
      JSON.stringify(before.shows) === '["Show acme/app #9 in conversation","Show acme/app #7 in conversation"]', before);

    await show('acme/app #7');
    await until(async () => inside((await look()).seven), 3000, 'the older reply in view').catch(() => {});
    const seven = await look();
    check('Show in conversation on the acme/app #7 row brings the older reply that linked it inside the transcript box, marks it and focuses it; control: before the press it was above the transcript\'s top',
      !!before.seven && before.seven.bottom <= before.seven.boxTop && !before.seven.marked && inside(seven.seven) && seven.seven.marked && seven.seven.focused, { before: before.seven, after: seven.seven });

    await show('acme/app #9');
    await until(async () => (await look()).nineNew?.focused, 3000, 'the newer pull/9 reply focused').catch(() => {});
    const nine = await look();
    check('control: acme/app #9, linked in two replies, reveals the newer one (marked, focused, in view) and not the older',
      inside(nine.nineNew) && nine.nineNew.marked && nine.nineNew.focused && !!nine.nineOld && !nine.nineOld.marked && !nine.nineOld.focused, { nineNew: nine.nineNew, nineOld: nine.nineOld });

    await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
    await ev(() => {
      const card = [...document.querySelectorAll('aside.details .tabpanel .section')].find((s) => s.querySelector('.section-title span')?.textContent === 'Open work');
      [...(card?.querySelectorAll('a.row') ?? [])].find((r) => r.querySelector('.row-label')?.textContent === 'acme/app #7')?.click();
    });
    const opened = await ev(() => window.__opened);
    check('control: a press on the acme/app #7 row itself still opens https://github.com/acme/app/pull/7 in a new tab',
      opened.length === 1 && opened[0][0] === 'https://github.com/acme/app/pull/7' && opened[0][1] === '_blank', { opened });
  } finally {
    await motion('').catch(() => {});
    stub.rows = [];
  }
}
