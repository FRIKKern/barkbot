// The avatar editor's Undo puts back the look the last pick or Reset replaced, and saves it as a pick
// is saved. Before, a stray click or Reset lost the old look. `id`/`name` is a made bot with no looks in
// its record (the editor opens on square and Gray); `writes()` is every pref write the stand-in took;
// `page` sends Command+Z. Control first: the editor opens with no Undo button. Then Star, then Red, then
// Undo twice: the face and the editor are back on the opening look and the stand-in took four looks
// writes, the last two Gray then square. Then Reset (hex and Blue) and Command+Z: the opening look again.
const looksOf = (w) => w.map((x) => `${x.body.field}=${x.body.item}`);

export async function avatarUndo({ check, precondition, ev, open, base, until, wait, click, page, writes, id, name }) {
  const key = `barkbot.bot.${id}`;
  const looksWrites = () => writes().filter((w) => w.key === key && w.method === 'PATCH' && w.body?.op === 'set' && ['shape', 'colour'].includes(w.body?.field));
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const look = () => ev(() => {
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    const on = (sel) => ed?.querySelector(`${sel}[aria-pressed=true]`)?.getAttribute('aria-label') ?? null;
    const a = document.querySelector('.who-face'); const p = a?.querySelector('svg.face-looks path'), s = a?.querySelector('span.face');
    return { open: !!ed, undo: !!ed?.querySelector('button[aria-label="Undo last look change"]'), shape: on('.shape-btn'), colour: on('.swatch'), fill: p ? getComputedStyle(p).fill : s ? getComputedStyle(s).backgroundColor : null };
  });
  const press = async (label) => { await ev((l) => { const b = document.querySelector(`.overlay[data-overlay='edit-avatar'] [aria-label="${l}"]`); b?.focus(); b?.click(); }, label); await wait(200); };
  const settle = async (n) => { await until(async () => looksWrites().length >= n, 5000, `${n} looks writes`).catch(() => {}); await wait(300); };

  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)) && !!(await face()), 15000, `${name}'s page`).catch(() => {});
  await wait(300);
  await click(...(await face())); await wait(300);
  const first = await look();
  const before = looksWrites().length;
  precondition(`${name}'s avatar editor is open on square and Gray`, first.open && first.shape === 'square character shape' && first.colour === 'Gray character color', first);
  check('control: the avatar editor opens with no Undo button', !first.undo, first);

  await press('star character shape');
  await press('Red character color');
  const picked = await look();
  await settle(before + 2);
  await press('Undo last look change');
  await press('Undo last look change');
  await settle(before + 4);
  const undone = await look(), made = looksOf(looksWrites().slice(before));
  check('pick Star then Red, Undo twice: the face and the editor are back on square and Gray, saved as Gray then square, and Undo is gone',
    picked.undo && picked.shape === 'star character shape' && picked.fill !== first.fill
      && undone.shape === first.shape && undone.colour === first.colour && undone.fill === first.fill && !undone.undo
      && JSON.stringify(made) === JSON.stringify(['shape=star', 'colour=Red', 'colour=Gray', 'shape=square']), { picked, undone, made });

  await press('Reset character to default');
  const reset = await look();
  await settle(before + 6);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
  await settle(before + 8);
  const back = await look(), all = looksOf(looksWrites().slice(before + 4));
  check('Command+Z after Reset brings back square and Gray and saves them',
    reset.shape === 'hex character shape' && reset.colour === 'Blue character color'
      && back.shape === first.shape && back.colour === first.colour && back.fill === first.fill
      && JSON.stringify(all) === JSON.stringify(['shape=hex', 'colour=Blue', 'shape=square', 'colour=Gray']), { reset, back, all });
  await click(...(await face())); await wait(300);
}
