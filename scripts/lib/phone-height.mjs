// The short landscape viewport with the keyboard up.
// On a phone the app is as tall as the visible screen (styles/base.css .app: 100dvh, 100vh the
// fallback), the composer keeps the home bar's inset under it (styles/composer.css), and the viewport
// meta lets the page reach under the bars and the keyboard resize it (routes/__root.tsx).
// Emulation draws no browser toolbar, so dvh and vh measure the same here: the rule measures the
// composer and the app at 390x700, and also reads the rules that hold it on a real phone.
// Control: at 1040x760 the app is 760 tall as captured (oracle-turn-1040).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell and composer.
export async function phoneHeight({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height, mobile) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 3 : 0, mobile });
  const look = () => ev(() => {
    const app = document.querySelector('.app')?.getBoundingClientRect();
    const box = document.querySelector('main.convo > .composer-wrap .composer')?.getBoundingClientRect();
    return { inner: innerHeight, app: app ? Math.round(app.height) : null, composer: box ? Math.round(box.bottom) : null };
  });
  const rules = () => ev(() => {
    const found = { app: [], wrap: [] };
    for (const sheet of document.styleSheets) {
      let list;
      try { list = sheet.cssRules; } catch { continue; }
      for (const r of list ?? []) {
        if (r.selectorText === '.app') found.app.push(r.style.height);
        if (r.selectorText === '.composer-wrap') found.wrap.push(r.cssText);
      }
    }
    const meta = document.querySelector('meta[name=viewport]')?.getAttribute('content') ?? '';
    return { app: found.app, wrap: found.wrap.some((t) => t.includes('safe-area-inset-bottom')), meta };
  });

  try {
    await size(1040, 760, false);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await look()).composer !== null, 15000, 'the oracle scene').catch(() => {});
    await wait(350);
    const desk = await look();
    precondition('the oracle scene is up at 1040x760 with the composer', desk.composer !== null && desk.app !== null, desk);
    check('control: at 1040x760 the app is 760 tall as captured and the composer is inside the window', desk.app === 760 && desk.inner === 760 && desk.composer <= 760, desk);

    await size(390, 700, true);
    await until(async () => (await look()).inner === 700, 3000, 'the phone size').catch(() => {});
    await wait(350);
    const phone = await look();
    check('at 390x700 with mobile emulation the .app height equals innerHeight', phone.app !== null && phone.app === phone.inner, phone);
    check("at 390x700 with mobile emulation the composer's bottom edge is inside innerHeight", phone.composer !== null && phone.composer > 0 && phone.composer <= phone.inner, phone);

    const r = await rules();
    check('the app follows the visible screen: .app height is 100dvh', r.app.includes('100dvh'), r);
    check("the composer keeps the home bar's inset under it: .composer-wrap names env(safe-area-inset-bottom)", r.wrap, r);
    check('the viewport meta has viewport-fit=cover and interactive-widget=resizes-content', r.meta.includes('viewport-fit=cover') && r.meta.includes('interactive-widget=resizes-content'), r);

    // The keyboard resizes the page. Keep the same short message while the phone turns.
    await ev(() => document.querySelector('main.convo .prompt').focus());
    await page.send('Input.insertText', { text: 'Hello' });
    const send = () => ev(() => {
      const button = document.querySelector('main.convo .composer [aria-label="Send message"]');
      if (!button) return null;
      const r = button.getBoundingClientRect(), app = document.querySelector('.app').getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { height: innerHeight, bottom: r.bottom, inApp: r.bottom <= app.bottom, hit: button.contains(hit) };
    });
    await until(async () => (await send())?.hit, 3000, 'Send before turning the phone');
    const before = await send();
    precondition('Send is within reach on the upright phone', before?.height === 700 && before.hit, before);
    await size(568, 144, true);
    await until(async () => (await send())?.height === 144, 3000, 'the space above the keyboard');
    await wait(350);
    const short = await send();
    check('with 144px above the keyboard Send stays in the app and a tap reaches it',
      short?.inApp && short.bottom <= short.height && short.hit, short);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
