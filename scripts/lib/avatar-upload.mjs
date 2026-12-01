// A picture taken in the avatar editor's Upload tab becomes the bot's face and is kept. Before, Upload
// said only that uploading was not in BarkBot yet. `id`/`name` is a made bot with no picture; a test
// picture (a 300x200 PNG drawn in the page) is chosen through the tab's file input, Use picture writes
// one PATCH set of that bot's field on barkbot.avatars (a JPEG data: URL under 24 KB), and the rail
// tile, the pill and the details avatar draw an img at once and after a reload. Remove picture on
// the Bot tab writes '' and the shape comes back. The server function refuses a 100 KB picture and
// writes nothing. Control first: opening Upload and closing the editor writes nothing.
const KEY = 'barkbot.avatars';

export async function avatarUpload({ check, precondition, ev, open, base, until, wait, click, stub, id, name }) {
  const kept = stub.prefs.get(KEY);
  stub.prefs.delete(KEY);
  const sets = () => stub.writes.filter((w) => w.key === KEY && w.method === 'PATCH' && w.body?.op === 'set' && w.body?.field === id);
  const face = () => ev(() => { const e = document.querySelector('button[aria-label="Edit Bot avatar"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const faces = () => ev((n) => {
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label')?.split(', ')[0] === n);
    const img = (el) => el?.querySelector('img')?.getAttribute('src')?.slice(0, 15) ?? null;
    return { tile: img(tile), pill: img(document.querySelector('.bot-pill')), avatar: img(document.querySelector('.who-face')), shape: !!document.querySelector('.bot-pill svg.face-picture') };
  }, name);
  const editor = () => ev(() => !!document.querySelector(".overlay[data-overlay='edit-avatar'] [role=dialog]"));
  const tab = (t) => ev((t) => [...document.querySelectorAll(".overlay[data-overlay='edit-avatar'] [role=tab]")].find((b) => b.textContent.trim() === t)?.click(), t);
  const press = (label) => ev((l) => [...document.querySelectorAll(".overlay[data-overlay='edit-avatar'] button")].find((b) => b.textContent.trim() === l)?.click(), label);
  const load = async () => {
    await open(`${base}/?bot=${id}`);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, name)) && !!(await face()), 15000, `${name}'s page`).catch(() => {});
    await wait(300);
  };
  const toggle = async () => { await click(...(await face())); await wait(300); };

  await load();
  const w0 = sets().length;
  precondition(`${name}'s page is open with the avatar and no picture`, !!(await face()) && (await faces()).pill === null, await faces());
  await toggle(); await tab('Upload'); await wait(200);
  const zone = await ev(() => !!document.querySelector('.avatar-upload input[type=file]') && /Choose picture/.test(document.querySelector('.avatar-upload')?.textContent ?? ''));
  await toggle();
  check('control: Upload shows Choose picture, and opening it and closing the editor writes nothing', zone && !(await editor()) && sets().length === w0, { zone, writes: sets().slice(w0) });

  await toggle(); await tab('Upload'); await wait(200);
  await ev(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 200;
    const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 150, 200); g.fillStyle = '#33c'; g.fillRect(150, 0, 150, 200);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'test.png', { type: 'image/png' }));
    const input = document.querySelector('.avatar-upload input[type=file]'); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await until(async () => ev(() => !!document.querySelector('.upload-frame img')), 5000, 'the picture in the frame').catch(() => {});
  const framed = await ev(() => { const f = document.querySelector('.upload-frame')?.getBoundingClientRect(); return f ? [Math.round(f.width), Math.round(f.height)] : null; });
  await press('Use picture');
  await until(async () => sets().length > w0, 5000, 'the picture save').catch(() => {});
  await wait(300);
  const made = sets().slice(w0), now = await faces(), saved = stub.prefs.get(KEY)?.[id];
  check('Use picture on a chosen picture in its square frame writes one PATCH set of the bot on barkbot.avatars, a JPEG under 24 KB, and the tile, pill and avatar draw it at once',
    JSON.stringify(framed) === '[192,192]' && made.length === 1 && /^data:image\/jpeg;base64,/.test(saved ?? '') && saved.length < 24 * 1024 && now.tile === 'data:image/jpeg' && now.pill === 'data:image/jpeg' && now.avatar === 'data:image/jpeg',
    { framed, made: made.map((w) => ({ field: w.body.field, len: w.body.item?.length })), now });

  await load();
  const reloaded = await faces();
  check('a reload keeps the picture on the tile, pill and avatar', reloaded.tile === 'data:image/jpeg' && reloaded.pill === 'data:image/jpeg' && reloaded.avatar === 'data:image/jpeg', reloaded);

  const w1 = sets().length;
  await toggle(); await press('Remove picture');
  await until(async () => sets().length > w1, 5000, 'the removal').catch(() => {});
  await wait(300);
  const removed = await faces(), cleared = sets().slice(w1);
  await toggle();
  await load();
  const after = await faces();
  check('Remove picture writes an empty picture and the shape comes back, after a reload too', cleared.length === 1 && cleared[0].body.item === '' && removed.pill === null && removed.tile === null && removed.shape && after.pill === null && after.shape, { cleared: cleared.map((w) => w.body.item), removed, after });

  const w2 = stub.writes.length;
  const big = await ev(async (id) => {
    const m = await import('/src/chat/avatars.ts');
    try { await m.saveAvatar({ data: { id, picture: `data:image/png;base64,${'A'.repeat(100 * 1024)}` } }); return 'saved'; } catch (e) { return String(e?.message ?? e); }
  }, id);
  check('the server function refuses a 100 KB picture and writes nothing', /under 24 KB/.test(big) && stub.writes.length === w2, { big, writes: stub.writes.slice(w2) });

  if (kept === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, kept);
}
