// In a window too narrow for Connect apps' category row (7 categories and More, about 780 wide) the
// row wraps below (styles/views.css .ca-cats), so every category stays inside the dialog and the
// view's page does not scroll sideways; the app grid's columns shrink too (.ca-grid minmax(0, 1fr)). Control: at 1040 x 760 the row is one line, 28 tall, as
// captured. The page is the oracle scene /gate/oracle-connect-apps.
const SEL = '[role=dialog][aria-label="Connect apps"]';

export async function connectCatsNarrow({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev((s) => {
    const d = document.querySelector(s);
    const row = d?.querySelector('.ca-cats');
    if (!d || !row) return null;
    const dr = d.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    const scroll = d.querySelector('.view-scroll');
    const cats = [...row.querySelectorAll('.ca-cat')].map((c) => {
      const r = c.getBoundingClientRect();
      return { text: c.textContent.trim(), l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), inside: r.left >= dr.left - 0.5 && r.right <= dr.right + 0.5 };
    });
    return {
      vw: innerWidth, vh: innerHeight,
      dialog: { l: Math.round(dr.left), r: Math.round(dr.right) },
      rowH: Math.round(rr.height), lines: new Set(cats.map((c) => c.t)).size,
      cats,
      scrollW: scroll ? scroll.scrollWidth : null, clientW: scroll ? scroll.clientWidth : null,
      // What runs past the page's right edge, so a failure names it.
      wide: scroll ? [...scroll.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > scroll.getBoundingClientRect().right + 0.5)
        .slice(0, 5).map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${Math.round(e.getBoundingClientRect().right)}`) : [],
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
    precondition('Connect apps is up at 1040x760 with its categories', !!desk && desk.cats.length >= 8, desk);
    check('control: at 1040x760 the category row is one line, 28 tall', desk.lines === 1 && desk.rowH === 28, desk);

    const narrow = await at(640, 520);
    precondition('Connect apps is up at 640x520 with its categories', !!narrow && narrow.vw === 640 && narrow.cats.length >= 8, narrow);
    check('at 640x520 every category, Developer tools and More too, lies inside the dialog', narrow.cats.every((c) => c.inside), narrow.cats);
    check('at 640x520 the category row wraps to more than one line', narrow.lines > 1, narrow);
    check('at 640x520 the Connect apps page has no sideways scroll', narrow.scrollW !== null && narrow.scrollW <= narrow.clientW, narrow);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
