// The avatar editor's Undo puts back the looks a pick or Reset replaced, and saves them the way a pick
// is saved. Before, a stray pick or Reset lost the old look for good. `id`/`name` is a made bot whose
// record the caller has set to an orange heart; `writes()` is every pref write the stand-in Barkpark
// took. Control: the editor opens with no Undo. Pick Star, then Red: Undo shows after the first pick.
// Undo twice: the rail tile is an orange heart again, saveLook wrote colour Orange then shape heart
// back, and Undo is gone. Reset (both looks cleared), then Command+Z inside the editor: the orange heart again.
// The last Undo goes away under the focus: the focus goes to the picked shape, not out of the editor.
const ORANGE = 'rgb(249, 103, 14)';

export async function avatarUndo({ check, precondition, ev, open, base, until, wait, click, writes, id, name }) {
  const key = `barkbot.bot.${id}`;
  const looksWrites = () => writes().filter((w) => w.key === key && w.method === 'PATCH' && w.body?.op === 'set' && ['shape', 'colour'].includes(w.body?.field)).map((w) => `${w.body.field} ${w.body.item}`);
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const seen = () => ev((n) => {
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    const tile = [...document.querySelectorAll('.rail .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n);
    const svg = tile?.querySelector('svg.face-looks'), path = svg?.querySelector('path');
    return { open: !!ed, undo: !!ed?.querySelector('[aria-label="Undo last avatar change"]'), shape: svg?.getAttribute('data-shape') ?? null, fill: path ? getComputedStyle(path).fill : null };
  }, name);
  const press = async (label) => { await ev((l) => document.querySelector(`.overlay[data-overlay='edit-avatar'] [aria-label="${l}"]`)?.click(), label); await wait(300); };
  const settle = async (n) => { await until(() => looksWrites().length >= n, 5000, 'the looks saves').catch(() => {}); await wait(300); };

  await open(`${base}/?bot=${id}`);
  await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)) && !!(await face()), 15000, `${name}'s page`).catch(() => {});
  await wait(300);
  await click(...(await face())); await wait(300);
  const opened = await seen();
  const w0 = looksWrites().length;
  precondition(`${name}'s editor is open on an orange heart`, opened.open && opened.shape === 'heart' && opened.fill === ORANGE, opened);
  check('control: the avatar editor opens with no Undo', !opened.undo, opened);

  await press('star character shape');
  const one = await seen();
  await press('Red character color');
  await settle(w0 + 2);
  check('the first pick shows Undo beside Reset', one.undo && one.shape === 'star', one);

  const focus = () => ev(() => { const a = document.activeElement; return `${a?.getAttribute('aria-label') ?? a?.tagName} ${a?.getAttribute('aria-pressed')}`; });
  await press('Undo last avatar change');
  await ev(() => document.querySelector(".overlay[data-overlay='edit-avatar'] [aria-label='Undo last avatar change']")?.focus());
  const onUndo = await focus();
  await press('Undo last avatar change');
  const after = await focus();
  check('the last Undo, pressed with the focus on it, leaves the focus on the picked shape as Undo goes away (control: Undo had it)',
    onUndo === 'Undo last avatar change null' && after === 'heart character shape true', { onUndo, after });
  await settle(w0 + 4);
  const back = await seen();
  const made = looksWrites().slice(w0);
  check('pick Star then Red, Undo twice: the rail face is an orange heart again, saveLook wrote both back, and Undo is gone', back.shape === 'heart' && back.fill === ORANGE && !back.undo && JSON.stringify(made) === JSON.stringify(['shape star', 'colour Red', 'colour Orange', 'shape heart']), { back, made });

  const w1 = looksWrites().length;
  await press('Reset character to default');
  await settle(w1 + 2);
  const reset = await seen();
  await ev(() => document.querySelector(".overlay[data-overlay='edit-avatar'] [aria-label='Reset character to default']")?.focus());
  await ev(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: true, bubbles: true, cancelable: true })));
  await settle(w1 + 4);
  const undone = await seen();
  const made2 = looksWrites().slice(w1);
  check('Command+Z after Reset brings the orange heart back in one step and saves it', reset.shape === null && undone.shape === 'heart' && undone.fill === ORANGE && !undone.undo && JSON.stringify(made2.slice(0, 2).sort()) === JSON.stringify(['colour ', 'shape ']) && JSON.stringify(made2.slice(2).sort()) === JSON.stringify(['colour Orange', 'shape heart']), { reset, undone, made: made2 });
  await click(...(await face())); await wait(300);
}
