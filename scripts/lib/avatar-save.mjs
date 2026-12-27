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
// At the end a pick that fails after its editor was closed and another bot opened (chat/useLooks.ts): before, nobody was told, and the tile went back to the old look.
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

  const line = () => ev(() => {
    const p = document.querySelector('.avatar-editor .avatar-failed'), retry = p?.querySelector('button.look-again');
    return p ? { text: p.firstChild?.textContent ?? '', again: !!retry, bot: retry?.dataset.bot ?? null, busy: retry?.getAttribute('aria-disabled') ?? null } : null;
  });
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

  // Gone on to another bot before the answer: the write is held, the first other bot in the rail is picked, and only then does it fail.
  const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
  const box = () => ev(() => document.querySelector('.convo > .composer-wrap .prompt')?.dataset.bot ?? null);
  const where = () => ev((all, n) => {
    const tile = [...document.querySelectorAll(all)].find((x) => x.getAttribute('aria-label')?.split(', ')[0] === n);
    const p = tile?.querySelector('svg.face-looks path'), s = tile?.querySelector('span.face'), over = document.querySelector('.transcript .chat-error');
    const retry = over?.querySelector('button.look-again');
    return { tile: p ? getComputedStyle(p).fill : s ? getComputedStyle(s).backgroundColor : null, over: over?.textContent.trim() ?? null, again: !!retry,
      bot: retry?.dataset.bot ?? null, page: document.querySelector('.convo > .composer-wrap .prompt')?.dataset.bot ?? null, editing: !!document.querySelector('.avatar-editor') };
  }, TILES, name);
  // Its own message box says whose page stands there: the header has the name at the press.
  const go = async (own) => {
    await ev((all, n, own) => [...document.querySelectorAll(all)].find((x) => (x.getAttribute('aria-label')?.split(', ')[0] === n) === own)?.click(), TILES, name, own);
    await until(async () => { const at = await box(); return !!at && (at === id) === own; }, 8000, own ? `${name}'s page` : "another bot's page");
    return box();
  };
  const told = async (page) => {
    await until(async () => { const x = await where(); return x.page === page && !x.editing && x.bot === id && says(x); }, 5000, 'the retry over the expected conversation');
    return where();
  };
  const says = (x) => x.again && new RegExp(`^The look “Blue( \\w+)?” for ${name} may not have been saved; reload to see what was kept: `).test(x.over ?? '');
  try {
    stub.failHeld = { key, field: 'colour' };
    await toggle();
    await until(async () => (await editor()).open, 5000, 'the editor to open for Blue');
    await ev(() => document.querySelector('[aria-label="Blue character color"]')?.click());
    await until(() => !!stub.failHeld.fail, 5000, 'the pick to be held').catch(() => {});
    await toggle();
    await until(async () => !(await editor()).open, 5000, 'the editor to close before leaving');
    const left = { held: !!stub.failHeld.fail };
    left.other = await go(false);
    left.before = await where(); // no answer yet: nothing is said, and the tile is Blue still
    stub.failHeld.fail?.(); stub.failHeld = null;
    left.there = await told(left.other);
    left.returned = await go(true);
    left.back = await told(id);
    await toggle();
    await until(async () => (await editor()).open && (await line())?.bot === id && !(await where()).again, 5000, 'the retry in the editor alone');
    left.open = { ...(await where()), line: await line() };
    await toggle();
    left.shut = await told(id);
    await ev(() => { const b = document.querySelector('.transcript .chat-error button.look-again'); b?.focus(); b?.click(); });
    await until(async () => stub.prefs.get(key)?.colour === 'Blue' && !(await where()).again && await ev(() => !!document.activeElement?.matches('.convo > .composer-wrap .prompt')), 5000, 'the Try again save and focus return').catch(() => {});
    left.after = { ...(await where()), fill: await avatarFill(), kept: stub.prefs.get(key)?.colour ?? null, box: await ev(() => !!document.activeElement?.matches('.convo > .composer-wrap .prompt')) };
    check(`a pick of Blue for ${name} that fails after another bot was opened is told there, naming ${name}, whose tile stays Blue; it stands over ${name}'s own conversation when that is opened again, and in the avatar editor alone while that is open; Try again saves Blue, the line goes and the focus is in the message box (control: before the answer nothing was said)`,
      left.held && !!left.other && left.other !== id && !/saved/.test(left.before.over ?? '') && left.before.tile === BLUE && says(left.there) && left.there.tile === BLUE && says(left.back) &&
      left.there.page === left.other && left.returned === id && left.back.page === id && left.open.page === id && left.open.editing && left.open.line?.bot === id &&
      /^“Blue/.test(left.open.line?.text ?? '') && left.open.line.again && !left.open.again && !left.shut.editing && left.shut.page === id && says(left.shut) &&
      left.after.page === id && left.after.kept === 'Blue' && left.after.fill === BLUE && !/saved/.test(left.after.over ?? '') && left.after.box, left);
  } finally {
    stub.failHeld?.fail?.(); stub.failHeld = null;
  }
}
