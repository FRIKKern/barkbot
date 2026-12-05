// Unread below or Waiting below pressed from the keyboard scrolled the list, then unmounted with the
// tile in sight and its focus fell to the page. Now Enter on the pill puts the focus on that bot's
// .rail-tile (components/railEdges.tsx). Control: a pointer press scrolls the same way and leaves
// the focus off the tile. Run on the picking-a-bot stand-in (behaviour.mjs) with `load(true)` as for
// rail-unread-edge.mjs: twenty bots, the last one unread. The pill is focused as a Tab would reach it
// (the stand-in's key map has no Tab), then a real Enter key press activates it; the control's click
// is a pointer's (detail 1), dispatched on the pill.
export async function railEdgeFocus({ check, precondition, ev, until, wait, windowFocus, flip, page, key, load, last }) {
  const look = () => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
    const r = tile?.getBoundingClientRect();
    const on = document.activeElement;
    return { label: tile?.getAttribute('aria-label') ?? null, inside: !!r && !!l && r.top >= l.top - 0.5 && r.bottom <= l.bottom + 0.5,
      pills: [...document.querySelectorAll('.rail-edge')].map((p) => p.textContent), scroll: list?.scrollTop ?? null,
      focus: on === tile, active: on ? `${on.tagName.toLowerCase()}.${on.className}` : null };
  }, last.name);
  const raise = async () => {
    await load(true);
    await windowFocus(false);
    flip(last.session, 'working'); await wait(500);
    flip(last.session, 'idle');
    await until(async () => JSON.stringify((await look()).pills) === '["Unread below"]', 5000, 'Unread below').catch(() => {});
    await wait(300);
    return look();
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    const before = await raise();
    precondition(`twenty bots at 1040x720, ${last.name} the last, unread below the list's foot, Unread below shown`,
      /Unread activity/.test(before.label ?? '') && !before.inside && JSON.stringify(before.pills) === '["Unread below"]', before);
    await ev(() => document.querySelector('.rail-edge')?.focus());
    const ready = await look();
    precondition('the Unread below pill has the focus', /rail-edge/.test(ready.active ?? ''), ready);
    await key('Enter');
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    const keyed = await look();
    check(`20 bots with the last unread: Enter on Unread below brings ${last.name}'s tile into sight, the pill goes and the focus is that bot's .rail-tile`,
      keyed.inside && keyed.pills.length === 0 && keyed.focus, { ready, keyed });
    await windowFocus(true);

    // Control: the same, pressed with the pointer.
    const again = await raise();
    precondition('Unread below shown again on a fresh load', JSON.stringify(again.pills) === '["Unread below"]' && !again.inside, again);
    // A pointer's click (detail 1) dispatched on the pill: a real mouse press would give the headless
    // page window focus, clear the dot and take the pill away before the click lands.
    const at = await ev(() => { const p = document.querySelector('.rail-edge'); p?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); return !!p; });
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    const pointed = await look();
    check(`control: a pointer click on Unread below scrolls the same way (${last.name}'s tile in sight, same scroll, the pill goes) and puts no focus on the tile`,
      !!at && pointed.inside && pointed.pills.length === 0 && !pointed.focus && pointed.scroll === keyed.scroll, { keyed, pointed });
  } finally {
    await windowFocus(true);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
