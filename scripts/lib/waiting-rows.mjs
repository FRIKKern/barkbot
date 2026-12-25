// Three or four waiting files wrap to a second row inside the composer's box: each file card is half
// the row, and the row once scrolled sideways with its scrollbar hidden, a third file out of sight.
// Control: two files share one row at the same top. Run on the live page (behaviour.mjs).
export async function waitingRows({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
  const empty = await ev(() => document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])').length === 0);
  precondition('the composer has its file chooser and nothing waits in it', empty, { empty });
  if (!empty) return;
  const pick = (name) => ev((n) => {
    const input = document.querySelector('.composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([`waiting ${n}\n`], n, { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, name);
  const seen = () => ev(() => {
    const box = document.querySelector('.composer')?.getBoundingClientRect();
    const cards = [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), left: r.left, right: r.right, bottom: r.bottom }; });
    return { box: box && { top: box.top, left: box.left, right: box.right, bottom: box.bottom }, cards };
  });
  // The box moves to its new height (app/src/components/boxMoves.ts): judged where it stops.
  const stands = () => until(() => ev(() => !document.querySelector('.composer').getAnimations().some((a) => a.playState === 'running')), 3000, 'the box to stand').catch(() => {});
  const inside = (s) => s.box && s.cards.every((c) => c.left >= s.box.left - 0.5 && c.right <= s.box.right + 0.5 && c.top >= s.box.top - 0.5 && c.bottom <= s.box.bottom + 0.5);
  await pick('one.txt'); await until(async () => (await seen()).cards.length === 1, 5000, 'the first card').catch(() => {});
  await pick('two.txt'); await until(async () => (await seen()).cards.length === 2, 5000, 'the second card').catch(() => {});
  await stands();
  const two = await seen();
  await pick('three.txt'); await until(async () => (await seen()).cards.length === 3, 5000, 'the third card').catch(() => {});
  await stands();
  const three = await seen();
  check('with three text files waiting, all three cards lie inside the composer\'s box and the third is on a second row; control: with two they share one row at the same top',
    two.cards.length === 2 && two.cards[0].top === two.cards[1].top && inside(two)
      && three.cards.length === 3 && inside(three) && three.cards[0].top === three.cards[1].top && three.cards[2].top > three.cards[0].top, { two, three });
}
