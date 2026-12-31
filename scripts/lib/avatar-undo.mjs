// The avatar editor's Undo puts back the looks a pick or Reset replaced, and saves them the way a pick
// is saved. Before, a stray pick or Reset lost the old look for good. `id`/`name` is a made bot whose
// record the caller has set to an orange heart; `writes()` is every pref write the stand-in Barkpark
// took. Control: the editor opens with no Undo. Pick Star, then Red: Undo shows after the first pick.
// Undo twice: the rail tile is an orange heart again, saveLook wrote colour Orange then shape heart
// back, and Undo is gone. Reset (both looks cleared), then Command+Z inside the editor: the orange heart again.
// The last Undo goes away under the focus: the focus goes to the picked shape, not out of the editor.
import { refusedPick } from './switcher-previous.mjs';

const ORANGE = 'rgb(249, 103, 14)';

export async function avatarUndo(args) {
  const { check, precondition, ev, open, base, until, wait, click, writes, id, name, ada, stub } = args;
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

  await refusedPick(args, [{ id: ada, name: 'Ada', colour: 'Green' }, { id, name, colour: 'Blue' }], async (refuse) => {
    const editor = () => ev(() => {
      const ed = document.querySelector('.avatar-editor[role=dialog]');
      return {
        bot: document.querySelector('.bot-pill [role=heading]')?.textContent.trim(),
        colour: ed?.querySelector('.swatch[aria-pressed=true]')?.ariaLabel,
        undo: !!ed?.querySelector('[aria-label="Undo last avatar change"]'),
        focused: !!ed?.contains(document.activeElement),
        onShape: ed?.querySelector('.shape-btn[aria-pressed=true]') === document.activeElement,
      };
    });
    const start = writes().length, at = await face();
    precondition("Bea's avatar can be opened", !!at && !(await seen()).open, { at });
    await click(...at);
    await until(async () => (await editor()).focused, 3000, "Bea's editor");
    const blue = await editor();
    precondition('Bea is blue with no Undo before picking Red', blue.bot === name && blue.colour === 'Blue character color' && !blue.undo, blue);
    await ev(() => document.querySelector('.avatar-editor [aria-label="Red character color"]').click());
    await until(async () => (await editor()).undo && stub.prefs.get(key).colour === 'Red', 4000, 'Red saved for Bea with Undo');
    await refuse();
    await until(async () => (await editor()).focused, 3000, "focus back in Ada's editor");
    const green = await editor();
    precondition("Ada's green editor is open before Command Z", green.bot === 'Ada' && green.colour === 'Green character color' && green.focused, green);
    const free = await ev(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: true, bubbles: true, cancelable: true })));
    const after = await editor();
    precondition("still in Ada's editor before closing it", after.bot === 'Ada' && after.focused, after);
    await click(...(await face()));
    await until(async () => !(await seen()).open, 3000, 'the editor to close');
    const saves = writes().slice(start).filter((w) => [key, 'barkbot.bot.' + ada].includes(w.key));
    check("Ada has no Undo from Bea and Command Z saves nothing for Ada", green.onShape && !green.undo && free && after.colour === green.colour &&
      saves.length === 1 && saves[0].key === key && saves[0].body.field === 'colour' && saves[0].body.item === 'Red', { green, after, saves });
  });

  // Back on Bea's page. Her frame also shows Ada while loading, so wait for its replacement (rail-arrows.mjs).
  const rail = (focusTile = false) => ev(([bot, focusTile]) => {
    const tile = document.querySelector(`.rail-list [data-bot="${bot}"] .rail-tile`);
    if (focusTile) {
      window.__avatarUndoApp = document.querySelector('.app');
      tile?.focus();
    }
    return {
      bot: new URLSearchParams(location.search).get('bot'),
      header: document.querySelector('.bot-pill [role=heading]')?.textContent.trim(),
      open: !!document.querySelector('.avatar-editor[role=dialog]'),
      current: tile?.getAttribute('aria-current') === 'page',
      focused: !!tile && tile === document.activeElement,
      old: window.__avatarUndoApp?.isConnected,
    };
  }, [ada, focusTile]);
  const here = await rail(), avatar = await face();
  precondition('Bea is open with her editor closed', here.bot === id && here.header === name && !here.open && !!avatar, here);
  await click(...avatar);
  await until(() => ev(() => !!document.querySelector('.avatar-editor .shape-btn[aria-pressed=true]:focus')), 3000, "Bea's picked shape to have focus");
  try {
    const before = await rail(true);
    precondition("Ada's tile has focus with Bea's editor open", before.old && before.bot === id && before.header === name && before.open && !before.current && before.focused, before);
    await args.key('Enter');
    await until(async () => {
      const s = await rail();
      return s.old === false && s.bot === ada && s.header === 'Ada' && s.current;
    }, 15000, "Ada's own page");
    const there = await rail();
    check("Enter on Ada's tile closes Bea's editor and leaves focus on Ada's tile", !there.open && there.current && there.focused, { before, there });
  } finally {
    await ev(() => { delete window.__avatarUndoApp; });
  }
}
