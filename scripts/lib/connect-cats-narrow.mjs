// In a 640 x 520 window Connect apps' category row (7 categories and More, about 780 wide) wraps to a
// second line, so every category lies inside the dialog and the view's page has no sideways scroll.
// Control: at the captured 1040 x 760 the row stays one line, 28 tall.
// The page is the oracle scene /gate/oracle-connect-apps.
export async function connectCatsNarrow({ check, precondition, ev, open, base, until, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const scroll = view?.querySelector('.view-scroll');
    const row = view?.querySelector('.ca-cats');
    const v = view?.getBoundingClientRect();
    const cats = [...(view?.querySelectorAll('.ca-cats .ca-cat') ?? [])].map((b) => {
      const r = b.getBoundingClientRect();
      return { name: b.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) };
    });
    return {
      view: v ? { left: Math.round(v.left), right: Math.round(v.right) } : null,
      cats,
      outside: v ? cats.filter((c) => c.left < v.left || c.right > v.right).map((c) => c.name) : null,
      lines: new Set(cats.map((c) => c.top)).size,
      rowHeight: row ? Math.round(row.getBoundingClientRect().height) : null,
      sideways: scroll ? scroll.scrollWidth - scroll.clientWidth : null,
    };
  });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});

  try {
    await size(1040, 760);
    await open(`${base}/gate/oracle-connect-apps`);
    await until(async () => (await look()).cats.length > 0, 15000, 'the Connect apps scene').catch(() => {});
    const wide = await look();
    precondition('the Connect apps scene is up with its 7 categories and More', wide.cats.length === 8 && wide.view !== null, wide);
    check('control: at 1040 x 760 the category row is one line, 28 tall', wide.lines === 1 && wide.rowHeight === 28, wide);

    await size(640, 520);
    await settle((l) => l.view && l.view.right <= 640, 'the dialog at 640');
    const narrow = await look();
    precondition('the dialog sits inside the 640 window', narrow.view !== null && narrow.view.left >= 0 && narrow.view.right <= 640, narrow);
    check('at 640 x 520 every category, Developer tools and More too, lies inside the dialog', narrow.cats.length === 8 && narrow.outside.length === 0, narrow);
    check('at 640 x 520 the view\'s page has no sideways scroll', narrow.sideways === 0, narrow);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
