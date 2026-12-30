// A press on the name of a file waiting in the composer opens its own bytes in a new tab before it is
// sent (Attachments.tsx): a text file as text/plain. Nothing is sent and the card stays. Control: the
// card's remove button still removes it. Before this the card's name did nothing.
// A PDF opens as application/pdf whatever its name: one called invoice, with no ending, opened as text. Controls: report.pdf opens
// as a PDF, and a text file called readme, with no ending either, as text.
// Then names too long for their cards, at 390 in both themes and at 1040: no hole between the cut name and its ending, the card as wide as it
// was, and the whole name for a screen reader. Control: without our width at least one of them has a hole.
// BARKBOT_SHOTS=<folder> saves waiting-names-<theme>-<width>.png.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the waiting viewer).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function waitingFileOpen({ check, precondition, ev, open, base, until, wait, stub, click, page }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const TEXT = 'a note to check before it goes\n';
  // Picked on the chooser as a pick sets it: the file lands in input.files and a change event fires.
  await ev((x) => {
    const input = document.querySelector('.convo > .composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([x], 'note.txt', { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, TEXT);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    at: (() => { const b = document.querySelector('.convo > .composer-wrap button[aria-label="Open note.txt"]'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(),
  }));
  // Its Open button is there before the file is read: read is when it waits.
  await until(async () => (await seen()).waiting.length, 5000, 'the note.txt card, read').catch(() => {});
  const s = await seen();
  precondition('a picked note.txt waits in the composer as a file card with an Open note.txt button', s.at && JSON.stringify(s.waiting) === '["note.txt"]', { s });
  if (!s.at) return;

  await ev(() => { window.__opened = []; window.__open = window.open; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await click(...s.at);
  await until(() => ev(() => window.__opened.length > 0), 3000, 'a new tab').catch(() => {});
  const tab = await ev(async () => {
    const o = window.__opened;
    window.open = window.__open;
    const u = o[0]?.[0];
    if (!u) return { count: o.length };
    const r = await fetch(u);
    return { count: o.length, url: u, target: o[0][1], type: r.headers.get('content-type'), body: await r.text() };
  });
  const after = await seen();
  check('a picked note.txt waiting in the composer: a press on Open note.txt opens one new tab whose body reads its text, the chip stays and nothing is sent',
    tab.count === 1 && tab.url?.startsWith('blob:') && tab.target === '_blank' && /^text\/plain/.test(tab.type ?? '') && tab.body === TEXT
      && JSON.stringify(after.waiting) === '["note.txt"]' && stub.sent.length === sent0 && stub.uploads.length === up0, { tab, after, sent: stub.sent.length - sent0 });

  // Control: the remove button beside it still only removes it.
  await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove note.txt"]')?.click());
  await until(async () => (await seen()).waiting.length === 0, 3000, 'the card to go').catch(() => {});
  const gone = await seen();
  check('control: Remove note.txt removes the waiting card and nothing is sent', gone.waiting.length === 0 && stub.sent.length === sent0, { gone });

  // Three files on a page of their own: two with no ending in their names, one a PDF and one text, and a PDF with its ending.
  const PDF = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n';
  const THREE = [['invoice', PDF], ['readme', 'words, and no ending in the name\n'], ['report.pdf', PDF + '\n']];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap input[type=file]')), 15000, 'the composer');
  // The two with no ending have no type either, so only their bytes tell them apart.
  await ev((all) => {
    const input = document.querySelector('.convo > .composer-wrap input[type=file]'), dt = new DataTransfer();
    for (const [name, words] of all) dt.items.add(new File([words], name, { type: name.endsWith('.pdf') ? 'application/pdf' : '' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, THREE);
  await until(async () => (await seen()).waiting.length === THREE.length, 15000, 'the three cards, read');
  const three = (await seen()).waiting;
  precondition('invoice, readme and report.pdf wait in the composer, read', JSON.stringify(three) === JSON.stringify(THREE.map(([name]) => name)), { three });
  try {
    // Each tab asked for is read in the page as it is asked for, so no slow look from here can come after its address is let go.
    await ev(() => {
      window.__tabOpen = window.open;
      window.open = (url, target) => {
        const tab = { url: String(url), target, type: null, body: null };
        window.__tabs.push(tab);
        fetch(url).then(async (r) => { const body = await r.text(); Object.assign(tab, { type: r.headers.get('content-type'), body }); });
        return null;
      };
    });
    const opened = {};
    for (const [name] of THREE) {
      const pressed = await ev((n) => {
        window.__tabs = []; // this press's own
        const b = document.querySelector(`.convo > .composer-wrap button[aria-label="Open ${n}"]`);
        b?.click();
        return !!b;
      }, name);
      precondition(`${name} has its Open button`, pressed, { name });
      await until(() => ev(() => window.__tabs.length > 0 && window.__tabs.every((x) => x.body !== null)), 15000, `the tab of ${name}, read`);
      opened[name] = await ev(() => window.__tabs);
    }
    const as = (name, type) => {
      const [tab, ...more] = opened[name];
      return more.length === 0 && tab.url.startsWith('blob:') && tab.target === '_blank' && type.test(tab.type ?? '') && tab.body === THREE.find(([n]) => n === name)[1];
    };
    check('a waiting PDF called invoice, with no ending in its name, opens as a PDF, its bytes whole', as('invoice', /^application\/pdf$/), opened.invoice);
    check('control: a waiting text file called readme, with no ending either, opens as plain text', as('readme', /^text\/plain/), opened.readme);
    check('control: a waiting report.pdf opens as a PDF, as before', as('report.pdf', /^application\/pdf$/), opened['report.pdf']);
  } finally {
    await ev(() => { if (window.__tabOpen) window.open = window.__tabOpen; delete window.__tabOpen; delete window.__tabs; }).catch(() => {});
  }

  const LONG = ['where every bed of beans and marigolds goes this year and the next.txt', 'marigolds by the old mill wall and the water butt behind it.md', 'water and shade for the seedlings in week twelve and after.csv'];
  const empty = async () => { for (let i = 0; i < 6 && await ev(() => { const b = document.querySelector('.convo > .composer-wrap .attach-file-remove'); b?.click(); return !!b; }); i++) await wait(150); };
  /** Each waiting file: its room for a name, how much is left between the cut name's dots and its ending, and how wide its card is; `bare`: the same without our width. */
  const names = () => ev(() => [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((card) => {
    const e = card.querySelector('.file-base'), ending = card.querySelector('.file-ext'), line = card.querySelector('.file-label');
    const pen = document.createElement('canvas').getContext('2d'), s = getComputedStyle(e), kept = e.style.cssText;
    pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const dots = pen.measureText('…').width, range = document.createRange(), text = e.firstChild, cut = e.scrollWidth > e.clientWidth, round = (n) => Math.round(n * 10) / 10;
    const look = () => {
      e.style.textOverflow = 'clip';
      const room = e.getBoundingClientRect().width, wide = round(card.getBoundingClientRect().width);
      let hole = room;
      for (let n = text.data.length; n >= 0; n--) { range.setStart(text, 0); range.setEnd(text, n); const is = range.getBoundingClientRect().width + dots; if (is <= room) { hole = round(room - is); break; } }
      return { hole, wide };
    };
    const at = ending.getBoundingClientRect(), own = line.getBoundingClientRect(), after = round(at.left - e.getBoundingClientRect().right), whole = at.right <= own.right + 0.5;
    const is = look();
    e.style.maxWidth = '';
    const bare = look();
    e.style.cssText = kept;
    return { name: line.textContent, cut, after, whole, ...is, bare, says: [card.getAttribute('aria-label'), card.querySelector('.attach-file-open').getAttribute('aria-label'), card.querySelector('.attach-file-remove').getAttribute('aria-label')] };
  }));
  try {
    for (const [theme, width] of [['dark', 390], ['light', 390], ['dark', 1040]]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 2, mobile: false });
      await ev((t) => localStorage.setItem('barkbot.theme', t), theme);
      await open(`${base}/`);
      await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
      await ev((all) => {
        const input = document.querySelector('.convo > .composer-wrap input[type=file]'), dt = new DataTransfer();
        for (const n of all) dt.items.add(new File([n.slice(0, 7)], n, { type: 'text/plain' }));
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }, LONG);
      await until(async () => (await names()).length === LONG.length, 8000, 'three waiting files, read').catch(() => {});
      await wait(500);
      const all = await names();
      if (process.env.BARKBOT_SHOTS) { const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `waiting-names-${theme}-${width}.png`), Buffer.from(data, 'base64')); }
      precondition(`${theme}, ${width} wide: three files wait, each name cut, and without our width at least one has a hole over 2 px before its ending`, all.length === LONG.length && all.every((n) => n.cut) && all.some((n) => n.bare.hole > 2), all);
      check(`${theme}, ${width} wide: a waiting file's cut name has no hole before its ending, which is whole, and its card is as wide as before`, all.every((n) => n.hole <= 2 && Math.abs(n.after) < 0.6 && n.whole && Math.abs(n.wide - n.bare.wide) < 0.6), all);
      check(`${theme}, ${width} wide: a screen reader has the whole name, on the card, its Open and its Remove, and the words on the page are whole too`, all.every((n, i) => n.name === LONG[i] && JSON.stringify(n.says) === JSON.stringify([LONG[i], `Open ${LONG[i]}`, `Remove ${LONG[i]}`])), all);
      await empty();
    }
  } finally {
    await empty().catch(() => {});
    await ev(() => localStorage.removeItem('barkbot.theme')).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await open(`${base}/`).catch(() => {}); // the theme goes from the page too
  }
}
