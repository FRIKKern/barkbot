// In a narrow window Connect apps' category row wraps to a second line (styles/views.css .ca-cats), so
// every category and More stay inside the dialog and the view's page has no sideways scroll.
// Control: at the captured 1040 x 760 the row is one line, 28 tall, as in oracle-connect-apps.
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
      return { name: b.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    });
    return {
      view: v ? { left: Math.round(v.left), right: Math.round(v.right), top: Math.round(v.top), bottom: Math.round(v.bottom), width: Math.round(v.width) } : null,
      cats,
      inside: v ? cats.filter((c) => c.left >= v.left - 0.5 && c.right <= v.right + 0.5).length : 0,
      rowHeight: row ? Math.round(row.getBoundingClientRect().height) : null,
      lines: new Set(cats.map((c) => c.top)).size,
      sideways: scroll ? { scrollWidth: scroll.scrollWidth, clientWidth: scroll.clientWidth } : null,
    };
  });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});

  try {
    await size(1040, 760);
    await open(`${base}/gate/oracle-connect-apps`);
    await settle((l) => l.cats.length > 0, 'the Connect apps scene');
    const wide = await look();
    precondition('the Connect apps scene is up with its categories and More', wide.cats.length >= 8 && wide.cats.some((c) => c.name === 'More'), wide);
    check('control: at 1040 x 760 the category row is one line, 28 tall', wide.lines === 1 && wide.rowHeight === 28, wide);

    await size(640, 520);
    await settle((l) => l.view !== null && l.view.width <= 610, 'the dialog at 640');
    const narrow = await look();
    check('at 640 x 520 every category and More lie inside the dialog (the row wraps)', narrow.cats.length === wide.cats.length && narrow.inside === narrow.cats.length && narrow.lines > 1, narrow);
    check('at 640 x 520 the view\'s page has no sideways scroll', narrow.sideways !== null && narrow.sideways.scrollWidth <= narrow.sideways.clientWidth, narrow);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
