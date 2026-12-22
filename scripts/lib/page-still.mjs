// Words for a screen reader alone (.sr-only) never make the page higher than what is seen on it. They were placed on the
// page itself, and those below the window's foot made it scroll: 1 px on the live page, 79 on a gate scene in a window 673
// high. Down with the focus on nothing then moved everything, and a press aimed while it moved missed (overlay-keys.mjs,
// now and then on a slow machine).
// The live page with forty messages and the oracle scene, in a common window, a phone's, one 300 high, a phone's with its
// keyboard up, and one as at 200 and 400% zoom: the page is as high as without those words; where that is the window's own
// height, Down, Page Down, End and the wheel over the page move nothing. Nothing is locked: what a small window needs to
// scroll for, it still can. Prompt is reached in every one: focused, it is whole in the window and takes a press.
// Control: the conversation itself still scrolls.
const VK = { ArrowDown: 40, PageDown: 34, End: 35 };
const SIZES = [[1040, 673, 'a common window'], [390, 673, 'a phone'], [1040, 300, '300 high'], [320, 673, '320 wide'], [390, 400, "a phone's keyboard up"], [640, 380, '200% zoom'], [320, 190, '400% zoom']];

export async function pageStill({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  // How much higher than the window the page is, as it stands and with those words taken away.
  const look = () => ev(() => {
    const over = () => document.scrollingElement.scrollHeight - innerHeight, words = [...document.querySelectorAll('.sr-only')], now = over();
    words.forEach((w) => w.style.setProperty('display', 'none', 'important'));
    const without = over();
    words.forEach((w) => w.style.removeProperty('display'));
    return { window: [innerWidth, innerHeight], over: now, without, words: words.length };
  });
  const y = () => ev(() => scrollY);
  stub.rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}, words enough to wrap the column at least once, so forty of them overflow it by far.` }));
  try {
    for (const [where, url] of [['the live page', '/'], ['the oracle scene', '/gate/oracle-turn-1040']]) {
      await size(1040, 673); await open(`${base}${url}`); await windowFocus(true);
      await until(() => ev((n) => document.querySelectorAll('.bubble').length >= n, url === '/' ? 40 : 2), 30000, 'the messages').catch(() => {});
      for (const [w, h, what] of SIZES) {
        await size(w, h); await until(() => ev((w, h) => innerWidth === w && innerHeight === h, w, h), 5000, 'the size').catch(() => {}); await wait(300);
        await ev(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
        const at = await look(), moved = [];
        precondition(`${where}, ${what}: words for a screen reader alone are on it, and nothing has the focus`, at.words > 2 && await ev(() => document.activeElement === document.body), at);
        if (at.without === 0) {
          for (const k of Object.keys(VK)) {
            for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: VK[k] });
            await wait(250); moved.push([k, await y()]);
          }
          await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: w - 40, y: Math.round(h / 2), deltaX: 0, deltaY: 300 }); await wait(250); moved.push(['wheel', await y()]);
        }
        const prompt = await ev(async () => {
          const p = document.querySelector('.convo .prompt'); p.focus(); await new Promise((r) => setTimeout(r, 200));
          const r = p.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return { has: document.activeElement === p, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), pressed: !!hit && (hit === p || p.contains(hit) || !!hit.closest('.composer')) };
        });
        const log = await ev(async () => { const t = document.querySelector('.transcript'), room = t.scrollHeight - t.clientHeight, frame = () => new Promise((r) => requestAnimationFrame(r)); t.scrollTop = 0; await frame(); const top = t.scrollTop; t.scrollTop = room; await frame(); return { room, went: Math.round(t.scrollTop - top) }; });
        check(`${where}, ${what} (${w} x ${h}): the words for a screen reader alone add nothing to the page's height, no key moves a page that fits, and Prompt is whole in the window (control: the conversation scrolls)`,
          at.over === at.without && moved.every(([, y]) => y === 0) && prompt.has && prompt.pressed && prompt.top >= 0 && prompt.bottom <= h && prompt.left >= 0 && prompt.right <= w && log.room > 0 && Math.abs(log.went - log.room) <= 1, { at, moved, prompt, log });
      }
    }
  } finally {
    await size(1042, 760);
    await ev(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
    stub.rows = [];
  }
}
