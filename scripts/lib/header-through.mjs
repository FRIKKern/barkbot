// The conversation header's fade (app/src/styles/convo.css .convo-head) lets presses through to the
// transcript under it: a stored reply's link scrolled 30 px under the transcript's top, left of the
// bot's name pill, is what the pointer hits there. Control: at the pill's centre the pill still is.
// Run inside the stand-in's open conversation (behaviour.mjs, beside shareCopy).
export async function headerThrough({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = Array.from({ length: 30 }, (_, i) => ({
    seq: i + 1,
    role: i % 2 ? 'assistant' : 'user',
    source_markdown: i === 11 ? '[through link](https://example.com/through) sits at the start of this reply.' : `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript.`,
  }));
  await open(`${base}/`);
  await until(async () => !!(await ev(() => document.querySelector('.transcript a[href="https://example.com/through"]'))), 30000, 'the stored link').catch(() => {});
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const a = document.querySelector('.transcript a[href="https://example.com/through"]');
    const pill = document.querySelector('header.convo-head .bot-pill');
    if (!el || !a || !pill) return ok({ el: !!el, a: !!a, pill: !!pill });
    // Scroll so the link's middle sits 30 px under the transcript's top.
    const top = el.getBoundingClientRect().top;
    const r0 = a.getBoundingClientRect();
    el.scrollTop += r0.top + r0.height / 2 - (top + 30);
    requestAnimationFrame(() => {
      const r = a.getBoundingClientRect();
      const p = pill.getBoundingClientRect();
      const x = r.left + Math.min(8, r.width / 2);
      const y = r.top + r.height / 2;
      const at = document.elementFromPoint(x, y);
      const atPill = document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2);
      ok({ el: true, a: true, pill: true, x, y, top, pillLeft: p.left, underHead: y - top, hitLink: !!at && at.closest('a') === a, hit: at?.className || at?.tagName, pillHit: !!atPill && atPill.closest('.bot-pill') === pill });
    });
  }))));
  const got = await read();
  precondition('the stored link is under the header, 30 px under the transcript top and left of the pill',
    got.a && got.pill && Math.abs(got.underHead - 30) < 2 && got.x < got.pillLeft, got);
  check('with a stored reply scrolled so its link sits 30 px under the transcript top, left of the pill, elementFromPoint there is the link', got.hitLink === true, got);
  check("control: at the pill's centre elementFromPoint is the bot's name pill", got.pillHit === true, got);
  stub.rows = [];
}
