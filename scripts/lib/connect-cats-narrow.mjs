// In a narrow Connect apps the category row wraps (styles/views.css .ca-cats), so every category and
// More stay inside the dialog and the body has no sideways scroll. At 640 x 520 every .ca-cat lies
// inside the dialog and the viewport, and .view-scroll is no wider than it shows. Control: at
// 1040 x 760 the row is one line, 28 tall, as captured. The page is the oracle scene
// /gate/oracle-connect-apps.
const SEL = '[role=dialog][aria-label="Connect apps"]';

export async function connectCatsNarrow({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev((s) => {
    const d = document.querySelector(s);
    if (!d) return null;
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), h: Math.round(r.height) }; };
    const dlg = box(d);
    const row = d.querySelector('.ca-cats');
    const scroll = d.querySelector('.view-scroll');
    const cats = [...d.querySelectorAll('.ca-cats .ca-cat')].map((c) => {
      const b = box(c);
      return { text: c.textContent.trim(), ...b, in: b.l >= dlg.l && b.r <= dlg.r && b.l >= 0 && b.r <= innerWidth };
    });
    return {
      vw: innerWidth, vh: innerHeight, dialog: dlg,
      row: row ? box(row) : null,
      lines: new Set(cats.map((c) => c.t)).size,
      cats,
      scroll: scroll ? { sw: scroll.scrollWidth, cw: scroll.clientWidth } : null,
    };
  }, SEL);
  const at = async (w, h) => {
    await size(w, h);
    await open(`${base}/gate/oracle-connect-apps`);
    await until(async () => { const l = await look(); return !!l && l.vw === w && l.vh === h && l.cats.length > 0; }, 15000, `Connect apps at ${w}x${h}`).catch(() => {});
    await wait(300);
    return look();
  };
  const hasAll = (l) => ['Developer tools', 'More'].every((t) => l.cats.some((c) => c.text === t));

  try {
    const desk = await at(1040, 760);
    precondition('Connect apps is up at 1040x760 with its categories and More', !!desk && desk.vw === 1040 && hasAll(desk), desk);
    check('control: at 1040x760 the category row is one line, 28 tall, as captured', desk.lines === 1 && desk.row?.h === 28 && desk.cats.every((c) => c.in), desk);

    const narrow = await at(640, 520);
    precondition('Connect apps is up at 640x520 with its categories and More', !!narrow && narrow.vw === 640 && narrow.vh === 520 && hasAll(narrow), narrow);
    check('at 640x520 every category and More lie inside the dialog', narrow.cats.every((c) => c.in), narrow.cats);
    check('at 640x520 the Connect apps body has no sideways scroll', !!narrow.scroll && narrow.scroll.sw <= narrow.scroll.cw, narrow.scroll);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
