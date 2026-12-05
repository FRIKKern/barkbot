// Show in conversation on a phone (Details.tsx, reveal.ts): under 600 the open panel is a sheet over
// the whole conversation (styles/mobile.css), so the press closes it, and the marked row is in view
// (on top at its middle, not behind the sheet) and has the focus.
// Control: at 1040 the panel is drawn beside the conversation and stays open after the press.
// Each width gets its own page load, so the narrow state is the window's from the start and no
// resize races the panel (run on the live page against the stand-in Barkpark, after libraryReveal).
import { createHash } from 'node:crypto';

export async function revealPhone({ check, precondition, ev, open, base, until, stub, page, session }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 0, mobile: false });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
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
    };
  });
  // A fresh page at this width, its stored rows in, then the panel open on its Library tab (the pill
  // when it is closed), waiting until the panel is drawn as `drawn` says.
  const library = async (width, drawn) => {
    await size(width);
    await open(`${base}/`);
    await until(async () => (await ev(() => document.querySelectorAll('[data-transcript] [data-key]').length)) >= 40, 30000, 'the stored rows').catch(() => {});
    if ((await look()).open !== 'open') await ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());
    await until(async () => (await look()).open === 'open', 3000, 'the panel open').catch(() => {});
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => { const l = await look(); return l.show && drawn(l); }, 5000, 'the Library item').catch(() => {});
    return look();
  };
  const press = async (settled) => {
    await ev((s) => document.querySelector(s)?.click(), SHOW);
    await until(async () => settled(await look()), 3000, 'the reveal').catch(() => {});
    return look();
  };

  try {
    const wide = await library(1040, (l) => !l.sheet && l.width > 200);
    precondition('at 1040 the panel is open beside the conversation on Library, row3.png listed', wide.open === 'open' && !wide.sheet && wide.shown && wide.width > 200 && wide.show, wide);
    const kept = await press((l) => l.inView && l.focused);
    check('control: at 1040 Show in conversation leaves the panel open, the row in view and focused', kept.open === 'open' && kept.shown && kept.inView && kept.focused, { wide, kept });

    const sheet = await library(390, (l) => l.sheet && l.width >= 380);
    precondition('at 390x800 the details sheet is open over the conversation on Library, row3.png listed', sheet.open === 'open' && sheet.sheet && sheet.shown && sheet.width >= 380 && sheet.show, sheet);
    const phone = await press((l) => l.open === 'closed' && l.inView && l.focused);
    check('at 390x800 Show in conversation closes the details sheet, and the picture\'s row is in view, on top and focused', phone.open === 'closed' && !phone.sheet && !phone.shown && phone.inView && phone.focused, { sheet, phone });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.rows = [];
    stub.pictures.delete(`${session}/${id}`);
  }
}
