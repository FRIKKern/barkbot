// A shape or colour picked in the avatar editor is saved to the bot and kept after a reload. Before,
// the editor opened on square and Gray whatever the bot was, and a pick wrote nothing. `id`/`name`
// is a made bot with no looks in its record; `writes()` is every pref write the stand-in Barkpark
// took. Control first: opening the editor and closing it again writes nothing. Then a press on Blue
// writes one PATCH set colour Blue on that bot's record, the avatar turns Blue at once, and a
// reload opens the editor on Blue. The avatar's colour is its face's (svg.face-looks or span.face),
// never the pencil icon's path beside it.
// Last, with `stub` (the stand-in Barkpark) failing the bot's writes: a pick of Red whose save fails
// stays on the face (Barkpark may hold it), the editor's line says it may not have been saved and to
// reload to see what was kept, with Try again; with the writes working again, Try again saves Red,
// takes the line away and gives the focus to the pressed shape (chat/look-again.ts). Before, the face
// went back to Blue and the line said "The new look was not saved, so the old one is back", with no
// next step.
// The five pale colours are then picked in light, each a save: they have the edge they have in Create new Bot (new-bot-layout.mjs), and Red comes back.
import { PALE, allRead, edgesOff, faint, looksSeen } from './new-bot-layout.mjs';

const BLUE = 'rgb(24, 132, 252)';

export async function avatarSave({ check, precondition, ev, open, base, until, wait, click, writes, id, name, stub }) {
  const key = `barkbot.bot.${id}`;
  const looksWrites = () => writes().filter((w) => w.key === key && w.method === 'PATCH' && w.body?.op === 'set' && ['shape', 'colour'].includes(w.body?.field));
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const editor = () => ev(() => {
    const ed = document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]");
    const on = (sel) => ed?.querySelector(`${sel}[aria-pressed=true]`)?.getAttribute('aria-label') ?? null;
    return { open: !!ed, colour: on('.swatch'), shape: on('.shape-btn') };
  });
  const avatarFill = () => ev(() => { const a = document.querySelector('.who-face'); const p = a?.querySelector('svg.face-looks path'), s = a?.querySelector('span.face'); return p ? getComputedStyle(p).fill : s ? getComputedStyle(s).backgroundColor : null; });
  const load = async () => {
    await open(`${base}/?bot=${id}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)) && !!(await face()), 15000, `${name}'s page`).catch(() => {});
    await wait(300);
  };
  const toggle = async () => { await click(...(await face())); await wait(300); };

  await load();
  const before = looksWrites().length;
  precondition(`${name}'s page is open with the avatar, and the editor is closed`, !!(await face()) && !(await editor()).open, await editor());
  await toggle();
  const opened = await editor();
  await toggle();
  const closed = await editor();
  check('control: opening the avatar editor and closing it again writes nothing', opened.open && !closed.open && looksWrites().length === before, { opened, closed, writes: looksWrites().slice(before) });

  await toggle();
  await ev(() => document.querySelector('[aria-label="Blue character color"]')?.click());
  const now = await avatarFill();
  await until(async () => looksWrites().length > before, 5000, 'the colour save').catch(() => {});
  await wait(300);
  const made = looksWrites().slice(before);
  check('picking Blue writes one PATCH set colour Blue on the bot and turns its avatar Blue at once', made.length === 1 && made[0].body.field === 'colour' && made[0].body.item === 'Blue' && now === BLUE, { made, now });

  await load();
  await toggle();
  const reloaded = await editor();
  check('a reload opens the editor on Blue', reloaded.open && reloaded.colour === 'Blue character color' && (await avatarFill()) === BLUE, reloaded);
  if (!stub) return void (await toggle());

  const line = () => ev(() => { const p = document.querySelector('.avatar-editor .avatar-failed'); return p ? { text: p.firstChild?.textContent ?? '', again: !!p.querySelector('button.look-again'), busy: p.querySelector('button.look-again')?.getAttribute('aria-disabled') ?? null } : null; });
  precondition('control: before a save fails the editor shows no failure line', (await line()) === null, await line());
  const failFrom = writes().length;
  stub.fail.set(`PATCH ${key}`, 500);
  await ev(() => document.querySelector('[aria-label="Red character color"]')?.click());
  await until(() => writes().slice(failFrom).some((w) => w.key === key && w.failed), 5000, 'the failed colour save').catch(() => {});
  await wait(400);
  const failed = { editor: await editor(), fill: await avatarFill(), line: await line() };
  check("a pick of Red whose save fails stays on the face and the editor says '“Red…” may not have been saved; reload to see what was kept' with Try again",
    failed.editor.colour === 'Red character color' && failed.fill !== BLUE && /^“Red( \w+)?” may not have been saved; reload to see what was kept: /.test(failed.line?.text ?? '') && failed.line?.again === true, failed);
  stub.fail.delete(`PATCH ${key}`);
  await ev(() => { const b = document.querySelector('.avatar-editor .avatar-failed button.look-again'); b?.focus(); b?.click(); });
  await until(() => stub.prefs.get(key)?.colour === 'Red', 5000, 'the Try again save').catch(() => {});
  await wait(400);
  const again = { line: await line(), kept: stub.prefs.get(key)?.colour ?? null, focus: await ev(() => document.activeElement?.matches('.avatar-editor .shape-btn[aria-pressed=true]') ?? false) };
  check('Try again saves Red, takes the line away and gives the focus to the pressed shape', again.line === null && again.kept === 'Red' && again.focus, again);

  const till = looksWrites().length;
  const light = await looksSeen(ev, '.avatar-editor', 'light', PALE);
  // Red is the last of the six: once it is written no save of these picks is still on its way.
  const last = () => looksWrites().slice(till).at(-1)?.body.item === 'Red' && stub.prefs.get(key)?.colour === 'Red';
  await until(last, 5000, 'Red saved again').catch(() => {});
  precondition('the five pale colours were picked in the avatar editor in light, on 240, and Red is back and saved', allRead(light, PALE) && light.ground === 240 && last(), { light, kept: stub.prefs.get(key)?.colour ?? null });
  check('the avatar editor in light: every dot, picked or not, all 13 shapes in each pale colour and the picked dot\'s ring read 3:1 or more, and only the five pale colours have an edge', !faint(light).length && !edgesOff(light, PALE).length, { faint: faint(light), edges: edgesOff(light, PALE) });
  await toggle();
}
