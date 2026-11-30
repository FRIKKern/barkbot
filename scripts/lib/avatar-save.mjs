// A shape or colour picked in the avatar editor is saved to the bot and kept after a reload. Before,
// the editor opened on square and Gray whatever the bot was, and a pick wrote nothing. `id`/`name`
// is a made bot with no looks in its record; `writes()` is every pref write the stand-in Barkpark
// took. Control first: opening the editor and closing it again writes nothing. Then a press on Blue
// writes one PATCH set colour Blue on that bot's record, the avatar turns Blue at once, and a
// reload opens the editor on Blue. The avatar's colour is its face's (svg.face-looks or span.face),
// never the pencil icon's path beside it.
const BLUE = 'rgb(24, 132, 252)';

export async function avatarSave({ check, precondition, ev, open, base, until, wait, click, writes, id, name }) {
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
  await toggle();
}
