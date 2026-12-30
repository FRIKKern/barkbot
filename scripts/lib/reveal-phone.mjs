// Show in conversation on a phone (Details.tsx, reveal.ts): under 600 the open panel is a sheet over
// the whole conversation (styles/mobile.css), so the press closes it, and the marked row is in view
// (on top at its middle, not behind the sheet) and has the focus.
// Nor does anything typed there go into the message box the sheet covers; and a picture opened from the sheet, marked up and Done:
// its copy waits in the message box, so the sheet goes and the box, with the focus, is in sight.
// Control: at 1040 the panel is drawn beside the conversation and stays open after the press.
// Each width gets its own page load, so the narrow state is the window's from the start and no
// resize races the panel (run on the live page against the stand-in Barkpark, after libraryReveal).
import { createHash } from 'node:crypto';

export async function revealPhone({ check, precondition, ev, open, base, until, stub, page, session }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  // Plain white, 120 x 80: room to draw on.
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAABQAQAAAAD64IwkAAAAFklEQVR42mP4jwoYRvmj/FH+KH+E8AH8FKuN1oWmPAAAAABJRU5ErkJggg==', 'base64');
  const id = createHash('sha256').update('reveal phone row3.png').digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' });
  // 40 stored rows, the picture in row 3.
  stub.rows = Array.from({ length: 40 }, (_, n) => ({
    seq: n + 1,
    role: n % 2 ? 'assistant' : 'user',
    source_markdown: `phone row ${n + 1}`,
    ...(n === 2 && { attachments: [{ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: 'row3.png' }] }),
  }));
  const SHOW = 'aside.details .library-show[aria-label="Show row3.png in conversation"]';

  const look = () => ev(() => {
    const d = document.querySelector('aside.details');
    const row = [...document.querySelectorAll('[data-transcript] .turn-attached')].find((r) => r.querySelector('img'));
    const r = row?.getBoundingClientRect();
    const top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      open: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
      sheet: document.querySelector('.app')?.hasAttribute('data-narrow-open') ?? null,
      width: d ? Math.round(d.getBoundingClientRect().width) : null,
      shown: d ? getComputedStyle(d).visibility === 'visible' && !d.inert : null,
      show: !!document.querySelector('aside.details .library-show[aria-label="Show row3.png in conversation"]'),
      inView: !!r && r.top >= 0 && r.bottom <= innerHeight && !!top && row.contains(top),
      focused: !!row && document.activeElement === row,
      // For the red line alone: where the row stands in the window, what has the focus, and how far the conversation is from its end.
      at: r ? [Math.round(r.top), Math.round(r.bottom)] : null,
      has: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.className ?? null,
      left: [...document.querySelectorAll('[data-transcript]')].map((t) => Math.round(t.scrollHeight - t.clientHeight - t.scrollTop))[0] ?? null,
    };
  });
  // A fresh page at this width, its stored rows in, then the panel open on its Library tab (the pill
  // when it is closed), waiting until the panel is drawn as `drawn` says.
  const library = async (width, drawn) => {
    await size(width);
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('[data-transcript] [data-key]').length)) >= 40, 30000, 'the stored rows').catch(() => {});
    // The first drawing takes every window for a wide one, so a narrow page can read as open and close right after:
    // what is still missing is pressed again until the panel stands as `drawn` says.
    await until(async () => {
      const l = await look();
      if (l.open !== 'open') await ev(() => { if (document.querySelector('.app')?.getAttribute('data-panel') === 'closed') document.querySelector('button[aria-label="View conversation details"]')?.click(); });
      else if (l.show && drawn(l)) return true;
      else await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library' && t.getAttribute('aria-selected') !== 'true')?.click());
      return false;
    }, 8000, 'the Library item').catch(() => {});
    return look();
  };
  const press = async (settled) => {
    await ev((s) => document.querySelector(s)?.click(), SHOW);
    await until(async () => settled(await look()), 3000, 'the reveal').catch(() => {});
    return look();
  };

  // The message box: its words, whether it has the focus and is on top at its middle, and the pictures waiting in it.
  const box = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt'), r = p?.getBoundingClientRect();
    return { words: p?.innerText.trim() ?? null, focused: !!p && document.activeElement === p, seen: !!r && p.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')) };
  });
  const letter = async () => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88, ...(type === 'keyDown' && { text: 'x' }) }); };
  const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const canvas = () => ev(() => { const r = document.querySelector('.viewer .markup-canvas')?.getBoundingClientRect(); return r && r.width > 20 ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; });

  try {
    const wide =await library(1040, (l) => !l.sheet && l.width > 200);
    precondition('at 1040 the panel is open beside the conversation on Library, row3.png listed', wide.open === 'open' && !wide.sheet && wide.shown && wide.width > 200 && wide.show, wide);
    const kept = await press((l) => l.inView && l.focused);
    check('control: at 1040 Show in conversation leaves the panel open, the row in view and focused', kept.open === 'open' && kept.shown && kept.inView && kept.focused, { wide, kept });

    const sheet = await library(390, (l) => l.sheet && l.width >= 380);
    precondition('at 390x800 the details sheet is open over the conversation on Library, row3.png listed', sheet.open === 'open' && sheet.sheet && sheet.shown && sheet.width >= 380 && sheet.show, sheet);
    await letter();
    const covered = await box();
    check('a letter typed with the sheet open does not go into the message box it covers', covered.words === '' && !covered.focused && !covered.seen, covered);

    // The picture, opened from the sheet, marked up. The sheet is there until Done.
    await ev(() => document.querySelector('aside.details .library-item[aria-label*="row3.png"]')?.click());
    await until(() => ev(() => { const i = document.querySelector('.viewer .viewer-stage img'); return !!i?.complete && i.naturalWidth > 0; }), 5000, 'the picture in the viewer').catch(() => {});
    await ev(() => document.querySelector('.viewer [aria-label="Mark up image"]')?.click());
    // The drag starts once two looks 100 ms apart find the canvas in the same place.
    let last = '';
    await until(async () => { const now = JSON.stringify(await canvas()), same = now !== 'null' && now === last; last = now; if (!same) await new Promise((ok) => setTimeout(ok, 100)); return same; }, 3000, 'the mark-up canvas to stand still').catch(() => {});
    const c = await canvas(), still = await look();
    const doneOff = () => ev(() => [...document.querySelectorAll('.viewer .markup-tools button')].find((b) => b.textContent === 'Done')?.getAttribute('aria-disabled') ?? null);
    precondition('Done is off before the stroke', (await doneOff()) === 'true', { c });
    precondition('the Library\'s picture is open to be marked up, the sheet behind it', !!c && still.sheet, { c, still });
    await mouse('mousePressed', c.x + c.w * 0.2, c.y + c.h / 2);
    for (const f of [0.4, 0.6, 0.8]) await mouse('mouseMoved', c.x + c.w * f, c.y + c.h / 2);
    await mouse('mouseReleased', c.x + c.w * 0.8, c.y + c.h / 2);
    await until(async () => (await doneOff()) === null, 5000, 'Done after the stroke').catch(() => {});
    precondition('the stroke is on the picture: Done is on', await ev(() => { const b = [...document.querySelectorAll('.viewer .markup-tools button')].find((x) => x.textContent === 'Done'); return !!b && !b.hasAttribute('aria-disabled'); }), { c, now: await canvas() });
    await ev(() => [...document.querySelectorAll('.viewer .markup-tools button')].find((b) => b.textContent === 'Done')?.click());
    await until(async () => { const b = await box(); return b.waiting.length === 1 && b.focused; }, 15000, 'the marked copy to wait').catch(() => {});
    // On a failure the line tells what became of the stroke: whether mark-up still stands, Done's state and what it said.
    const markup = await ev(() => { const v = document.querySelector('.viewer'), b = [...(v?.querySelectorAll('.markup-tools button') ?? [])].find((x) => x.textContent === 'Done'); return { viewer: !!v, canvas: !!v?.querySelector('.markup-canvas'), done: b ? b.getAttribute('aria-disabled') ?? 'on' : 'gone', tools: v?.querySelector('.markup-tools')?.parentElement?.innerText.slice(0, 200) ?? null }; });
    const marked = { ...(await box()), sheet: (await look()).sheet, strokeSeenBeforeDone: true, markup };
    check('at 390x800 a picture opened from the sheet and marked up: at Done the sheet goes, and the message box with the copy in it is in sight and has the focus',
      marked.waiting.join() === 'row3 marked.png' && marked.focused && marked.seen && !marked.sheet, marked);
    await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));

    // The sheet again, on the same page: the Library is still on show in it.
    await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
    await until(async () => { const l = await look(); return l.sheet && l.show; }, 3000, 'the sheet again').catch(() => {});
    const phone =await press((l) => l.open === 'closed' && l.inView && l.focused);
    check('at 390x800 Show in conversation closes the details sheet, and the picture\'s row is in view, on top and focused', phone.open === 'closed' && !phone.sheet && !phone.shown && phone.inView && phone.focused, { sheet, phone });
  } finally {
    // Nothing waits for the rules after this one, also where something above went wrong.
    await ev(() => {
      document.querySelector('.viewer [aria-label="Back to chat"]')?.click();
      document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click());
      const p = document.querySelector('.convo > .composer-wrap .prompt');
      if (p?.innerText.trim()) { p.replaceChildren(); p.dispatchEvent(new Event('input', { bubbles: true })); }
    }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
