// The avatar editor's Undo puts the bot's previous look back and saves it. Before, a stray pick or
// Reset lost the old look: the editor had no Undo and Command+Z did nothing. `id`/`name` is a made
// bot whose record the caller has set to a green heart; `writes()` is every pref write the stand-in
// Barkpark took; `prefs(key)` reads its record. Control: the editor opens with no Undo. Pick Star,
// then Red: Undo shows after the first pick; two Undos write colour Green, then shape heart, the
// rail tile is a green heart again and Undo is gone. Reset (hex, Blue), then Command+Z with the
// focus in the editor writes heart and Green back in one step.
const GREEN = 'rgb(20, 195, 112)';

export async function avatarUndo({ check, precondition, ev, open, base, until, wait, click, page, writes, prefs, id, name }) {
  const key = `barkbot.bot.${id}`;
  const looksWrites = () => writes().filter((w) => w.key === key && w.method === 'PATCH' && w.body?.op === 'set' && ['shape', 'colour'].includes(w.body?.field)).map((w) => `${w.body.field} ${w.body.item}`);
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const seen = () => ev((n) => {
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    const tile = [...document.querySelectorAll('.rail .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n);
    const svg = tile?.querySelector('svg.face-looks'), path = svg?.querySelector('path');
    return {
      open: !!ed,
      undo: !!ed?.querySelector('[aria-label="Undo last look change"]'),
      tile: svg ? { shape: svg.getAttribute('data-shape'), fill: path ? getComputedStyle(path).fill : null } : null,
    };
  }, name);
  const press = async (label) => { await ev((l) => document.querySelector(`.overlay[data-overlay='edit-avatar'] [aria-label="${l}"]`)?.click(), label); await wait(300); };
  const settle = async (n) => { await until(async () => looksWrites().length >= n, 5000, 'the look saves').catch(() => {}); await wait(300); };
  const heart = (s) => s.tile?.shape === 'heart' && s.tile.fill === GREEN;

  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)) && !!(await face()), 15000, `${name}'s page`).catch(() => {});
  await wait(300);
  await click(...(await face()));
  await wait(300);
  const opened = await seen();
  const w0 = looksWrites().length;
  precondition(`${name}'s editor is open on a green heart`, opened.open && heart(opened), opened);
  check('control: the avatar editor opens with no Undo', !opened.undo, opened);

  await press('star character shape');
  const afterStar = await seen();
  await press('Red character color');
  await settle(w0 + 2);
  await press('Undo last look change');
  await press('Undo last look change');
  await settle(w0 + 4);
  const undone = await seen();
  const made = looksWrites().slice(w0);
  const rec = prefs(key);
  check('pick Star then Red, Undo twice: Undo showed after the first pick, the rail face is a green heart again, saveLook wrote both back and Undo is gone',
    afterStar.undo && heart(undone) && !undone.undo && JSON.stringify(made) === JSON.stringify(['shape star', 'colour Red', 'colour Green', 'shape heart']) && rec?.shape === 'heart' && rec?.colour === 'Green',
    { afterStar, undone, made, rec });

  await press('Reset character to default');
  await settle(w0 + 6);
  const wasReset = await seen();
  await ev(() => document.querySelector(".overlay[data-overlay='edit-avatar'] [aria-label='Reset character to default']")?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
  await wait(300);
  await settle(w0 + 8);
  const back = await seen();
  const all = looksWrites().slice(w0 + 4);
  check('Command+Z after Reset brings the look before Reset back in one step and saves it',
    wasReset.tile?.shape === 'hex' && wasReset.undo && heart(back) && !back.undo && JSON.stringify(all) === JSON.stringify(['shape hex', 'colour Blue', 'shape heart', 'colour Green']) && prefs(key)?.shape === 'heart' && prefs(key)?.colour === 'Green',
    { wasReset, back, all });
  await click(...(await face()));
  await wait(300);
}
