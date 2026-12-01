// On a phone the app is as tall as the visible screen: .app sizes by 100dvh (100vh before it, the
// fallback), the composer keeps env(safe-area-inset-bottom) under it, and the viewport meta says
// viewport-fit=cover and interactive-widget=resizes-content (styles/base.css, styles/composer.css,
// routes/__root.tsx). 100vh alone is the height with the toolbars hidden, so the composer started
// under the browser's bottom bar. Headless Chrome draws no toolbar, so dvh and vh read alike here:
// the stylesheet's own rules and the meta are read too, and those are what fail on the old code.
// Control: at 1040 x 760 without mobile emulation the app is 760 tall, as captured.
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell with its composer.
export async function phoneHeight({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height, mobile) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile });
  const look = () => ev(() => {
    const app = document.querySelector('.app');
    const comp = document.querySelector('.convo > .composer-wrap .composer') || document.querySelector('.composer');
    // The last top-level rule for a selector, through @import (not inside @media: print has its own .app).
    const rule = (sel) => {
      let found = null;
      const walk = (sheet) => {
        let rules; try { rules = sheet.cssRules; } catch { return; }
        for (const r of rules) {
          if (r instanceof CSSImportRule && r.styleSheet) walk(r.styleSheet);
          else if (r instanceof CSSStyleRule && r.selectorText === sel) found = r;
        }
      };
      for (const s of document.styleSheets) walk(s);
      return found;
    };
    const a = app?.getBoundingClientRect();
    const c = comp?.getBoundingClientRect();
    return {
      inner: innerHeight,
      app: a ? Math.round(a.height * 10) / 10 : null,
      composerBottom: c ? Math.round(c.bottom * 10) / 10 : null,
      meta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null,
      appHeight: rule('.app')?.style.getPropertyValue('height') ?? null,
      wrapBottom: rule('.composer-wrap')?.style.getPropertyValue('padding-bottom') ?? null,
    };
  });

  try {
    await size(1040, 760, false);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).composerBottom !== null, 15000, 'the oracle scene').catch(() => {});
    const desk = await look();
    precondition('the oracle scene is up at 1040 x 760 with its composer', desk.composerBottom !== null && desk.app !== null, desk);
    check('control: at 1040 x 760 the app is 760 tall, as captured, and the composer is on screen', desk.app === 760 && desk.inner === 760 && desk.composerBottom <= 760, desk);

    await size(390, 700, true);
    await wait(400);
    const phone = await look();
    precondition('the composer is drawn at 390 x 700 with mobile emulation', phone.composerBottom !== null && phone.app !== null, phone);
    check('at 390 x 700 (mobile) the app is as tall as innerHeight and the composer\'s bottom edge is inside it', Math.abs(phone.app - phone.inner) <= 1 && phone.composerBottom <= phone.inner + 0.5, phone);
    check('the .app rule sizes by the visible viewport: height 100dvh, after its 100vh fallback', phone.appHeight === '100dvh', phone);
    check('the composer keeps the home bar\'s inset under it: its bottom padding adds env(safe-area-inset-bottom)', typeof phone.wrapBottom === 'string' && phone.wrapBottom.includes('env(safe-area-inset-bottom'), phone);
    const meta = (phone.meta || '').split(',').map((s) => s.trim());
    check('the viewport meta asks for viewport-fit=cover and interactive-widget=resizes-content', meta.includes('viewport-fit=cover') && meta.includes('interactive-widget=resizes-content'), phone);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
