// Jump to latest (app/src/components/Transcript.tsx): thirty stored rows, scrolled to the top, show
// the round button above the composer; a press leaves the transcript at its end and the button gone.
// Control: at the end there is none.
// With Find open, its next match in the middle of the jump stops it, and the match stays in sight: by Command+G to one far up,
// and by a press on Next match to one close by. Control: with no next match, the jump comes to the end. Run inside the stand-in's open conversation (behaviour.mjs).
export async function jumpLatest({ check, precondition, ev, open, base, until, wait, stub, page, click }) {
  stub.fleet = null;
  stub.rows = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Stored row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` }));
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 30, 30000, 'the stored rows').catch(() => {});
  await wait(300);
  const read = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const el = document.querySelector('.transcript');
    const b = document.querySelector('button[aria-label="Jump to latest"]');
    const c = document.querySelector('.convo > .composer-wrap');
    ok(el ? { gap: el.scrollHeight - el.scrollTop - el.clientHeight, top: el.scrollTop, over: el.scrollHeight - el.clientHeight, button: !!b, aboveComposer: !!b && !!c && b.getBoundingClientRect().bottom <= c.getBoundingClientRect().top + 1 } : null);
  }))));
  const atEnd = await read();
  precondition('thirty stored rows overflow the transcript, pinned to its end', !!atEnd && atEnd.over > 400 && atEnd.gap < 1, atEnd);
  check('control: at the end of the conversation there is no Jump to latest', !!atEnd && !atEnd.button, atEnd);
  await ev(() => { const el = document.querySelector('.transcript'); el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
  await until(async () => (await read())?.button, 3000, 'Jump to latest').catch(() => {});
  const up = await read();
  await ev(() => document.querySelector('button[aria-label="Jump to latest"]')?.click());
  await until(async () => { const r = await read(); return !!r && r.gap < 1 && !r.button; }, 5000, 'the transcript at its end').catch(() => {});
  await wait(300);
  const after = await read();
  check('thirty stored rows, scrolled to the top: Jump to latest shows above the composer, a press leaves the transcript at its end and the button gone',
    !!up && up.top < 1 && up.button && up.aboveComposer && !!after && after.gap < 1 && !after.button, { up, after });

  // Few rows and long ones: a row far from the end has a guessed height until it is drawn, and then the page itself goes to the end.
  const words = (i) => `${[0, 2].includes(i) ? 'An oak stands here. ' : [5, 6].includes(i) ? 'An elm stands here. ' : ''}${`Stored row ${i + 1} has many words, so that the conversation is long. `.repeat(12)}`;
  stub.rows = Array.from({ length: 18 }, (_, i) => ({ seq: i + 1, role: 'assistant', source_markdown: words(i) }));
  const chord = async (key, code, windowsVirtualKeyCode) => { const modifiers = (await ev(() => /Mac|iPhone|iPad/.test(navigator.platform))) ? 4 : 2; for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers }); };
  const press = async (sel) => { const at = await ev((sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel); if (at) await click(...at); };
  const find = () => ev(() => {
    const el = document.querySelector('.transcript'), v = el.getBoundingClientRect(), r = [...(globalThis.CSS?.highlights?.get('find-current') ?? [])][0]?.getBoundingClientRect();
    return { count: document.querySelector('.find-count')?.textContent ?? null, inSight: !!r && r.height > 0 && r.top >= v.top && r.bottom <= v.bottom, gap: Math.round(el.scrollHeight - el.scrollTop - el.clientHeight), button: !!document.querySelector('.jump-latest') };
  });
  const WAYS = { 'Command+G, far up': ['oak', () => chord('g', 'KeyG', 71)], 'Next match, close by': ['elm', () => press('button[aria-label="Next match"]')], 'no next match': ['oak', null] };
  const ways = {}, midway = (w) => w?.mid > 1000 && w.mid < w.from.gap - 50;
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  try {
    for (const [what, [query, next]] of Object.entries(WAYS)) for (let n = 1; n <= 4 && !midway(ways[what]); n++) {
      await open(`${base}/`);
      await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) >= 18, 30000, 'the long rows').catch(() => {});
      await wait(300);
      await chord('f', 'KeyF', 70);
      await until(() => ev(() => !!document.activeElement?.closest('.find-bar')), 3000, 'the find field').catch(() => {});
      await page.send('Input.insertText', { text: query });
      await until(async () => { const f = await find(); return f.count === '1 of 2' && f.inSight && f.button; }, 3000, 'the first match').catch(() => {});
      await wait(300);
      const from = await find();
      // `mid`: how far was left as the next match was asked for, or for the control 100 px on.
      await ev((asked) => {
        const el = document.querySelector('.transcript'), gap = () => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight), start = gap(), t0 = performance.now(); window.__mid = null;
        window.__going = new Promise((ok) => { const frame = () => {
          if (gap() >= start - 100 && performance.now() - t0 < 3000) return void requestAnimationFrame(frame);
          if (!asked) window.__mid = gap();
          else for (const what of ['keydown', 'click']) window.addEventListener(what, () => { window.__mid ??= gap(); }, { capture: true });
          ok();
        }; requestAnimationFrame(frame); });
      }, !!next);
      await press('.jump-latest');
      await ev(() => window.__going);
      await next?.();
      await wait(1800);
      ways[what] = { tries: n, from, mid: await ev(() => window.__mid), after: await find() };
    }
  } finally { await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: '' }] }).catch(() => {}); }
  precondition('with Find open at its first match, each jump was under way when the next match was asked for', Object.values(ways).every((w) => midway(w) && w.from.count === '1 of 2' && w.from.inSight), ways);
  check("Find's next match in the middle of Jump to latest stops it and stays in sight, by Command+G far up and by Next match close by; with no next match the jump comes to the end",
    Object.entries(ways).every(([what, { after }]) => (WAYS[what][1] ? after.count === '2 of 2' && after.inSight && after.button && after.gap > 300 : after.count === '1 of 2' && after.gap < 2 && !after.button)), ways);
  stub.rows = [];
}
