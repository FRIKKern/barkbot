// The avatar editor's Undo puts back the look a pick or Reset replaced, and saves it as a pick is
// saved. Before, a stray click or Reset lost the old look for good. `id`/`name` is a made bot whose
// record the caller set to heart and Green; `writes()` is every pref write the stand-in Barkpark took.
// Control first: with no pick yet the editor shows no Undo. Then star and Red, Undo twice: the rail
// face is a green heart again and the two Undos wrote Green and heart back. Then Reset (hex, Blue)
// and Command+Z with the focus in the editor: one step brings heart and Green back together.
const GREEN = 'rgb(20, 195, 112)';
const RED = 'rgb(252, 44, 62)';

export async function avatarUndo({ check, precondition, ev, open, base, until, wait, click, page, writes, id, name }) {
  const key = `barkbot.bot.${id}`;
  const saved = (from) => writes().slice(from).filter((w) => w.key === key && w.method === 'PATCH' && w.body?.op === 'set' && ['shape', 'colour'].includes(w.body?.field)).map((w) => `${w.body.field} ${w.body.item}`);
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const look = () => ev((n) => {
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n);
    const svg = tile?.querySelector('svg.face-looks');
    return {
      open: !!ed,
      undo: !!ed?.querySelector('[aria-label="Undo the last avatar change"]'),
      rail: svg ? `${svg.getAttribute('data-shape')} ${getComputedStyle(svg.querySelector('path')).fill}` : null,
    };
  }, name);
  const press = (label) => ev((l) => document.querySelector(`.overlay[data-overlay='edit-avatar'] [aria-label="${l}"]`)?.click(), label);
  const settle = async (from, n) => { await until(async () => saved(from).length >= n, 5000, 'the saves').catch(() => {}); await wait(300); };

  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)) && !!(await face()), 15000, `${name}'s page`).catch(() => {});
  await wait(300);
  await click(...(await face())); await wait(300);
  const start = await look();
  precondition(`${name}'s avatar editor is open and the rail face is a green heart`, start.open && start.rail === `heart ${GREEN}`, start);
  check('control: before any pick the avatar editor shows no Undo', !start.undo, start);

  let from = writes().length;
  await press('star character shape'); await wait(100);
  await press('Red character color');
  await settle(from, 2);
  const picked = await look();
  precondition('picking star then Red saves both and the rail face is a red star, with Undo shown', picked.undo && picked.rail === `star ${RED}` && saved(from).join() === 'shape star,colour Red', { picked, saved: saved(from) });

  from = writes().length;
  await press('Undo the last avatar change'); await wait(100);
  await press('Undo the last avatar change');
  await settle(from, 2);
  const undone = await look();
  check('Undo twice: the rail face is a green heart again, saveLook wrote Green then heart, and Undo is gone', undone.open && !undone.undo && undone.rail === `heart ${GREEN}` && saved(from).join() === 'colour Green,shape heart', { undone, saved: saved(from) });

  from = writes().length;
  await press('Reset character to default');
  await settle(from, 2);
  const reset = await look();
  precondition('Reset makes the face a blue hex and saves both', reset.rail === `hex rgb(24, 132, 252)` && reset.undo, { reset, saved: saved(from) });

  from = writes().length;
  await ev(() => document.querySelector(".overlay[data-overlay='edit-avatar'] .shape-btn[aria-pressed=true]")?.focus());
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 4 });
  await settle(from, 2);
  const back = await look();
  check('Command+Z after Reset brings the look before Reset back in one step and saves it', back.open && back.rail === `heart ${GREEN}` && saved(from).sort().join() === 'colour Green,shape heart' && !back.undo, { back, saved: saved(from) });
  await click(...(await face())); await wait(300);
}
