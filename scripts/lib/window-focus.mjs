// What the other rules rest on when they take the window's focus away and give it back (lib/page-focus.mjs): after a
// real press, which leaves a headless page a focus of its own, hasFocus() still turns false, with one blur; it holds
// through another press, a load and a reload; and given back it is the browser's real focus again, with one focus
// event, the keyboard and :focus-visible with it.
export async function windowFocusHolds({ check, precondition, ev, open, reload, base, click, page, windowFocus }) {
  const url = `${base}/gate/oracle-turn-1040`;
  const count = () => ev(() => { window.__turns = []; for (const type of ['blur', 'focus']) window.addEventListener(type, (e) => e.target === window && window.__turns.push(type)); });
  const now = () => ev(() => ({ focus: document.hasFocus(), turns: window.__turns ?? null, own: Object.hasOwn(document, 'hasFocus') }));
  try {
    await open(url); await windowFocus(true);
    await click(400, 300); await count();
    const had = await now();
    precondition('the page has the focus after a press on the transcript', had.focus && !had.own && had.turns.length === 0, had);
    await windowFocus(false); const lost = await now();
    await windowFocus(false); await click(400, 300); const pressed = await now();
    check('The window without the focus says so after a real press, with one blur, and says so still after another press', !lost.focus && lost.turns.join() === 'blur' && !pressed.focus && pressed.turns.join() === 'blur', { had, lost, pressed });
    await open(url); const loaded = await now();
    await reload(); const reloaded = await now();
    check('It says so still after a load and a reload', !loaded.focus && !reloaded.focus, { loaded, reloaded });
    await count(); await windowFocus(true); const got = await now();
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const ring = await ev(() => !!document.querySelector(':focus-visible'));
    await open(url); const later = await now();
    check('Given back it is the browser\'s own focus, with one focus event: Tab reaches a control, and a load keeps it', got.focus && !got.own && got.turns.join() === 'focus' && ring && later.focus && !later.own, { got, ring, later });
  } finally {
    await windowFocus(true);
    await ev(() => document.activeElement?.blur()).catch(() => {});
  }
}
