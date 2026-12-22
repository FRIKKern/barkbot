// The window itself never scrolls: only the lists in it do (base.css .app). The words for a screen reader alone (.sr-only)
// are placed on the page, and those below the window's foot made the page higher than it: 1 px on the live page, 79 on a
// gate scene in a window 673 high. Down with the focus on nothing then moved everything, and a press aimed while it moved
// missed (overlay-keys.mjs, now and then on a slow machine).
// On the live page with forty messages and on the scene, wide and at 390: the page is as high as the window, and Down,
// Page Down, End and the wheel over the panel leave it where it is. Control: the conversation itself still scrolls.
const VK = { ArrowDown: 40, PageDown: 34, End: 35 };

export async function pageStill({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const look = () => ev(() => { const d = document.scrollingElement; return { window: [innerWidth, innerHeight], over: d.scrollHeight - innerHeight, y: scrollY, said: document.querySelectorAll('.sr-only').length }; });
  stub.rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}, words enough to wrap the column at least once, so forty of them overflow it by far.` }));
  try {
    for (const [where, url] of [['the live page', '/'], ['the oracle scene', '/gate/oracle-turn-1040']]) {
      await size(1040, 673); await open(`${base}${url}`); await windowFocus(true);
      await until(() => ev((n) => document.querySelectorAll('.bubble').length >= n, url === '/' ? 40 : 2), 30000, 'the messages').catch(() => {});
      for (const [w, h] of [[1040, 673], [390, 673]]) {
        await size(w, h); await until(() => ev((w) => innerWidth === w, w), 5000, 'the size').catch(() => {}); await wait(300);
        await ev(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
        const at = await look(), moved = [];
        precondition(`${where} at ${w}: words for a screen reader alone are on it, and nothing has the focus`, at.said > 2 && await ev(() => document.activeElement === document.body), at);
        for (const k of Object.keys(VK)) {
          for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: VK[k] });
          await wait(400); moved.push([k, (await look()).y]);
        }
        await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: w - 60, y: 200, deltaX: 0, deltaY: 300 }); await wait(400); moved.push(['wheel', (await look()).y]);
        const log = await ev(async () => { const t = document.querySelector('.transcript'), room = t.scrollHeight - t.clientHeight; t.scrollTop = 0; await new Promise((r) => requestAnimationFrame(r)); const top = t.scrollTop; t.scrollTop = room; await new Promise((r) => requestAnimationFrame(r)); return { room, went: Math.round(t.scrollTop - top) }; });
        check(`${where} at ${w}: the page is as high as the window, and Down, Page Down, End and the wheel move nothing (control: the conversation scrolls)`, at.over === 0 && moved.every(([, y]) => y === 0) && log.room > 0 && Math.abs(log.went - log.room) <= 1, { at, moved, log });
      }
    }
  } finally {
    await size(1042, 760);
    await ev(() => scrollTo(0, 0));
    stub.rows = [];
  }
}
