// Words for a screen reader alone (.sr-only) never make the page higher or wider than what is seen on it. They were placed
// on the page itself, and those below the window's foot made it scroll: 2337 px with forty messages at 1040 x 673, and with
// nine bots or more by the tiles' own. Down with the focus on nothing then moved everything, and a press aimed while it
// moved missed (overlay-keys.mjs, now and then on a slow machine).
// The live page with forty messages, the oracle scene, and (`bots`) the live page with fourteen bots; in a common window, a
// phone's, one 300 and one 200 high, a phone's with its keyboard up, and one as at 200 and 400% zoom; the conversation and
// the bot list at their top and at their end: the page is as large as without those words, and each of them is in the page
// as seen or in a box that cuts what it holds. Where the page fits, Down, Page Down, End and the wheel move nothing.
// Nothing is locked: at 200 high the page has to scroll for the list's foot, and does. Prompt is reached in every one.
// Control: the conversation, or the bot list, itself still scrolls.
const VK = { ArrowDown: 40, PageDown: 34, End: 35 };
const SIZES = [[1040, 673, 'a common window'], [390, 673, 'a phone'], [1040, 300, '300 high'], [1040, 200, '200 high'], [320, 673, '320 wide'], [390, 400, "a phone's keyboard up"], [640, 380, '200% zoom'], [320, 190, '400% zoom']];

export async function pageStill({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, bots }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const held = bots ? '.rail-list' : '.transcript';
  // How much larger than the window the page is, down and across, as it stands and with those words taken away; and the
  // words that lie outside the page as seen with no box around them that cuts.
  const look = (end) => ev(async (held, end) => {
    const box = document.querySelector(held); box.scrollTop = end ? box.scrollHeight : 0; await new Promise((r) => requestAnimationFrame(r));
    const d = document.scrollingElement, over = () => [d.scrollHeight - innerHeight, d.scrollWidth - innerWidth], words = [...document.querySelectorAll('.sr-only')], now = over();
    words.forEach((w) => w.style.setProperty('display', 'none', 'important'));
    const without = over();
    words.forEach((w) => w.style.removeProperty('display'));
    const cut = (e) => {
      for (let p = e, up; p; p = up) {
        const at = getComputedStyle(p).position;
        if (at === 'fixed') return true;
        up = at === 'absolute' ? p.offsetParent : p.parentElement;
        if (!up || up === document.body) return false;
        if (getComputedStyle(up).overflowY !== 'visible') return true;
      }
      return false;
    };
    const loose = words.filter((w) => w.getClientRects().length && !cut(w)).map((w) => { const r = w.getBoundingClientRect(); return [`${w.parentElement.className} > ${w.className}`, Math.round(r.right + scrollX), Math.round(r.bottom + scrollY)]; }).filter(([, x, y]) => x < 0 || y < 0 || x > innerWidth + without[1] || y > innerHeight + without[0]);
    return { window: [innerWidth, innerHeight], over: now, without, words: words.length, loose: loose.slice(0, 5) };
  }, held, end);
  const y = () => ev(() => scrollY);
  const places = bots ? [['the live page with fourteen bots', () => bots(14), () => document.querySelectorAll('.rail-list .rail-tile').length >= 13]]
    : [['the live page', () => open(`${base}/`), () => document.querySelectorAll('.bubble').length >= 40], ['the oracle scene', () => open(`${base}/gate/oracle-turn-1040`), () => document.querySelectorAll('.bubble').length >= 2]];
  if (stub) stub.rows = Array.from({ length: 40 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}, words enough to wrap the column at least once, so forty of them overflow it by far.` }));
  try {
    for (const [where, go, there] of places) {
      await size(1040, 673); await go(); await windowFocus(true);
      await until(() => ev(there), 30000, 'the messages or the bots').catch(() => {});
      for (const [w, h, what] of SIZES) {
        await size(w, h); await until(() => ev((w, h) => innerWidth === w && innerHeight === h, w, h), 5000, 'the size').catch(() => {}); await wait(300);
        await ev(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
        const top = await look(false), at = await look(true), moved = [];
        precondition(`${where}, ${what}: words for a screen reader alone are on it, and nothing has the focus`, at.words > 2 && await ev(there) && await ev(() => document.activeElement === document.body), at);
        const fits = at.without[0] <= 0;
        for (const k of Object.keys(VK)) {
          for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: VK[k] });
          await wait(fits ? 250 : 500); moved.push([k, await y()]);
        }
        if (fits) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: w - 40, y: Math.round(h / 2), deltaX: 0, deltaY: 300 }); await wait(250); moved.push(['wheel', await y()]); }
        // A page that has to scroll goes to its end, and the list's foot is there.
        const foot = await ev(() => { const r = document.querySelector('button[aria-label="Open account menu"]')?.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.bottom)] : null; });
        const prompt = await ev(async () => {
          const p = document.querySelector('.convo .prompt'); p.focus(); await new Promise((r) => setTimeout(r, 200));
          const r = p.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return { has: document.activeElement === p, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), pressed: !!hit && (hit === p || p.contains(hit) || !!hit.closest('.composer')) };
        });
        const log = await ev(async (held) => { const t = document.querySelector(held), room = t.scrollHeight - t.clientHeight, frame = () => new Promise((r) => requestAnimationFrame(r)); t.scrollTop = 0; await frame(); const top = t.scrollTop; t.scrollTop = room; await frame(); return { room, went: Math.round(t.scrollTop - top) }; }, held);
        const same = [top, at].every((l) => l.over[0] === l.without[0] && l.over[1] === l.without[1] && l.over[1] <= 0 && l.loose.length === 0);
        check(`${where}, ${what} (${w} x ${h}): the words for a screen reader alone make the page no higher and no wider, ${h === 200 ? "it still scrolls to the bot list's foot" : 'no key moves a page that fits'}, and Prompt is whole in the window (control: the ${bots ? 'bot list' : 'conversation'} scrolls)`,
          same && (h === 200 ? !fits : true) && (fits ? moved.every(([, y]) => y === 0) : Math.abs(moved.at(-1)[1] - at.without[0]) <= 1 && !!foot && foot[1] <= h) && prompt.has && prompt.pressed && prompt.top >= 0 && prompt.bottom <= h && prompt.left >= 0 && prompt.right <= w && log.room > 0 && Math.abs(log.went - log.room) <= 1, { top, at, moved, foot, prompt, log });
      }
    }
  } finally {
    await ev(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
    await page.send('Emulation.clearDeviceMetricsOverride');
    if (stub) stub.rows = [];
  }
}
