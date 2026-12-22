// Page Up and Page Down move a screenful through the open Language list (Pickers.tsx's listbox).
// Before this, the host knew only the arrows, Home, End and typeahead: Page Down scrolled the list
// and the focus stayed behind. The page is the oracle scene (/gate/oracle-turn-1040), the list
// opened from its row by a real click and walked by real keys.
const VOICE = 'button[data-picker="voice-picker"]';
const LANGUAGE = '.voice-dialog [role=combobox][aria-label="Language"]';

export async function languagePage({ check, precondition, ev, open, base, click, wait, until, windowFocus, page }) {
  const press = async (k, code) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code });
    await wait(150);
  };
  // Which option has the focus (its index and label), and whether it lies inside the list's view.
  const focused = () => ev(() => {
    const opts = [...document.querySelectorAll('.overlay [role=option]')];
    const at = opts.indexOf(document.activeElement);
    const box = document.querySelector('.overlay .picker-scroll')?.getBoundingClientRect();
    const r = at >= 0 ? opts[at].getBoundingClientRect() : null;
    return {
      at,
      count: opts.length,
      label: at >= 0 ? opts[at].textContent.trim() : null,
      inView: !!(box && r && r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5),
    };
  });

  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(async () => (await ev((s) => !!document.querySelector(s), VOICE)), 15000, 'the oracle scene').catch(() => {});
  // The Voice row's window, then Language in it.
  for (const row of [VOICE, LANGUAGE]) {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, row);
    if (at) await click(...at);
    await wait(250);
  }
  const opened = await focused();
  precondition('the Language list opens with the focus on Auto-detect, its first row, among more than 8', opened.at === 0 && opened.label === 'Auto-detect' && opened.count > 8, opened);

  await press('ArrowDown', 40);
  const down = await focused();
  await press('ArrowUp', 38);
  const up = await focused();
  await press('PageDown', 34);
  const pageDown = await focused();
  await press('PageUp', 33);
  const pageUp = await focused();
  await press('Escape', 27); // the list
  await press('Escape', 27); // the Voice window it is in
  const r = { opened, down, up, pageDown, pageUp };
  check('with the Language list open on Auto-detect, Page Down focuses a language at least 8 rows down and in view, and Page Up brings the focus back to Auto-detect (control: Down moves one row, Up back)',
    down.at === 1 && up.at === 0 && pageDown.at >= 8 && pageDown.inView && pageUp.at === 0 && pageUp.label === 'Auto-detect', r);
}
