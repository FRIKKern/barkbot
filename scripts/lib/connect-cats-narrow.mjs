// In a window narrower than the captured view, Connect apps' category row wraps (styles/views.css
// .ca-cats), so every category and More lie inside the dialog and the view does not scroll sideways.
// Control: at 1040 x 760, as captured (oracle-connect-apps), the row is one line 28 tall.
// The page is the oracle scene /gate/oracle-connect-apps.
const SEL = '[role=dialog][aria-label="Connect apps"]';

export async function connectCatsNarrow({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev((s) => {
    const d = document.querySelector(s);
    const row = d?.querySelector('.ca-cats');
    if (!d || !row) return null;
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), h: Math.round(r.height) }; };
    const dlg = box(d);
    const cats = [...row.querySelectorAll('.ca-cat')].map((c) => ({ text: c.textContent.trim(), ...box(c) }));
    const scroll = d.querySelector('.view-scroll');
    return {
      vw: innerWidth, vh: innerHeight, dialog: dlg, row: box(row), cats,
      outside: cats.filter((c) => c.l < dlg.l || c.r > dlg.r).map((c) => c.text),
      tops: [...new Set(cats.map((c) => c.t))],
      scrollW: scroll?.scrollWidth ?? null, clientW: scroll?.clientWidth ?? null,
    };
  }, SEL);
  const at = async (w, h) => {
    await size(w, h);
    await open(`${base}/gate/oracle-connect-apps`);
    await until(async () => { const l = await look(); return !!l && l.vw === w && l.vh === h && l.cats.length > 0; }, 15000, `Connect apps at ${w}x${h}`).catch(() => {});
    await wait(300);
    return look();
  };

  try {
    const desk = await at(1040, 760);
    precondition('Connect apps is up at 1040x760 with its categories', !!desk && desk.vw === 1040 && desk.cats.length >= 8, desk);
    check('control: at 1040x760 the category row is one line 28 tall', desk.row.h === 28 && desk.tops.length === 1, { row: desk.row, tops: desk.tops });

    const narrow = await at(640, 520);
    precondition('Connect apps is up at 640x520 with its categories', !!narrow && narrow.vw === 640 && narrow.cats.length >= 8, narrow);
    check('at 640x520 every category, Developer tools and More too, lies inside the dialog', narrow.outside.length === 0, { dialog: narrow.dialog, outside: narrow.outside, cats: narrow.cats });
    check('at 640x520 the Connect apps view has no sideways scroll', narrow.scrollW !== null && narrow.scrollW <= narrow.clientW, { scrollW: narrow.scrollW, clientW: narrow.clientW });
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
