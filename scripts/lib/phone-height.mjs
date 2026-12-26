// On a phone the app is as tall as the visible screen (styles/base.css .app: 100dvh, 100vh the
// fallback), the composer keeps the home bar's inset under it (styles/composer.css), and the viewport
// meta lets the page reach under the bars and the keyboard resize it (routes/__root.tsx).
// Emulation draws no browser toolbar, so dvh and vh measure the same here: the rule measures the
// composer and the app at 390x700, and also reads the rules that hold it on a real phone.
// Control: at 1040x760 the app is 760 tall as captured (oracle-turn-1040).
// The page is the oracle scene (/gate/oracle-turn-1040): the real Shell and composer.
// BARKBOT_SHOTS=<folder> also saves iphone-keyboard-played.png and -sideways.png: this browser with the part an iPhone would show, never an iPhone.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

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

    // An iPhone's keyboard, played by hand: the page keeps its 700, and of it 120 to 500 is seen (chat/above-keyboard.ts).
    const seen = () => ev(() => {
      const box = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.bottom)] : [null, null]; };
      const words = document.querySelector('.convo > .transcript');
      return { on: document.documentElement.hasAttribute('data-keyboard'), app: box('.app'), name: box('.convo-head > .bot-pill'), composer: box('main.convo > .composer-wrap .composer'),
        under: words ? Math.round(words.scrollHeight - words.clientHeight - words.scrollTop) : null, words: box('.convo > .transcript') };
    });
    const keyboard = (up, iphone, height = 380, top = 120) => ev((up, iphone, height, top) => {
      const view = window.visualViewport;
      if (iphone) { window.GestureEvent = class {}; Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 }); }
      document.querySelector('main.convo .prompt')?.focus();
      for (const [name, value] of [['height', height], ['pageTop', top], ['scale', 1]]) { if (up) Object.defineProperty(view, name, { configurable: true, value }); else delete view[name]; }
      view.dispatchEvent(new Event('resize'));
    }, up, iphone, height, top);
    const rest = await seen();
    await keyboard(true, false); await wait(200);
    const other = await seen();
    check('control: in another browser a part of the page out of sight changes nothing', !other.on && JSON.stringify(other) === JSON.stringify(rest), { rest, other });
    await keyboard(true, true); await wait(200);
    const over = await seen();
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'iphone-keyboard-played.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check("an iPhone's keyboard played by hand, 120 to 500 of the page in sight: the app is just that, the bot's name at its top and the message box at its foot",
      over.on && over.app[0] === 120 && over.app[1] === 500 && over.name[0] >= 120 && over.name[1] < over.composer[0] && over.composer[1] <= 500 && over.composer[1] >= 480, over);
    check('and the conversation ends right over the message box, as far down as before', over.words[1] <= over.composer[0] && Math.abs(over.under - rest.under) <= 2, { rest, over });
    await keyboard(false, true); await wait(200);
    const away = await seen();
    check('the keyboard gone, all is as it was', JSON.stringify(away) === JSON.stringify(rest), { rest, away });

    // Held sideways the keys leave less than the conversation's own air and the message box need: 60 to 230 of 390. Then with a long draft.
    await size(844, 390, true);
    await until(async () => (await look()).inner === 390, 3000, 'the phone on its side').catch(() => {});
    await wait(350);
    await keyboard(true, true, 170, 60); await wait(200);
    const side = await seen();
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, 'iphone-keyboard-played-sideways.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check('held sideways, 60 to 230 in sight: the message box has its 16 over the keys, and the conversation ends over it',
      side.on && side.app[0] === 60 && side.app[1] === 230 && side.composer[1] === 214 && side.name[1] < side.composer[0] && side.words[1] <= side.composer[0], side);
    await page.send('Input.insertText', { text: 'the boats lie still in the harbour and the garden by the old library is green '.repeat(6) }); await wait(200);
    const long = await seen();
    precondition('a draft of several lines makes the message box higher', long.composer[1] - long.composer[0] >= side.composer[1] - side.composer[0] + 40, { side, long });
    check('and with a draft of several lines its foot stands there still', long.composer[1] === 214, long);
    await ev(() => { const p = document.querySelector('main.convo .prompt'); p.replaceChildren(); p.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    await keyboard(false, true);

    const r = await rules();
    check('the app follows the visible screen: .app height is 100dvh', r.app.includes('100dvh'), r);
    check("the composer keeps the home bar's inset under it: .composer-wrap names env(safe-area-inset-bottom)", r.wrap, r);
    check('the viewport meta has viewport-fit=cover and interactive-widget=resizes-content', r.meta.includes('viewport-fit=cover') && r.meta.includes('interactive-widget=resizes-content'), r);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
