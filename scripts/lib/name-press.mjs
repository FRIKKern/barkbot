// In a window under 792 the details panel is shut until somebody opens it. The page's first drawing takes every window for a
// wide one, and puts that right a moment later. What a person does in that moment goes by the window as it is: a press on
// the bot's name opens the panel, and never turns over the choice made for a wide window. The same for Rename on another
// bot, whose new page asks in that very moment, every time. (Escape and the panel's key go by the same, but are heard only
// once the page has put it right, so no early key is tried here.)
// The press is made as the name comes onto the page, in the same go, so no machine's pace decides it. (Before: nothing opened, and
// the panel was gone when the window was made wide again.) One press each: none is made twice to get through.
// The real Shell, drawn on the dev server's page by its own React. No server and no bot.
import { liveMessages } from './interactions.mjs';
// Trial, not for merge: the rule on the mended Shell.tsx, which is judged, and on main's own, ShellBefore.tsx, which is told of.
export async function namePress(all) {
  const { ev, open, base, page, wait, windowFocus } = all;
  await one({ ...all, shell: 'Shell' });
  await one({ ...all, shell: 'ShellBefore', precondition: (what, ok) => { if (!ok) console.log(`  = before: NOT MET ${what}`); }, check: (what, ok, l) => console.log(`  = before ${ok ? 'holds' : 'DOES NOT HOLD'}: ${what} ${JSON.stringify(l)}`) }).catch((e) => console.log(`  = before stopped: ${e.message.slice(0, 200)}`));
  // As box-and-jump did it, many times: was a press ever lost after the name had said the panel is closed?
  const word = liveMessages.toString(), at = '/src/components/Shell.tsx', late = [];
  for (const shell of ['ShellBefore', 'Shell']) {
    const live = new Function(`return (${rep1(word, at, `/src/components/${shell}.tsx`)})`)(), got = [];
    for (let k = 0; k < 24; k++) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 1, mobile: false }); await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
      await ev(() => { window.__said = null; window.addEventListener('mousedown', () => { window.__said ??= document.querySelector('.bot-pill')?.getAttribute('aria-expanded') ?? 'no name'; }, true); });
      await page.send('Emulation.setCPUThrottlingRate', { rate: [1, 4, 8][k % 3] });
      await live({ ev, wait }); const [x, y] = await ev(() => { const r = document.querySelector('.bot-pill').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
      await wait(1500); await page.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const r = await ev(() => ({ said: window.__said, open: document.querySelector('.app').hasAttribute('data-narrow-open') })); got.push(r); if (!r.open && r.said !== 'true') late.push([shell, k, r]);
    }
    console.log(`  = ${shell}: ${got.length} openings, ${got.filter((r) => !r.open).length} without a panel, ${got.filter((r) => r.said === 'true').length} pressed while the name still said open`);
  }
  await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
  all.check('no press is lost once the name has said the panel is closed, on main or here', late.length === 0, late);
}
const rep1 = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('liveMessages is not as it was'); return s.replace(a, b); };
async function one({ shell, check, precondition, ev, open, base, page, wait, windowFocus }) {
  const size = (width) => page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 0, mobile: false });
  const look = () => ev(() => {
    const el = document.querySelector('aside.details'), r = el.getBoundingClientRect(), name = document.querySelector('.bot-pill');
    return { shown: r.width > 0 && getComputedStyle(el).visibility === 'visible', wide: Math.round(r.width), says: name.getAttribute('aria-expanded'), focus: document.activeElement?.className ?? null, first: window.__first };
  });
  const draw = async (width, act) => {
    await size(width); await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await ev(async ({ act, shell }) => {
      const [src, { Shell }, { oracle }, { askRename }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import(`/src/components/${shell}.tsx`), await import('/src/gate/scenes/oracle.ts'), await import('/src/components/renameAsk.ts')];
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client');
      document.body.innerHTML = '<div id="live"></div>'; window.__first = null;
      const seen = new MutationObserver(() => {
        const name = document.querySelector('#live .bot-pill'); if (!name) return;
        seen.disconnect(); window.__first = name.getAttribute('aria-expanded');
        if (act === 'press') name.click();
      });
      seen.observe(document.getElementById('live'), { subtree: true, childList: true });
      if (act === 'Rename') askRename(oracle.active ?? oracle.bots.find((b) => b.name === 'Oracle').id, window);
      createRoot(document.getElementById('live')).render(jsxDEV(Shell, { scene: oracle }));
    }, { act, shell });
    await wait(700);
    return look();
  };
  try {
    const idle = await draw(390, 'nothing');
    precondition('at 390 the panel is shut and the name says so', !idle.shown && idle.says === 'false', idle);
    const pressed = await draw(390, 'press'); await size(1042); await wait(500); const wider = await look();
    check('at 390 one press on the bot\'s name as the page is drawn opens the panel', pressed.shown && pressed.wide === 390 && pressed.says === 'true', pressed);
    check('and it leaves the wide window\'s choice alone: made 1042 wide, the panel stands there', wider.shown && wider.wide === 320 && wider.says === 'true', wider);
    check('Rename on another bot, at 390: its page opens the panel with the focus in Bot name', ...(await draw(390, 'Rename').then((l) => [l.shown && /who-name/.test(l.focus), l])));
    const wide = await draw(1042, 'press');
    check('control: at 1042 the same early press shuts the panel, as the name does there', !wide.shown && wide.says === 'false', wide);
  } finally { await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {}); await open(`${base}/gate/oracle-turn-1040`).catch(() => {}); }
}
