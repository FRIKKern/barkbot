// Settings > General > Account on the live page: the person chooses their own picture, it is there after a reload in Settings and
// at the bottom left, and Remove picture gives the plain figure back (Account.tsx, AccountFace.tsx, chat/own-picture.ts; kept
// under barkbot.me). A photo stands as its camera held it and keeps nothing of where it was taken, an SVG runs nothing, an
// animated picture is its first frame, and a file that is no picture, or too large, is refused under the person and nowhere else.
// The unread dot at the bottom left is the same over a picture as over the figure, in both themes. Made-up pictures only.
// No mouse is needed for any of it: nothing here asks for one over a button. Run on the picking-a-bot stand-in (behaviour.mjs).
// BARKBOT_SHOTS=<folder> also saves pictures there (for a person, no check reads them).
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { drawn, near } from './drawn.mjs';

const KEY = 'barkbot.me', PLACE = 'MADE-UP-PLACE', HEAD = 'data:image/jpeg;base64,/9j/';
const svg = (w, h, fill, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" onload="top.madeUpRan = 1"><script>top.madeUpRan = 1</script><rect width="100%" height="100%" fill="${fill}"/>${more}</svg>`;
// Two frames of one point, red and then blue, for ever.
const GIF = Buffer.from('474946383961010001008000 00ff00000000ff 21ff0b4e45545343415045322e300301000000 21f90400050000002c000000000100010000 02024401 00 21f90400050000002c000000000100010000 02024c01 00 3b'.replaceAll(' ', ''), 'hex');
/** A JPEG with camera data put in after its first two bytes: turned a quarter to the right (6), and a made-up place in words. */
function withCamera(jpeg) {
  const words = Buffer.from(`${PLACE}\0`), at = 8 + 2 + 2 * 12 + 4;
  const tiff = Buffer.alloc(at + words.length);
  tiff.write('MM\0*', 0, 'latin1'); tiff.writeUInt32BE(8, 4); tiff.writeUInt16BE(2, 8);
  tiff.writeUInt16BE(0x010e, 10); tiff.writeUInt16BE(2, 12); tiff.writeUInt32BE(words.length, 14); tiff.writeUInt32BE(at, 18); // in words
  tiff.writeUInt16BE(0x0112, 22); tiff.writeUInt16BE(3, 24); tiff.writeUInt32BE(1, 26); tiff.writeUInt16BE(6, 30); // turned
  words.copy(tiff, at);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]), head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

export async function settingsOwnPicture({ check: tell, precondition, ev, open, base, page, click, key, wait, until, windowFocus, live, flip, stub, path, port, first, second }) {
  // A red says how long a picture was, not the picture.
  const check = (what, ok, detail) => tell(what, ok, JSON.parse(JSON.stringify(detail, (_, v) => (typeof v === 'string' && v.startsWith('data:') ? `a picture of ${v.length}` : v))));
  mkdirSync(path('.cache'), { recursive: true });
  const temp = mkdtempSync(path('.cache', `own-picture-${port}-`));
  const put = (name, bytes) => { const at = join(temp, name); writeFileSync(at, bytes); return at; };
  const shot = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `own-picture-${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const stored = () => stub.prefs.get(KEY)?.picture ?? null;
  const clickOn = async (sel) => {
    const at = await ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  const look = () => ev(() => {
    const at = (s) => { const i = document.querySelector(`${s} .own-face > img`), f = document.querySelector(`${s} .person`); return { picture: i && i.complete && i.naturalWidth ? i.src : null, figure: !!f }; };
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const line = document.querySelector('.overlay .set-me-line')?.textContent ?? null, overlay = document.querySelector('.overlay');
    return { rail: at('.rail-me'), settings: at('.overlay .set-photo'), line, elsewhere: !!line && [...document.querySelectorAll('.app *')].some((e) => !overlay?.contains(e) && !e.contains(overlay) && e.textContent.includes(line)),
      focus: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? null, button: document.querySelector('.overlay .set-photo')?.getAttribute('aria-label') ?? null,
      row: box('.overlay .set-account'), card: box('.overlay .set-card:has(.set-account)'), field: box('.overlay .set-name'), remove: box('.overlay .set-me-remove'), actions: box('.overlay .set-actions'), ran: !!window.madeUpRan };
  });
  const settings = async () => {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
    await wait(500);
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => [...document.querySelectorAll('.overlay [role=menuitem]')].find((r) => r.textContent.trim().startsWith('Settings'))?.click());
    await until(async () => !!(await look()).button, 5000, 'the photo button').catch(() => {});
    await wait(200);
    return look();
  };
  const choose = async (file) => {
    const { root } = await page.send('DOM.getDocument');
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.overlay .set-who input[type=file]' });
    await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
  };
  /** Chosen and kept: what is stored once it is another than `was`, and what is seen then. */
  const kept = async (file) => {
    const was = stored();
    await choose(file);
    await until(() => stored() !== was, 8000, 'the picture to be kept').catch(() => {});
    await wait(250);
    return { now: await look(), stored: stored(), fresh: stored() !== was };
  };
  /** The colour a tenth in from each side of a kept picture, its middle, and its size. */
  const points = (src) => ev(async (src) => {
    const i = new Image(); i.src = src ?? ''; await i.decode().catch(() => {});
    if (!i.naturalWidth) return null;
    const w = i.naturalWidth, h = i.naturalHeight, c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const p = (x, y) => [...g.getImageData(Math.floor(x * w), Math.floor(y * h), 1, 1).data].slice(0, 3);
    return { size: [w, h], top: p(0.5, 0.1), foot: p(0.5, 0.9), left: p(0.1, 0.5), right: p(0.9, 0.5), middle: p(0.5, 0.5) };
  }, src);
  const RED = [230, 20, 20], BLUE = [20, 20, 230], GREEN = [0, 160, 0], WHITE = [255, 255, 255];
  const refusedLine = async (file) => {
    const was = stored();
    await choose(file);
    await until(async () => !!(await look()).line, 8000, 'the line').catch(() => {});
    return { ...(await look()), same: stored() === was };
  };
  const size = async (width, height) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await until(() => ev((w) => innerWidth === w, width), 5000, 'the size').catch(() => {}); await wait(300); };
  const theme = async (t) => { await ev((t) => (t === 'light' ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme')), t); await wait(300); };
  const was = stub.prefs.get(KEY);
  try {
    stub.prefs.delete(KEY);
    await windowFocus(true);
    const none = await settings();
    precondition('Settings is open with the plain figure there and at the bottom left, and nothing to remove', none.button === 'Change profile photo' && none.settings.figure && none.rail.figure && !none.settings.picture && !none.remove, none);

    // The press asks the browser for its file chooser: counted, not opened.
    await ev(() => { window.madeUpAsked = 0; const real = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') window.madeUpAsked++; else real.call(this); }; });
    await clickOn('.overlay .set-photo');
    await ev(() => document.querySelector('.overlay .set-photo').focus()); await key('Enter');
    const asked = await ev(() => window.madeUpAsked);
    check('Change profile photo asks for a file, by a press and by Enter', asked === 2, { asked });

    // A photo held upright: stored lying down, red to the left and blue to the right, and turned a quarter by its camera data.
    const lying = await ev(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 160; const g = c.getContext('2d'); g.fillStyle = 'rgb(230 20 20)'; g.fillRect(0, 0, 120, 160); g.fillStyle = 'rgb(20 20 230)'; g.fillRect(120, 0, 120, 160); return c.toDataURL('image/jpeg', 0.95).split(',')[1]; });
    const turned = withCamera(Buffer.from(lying, 'base64'));
    const photo = await kept(put('made-up-turned.jpg', turned));
    const seen = await points(photo.stored);
    check('a photo is kept as a small square picture, standing as its camera held it', photo.fresh && photo.stored.startsWith(HEAD) && photo.stored.length <= 12000 && seen?.size[0] === seen?.size[1] && near(seen?.top, RED, 40) && near(seen?.foot, BLUE, 40), { seen, length: photo.stored?.length });
    const raw = Buffer.from((photo.stored ?? '').split(',')[1] ?? '', 'base64').toString('latin1');
    check('nothing of the camera data is kept, nor the place in it (control: the file has both)', turned.toString('latin1').includes(PLACE) && raw.length > 0 && !raw.includes('Exif') && !raw.includes(PLACE), { bytes: raw.length });
    check('the picture is shown in Settings and at the bottom left, with no line', photo.now.settings.picture === photo.stored && photo.now.rail.picture === photo.stored && !photo.now.rail.figure && photo.now.line === null, photo.now);
    check('the name has the room it had, the row its 72, and Remove picture stands under the name inside the row', near([photo.now.field[0], photo.now.field[2]], [none.field[0], none.field[2]], 0.5) && near([photo.now.row[3] - photo.now.row[1], none.row[3] - none.row[1]], 72, 0.5)
      && !!photo.now.remove && photo.now.remove[1] >= photo.now.field[3] && photo.now.remove[3] <= photo.now.row[3] && photo.now.remove[3] - photo.now.remove[1] >= 20, { none, now: photo.now });
    await shot('settings-dark'); await theme('light'); await shot('settings-light'); await theme('dark');

    const again = await settings();
    check('it is there after a reload, in both places', again.settings.picture === photo.stored && again.rail.picture === photo.stored, again);

    // Narrow windows: the page stays open and is only made smaller.
    const narrow = {};
    for (const [width, height] of [[720, 520], [390, 700]]) { await size(width, height); narrow[width] = await look(); await shot(`settings-${width}`); }
    await page.send('Emulation.clearDeviceMetricsOverride'); await wait(300);
    check('at 720 and 390 wide Remove picture is whole inside the card, under the name and clear of the buttons', Object.values(narrow).every(({ remove: r, card: c, field: f, actions: a }) => r && r[0] >= c[0] && r[2] <= c[2] && r[3] <= c[3] && r[1] >= f[3] && (r[2] <= a[0] || r[3] <= a[1])), narrow);

    // Refused files: said under the person, nowhere else, and the picture stays.
    const text = await refusedLine(put('made-up.png', 'only words'));
    check('a file that is no picture is refused under the person in Settings and nowhere else, and the picture stays', text.line === 'That file can not be opened as a picture. Choose another one.' && !text.elsewhere && text.same && text.settings.picture === photo.stored, text);
    const wide = await refusedLine(put('made-up-wide.svg', svg(20000, 20000, 'red')));
    const heavy = put('made-up-heavy.jpg', turned); truncateSync(heavy, 50 * 1024 * 1024 + 1);
    const large = await refusedLine(heavy);
    check('one of 400 million points and one over 50 MB are refused as too large', [wide, large].every((l) => /^That picture is too large\./.test(l.line ?? '') && !l.elsewhere && l.same), { wide, large });

    const drawing = await kept(put('made-up.svg', svg(90, 60, 'rgb(0,160,0)')));
    const green = await points(drawing.stored);
    check('an SVG is drawn to a JPEG and nothing in it runs, and the line of the refused one is gone', drawing.fresh && drawing.stored.startsWith(HEAD) && near(green?.middle, GREEN, 30) && !drawing.now.ran && drawing.now.line === null, { green, now: drawing.now });
    const moving = await kept(put('made-up.gif', GIF));
    const still = await points(moving.stored);
    check('an animated picture is kept as its first frame', moving.fresh && moving.stored.startsWith(HEAD) && near(still?.middle, [255, 0, 0], 30), still);

    // A save that fails, and Try again.
    const before = stored();
    stub.fail.set(`PATCH ${KEY}`, 500);
    await choose(put('made-up-white.svg', svg(60, 60, 'white')));
    await until(async () => !!(await look()).line, 8000, 'the line').catch(() => {});
    const failed = await look();
    check('a save that fails says so and keeps the new picture on the screen', /^Your picture may not be saved: /.test(failed.line ?? '') && !failed.line.includes('base64') && stored() === before && !!failed.settings.picture && failed.settings.picture !== before, { failed, before: before?.length });
    stub.fail.delete(`PATCH ${KEY}`);
    await clickOn('.overlay .set-me-again');
    await until(() => stored() !== before, 5000, 'the picture to be kept').catch(() => {}); await wait(200);
    const mended = await look();
    check('Try again keeps it, the line goes and the focus is on the photo button', stored() === failed.settings.picture && mended.line === null && mended.focus === 'Change profile photo', mended);
    const white = stored();

    // The unread dot of a hidden bot: the same over the white picture as over the figure, in both themes.
    const dotted = async (theme_) => {
      await ev((id) => localStorage.setItem('barkbot.hiddenBots', JSON.stringify([id])), second.id);
      await open(`${base}/?bot=${first.id}`);
      await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
      await theme(theme_); await wait(500); await windowFocus(false);
      flip(second.session, 'working'); await wait(500); flip(second.session, 'idle');
      await until(() => ev(() => !!document.querySelector('.rail-me .unread')), 5000, 'the dot').catch(() => {});
      await wait(400);
      const out = await ev(() => {
        const me = document.querySelector('.rail-me'), dot = me.querySelector('.unread'); if (!dot) return null;
        const a = me.getBoundingClientRect(), b = dot.getBoundingClientRect(), s = getComputedStyle(dot), rail = document.createElement('i');
        rail.style.background = 'var(--bg-rail)'; me.append(rail); const ground = getComputedStyle(rail).backgroundColor.match(/\d+/g).slice(0, 3).map(Number); rail.remove();
        return { says: dot.getAttribute('aria-label'), at: [b.x - a.x, b.y - a.y, b.width, b.height], fill: s.backgroundColor, ring: s.boxShadow, page: [b.x, b.y], ground, picture: !!me.querySelector('.own-face > img') };
      });
      if (out) {
        // The row through the dot's middle, from 6 left of it: the face, then the ring next to the dot, then the dot.
        const [row] = await drawn(page, ev)(Math.round(out.page[0]) - 6, Math.round(out.page[1]) + 4, 12, 1);
        Object.assign(out, { face: row[1], ringSeen: row[5], dotSeen: row[10] });
        delete out.page;
      }
      await shot(`dot-${theme_}-${out?.picture ? 'picture' : 'figure'}`);
      await windowFocus(true); await wait(200);
      return out;
    };
    const over = { dark: await dotted('dark'), light: await dotted('light') };
    stub.prefs.delete(KEY);
    const plain = { dark: await dotted('dark'), light: await dotted('light') };
    await ev(() => localStorage.removeItem('barkbot.hiddenBots'));
    const same = (t) => over[t] && plain[t] && over[t].picture && !plain[t].picture && ['says', 'at', 'fill', 'ring'].every((k) => JSON.stringify(over[t][k]) === JSON.stringify(plain[t][k]));
    check('the unread dot has its place, size, colour, ring and words over a picture as over the figure, in dark and light', same('dark') && same('light') && over.dark.says === 'Unread activity in a hidden bot', { over, plain });
    check('… and is seen: the white picture, then the ring in the rail\'s colour, then the dot', ['dark', 'light'].every((t) => near(over[t]?.face, WHITE, 6) && near(over[t]?.ringSeen, over[t].ground, 12) && near(over[t]?.dotSeen, over[t].fill.match(/\d+/g).slice(0, 3).map(Number), 12)), over);

    // Forced colours leave the picture and draw its ring in the text colour.
    stub.prefs.set(KEY, { picture: white });
    await settings();
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] }); await wait(200);
    const forced = await ev(() => ['.rail-me .own-face', '.overlay .set-photo .own-face'].map((s) => { const e = document.querySelector(s), c = e && getComputedStyle(e, '::after'); return c && [c.borderTopStyle, c.borderTopWidth, e.firstChild.checkVisibility()]; }));
    await page.send('Emulation.setEmulatedMedia', { features: [] });
    check('in forced colours the picture is there with a line round it, in both places', forced.every((f) => f?.[0] === 'solid' && parseFloat(f[1]) >= 1 && f[2]), forced);

    // Taken away by keyboard.
    await ev(() => document.querySelector('.overlay .set-me-remove')?.focus()); await key('Enter');
    await until(() => stored() === '', 5000, 'the picture to be taken away').catch(() => {}); await wait(200);
    const gone = await look();
    check('Remove picture takes it away: the figure is back in both places and the focus is on the photo button', stored() === '' && gone.settings.figure && gone.rail.figure && !gone.settings.picture && !gone.rail.picture && !gone.remove && gone.focus === 'Change profile photo', gone);
    const after = await settings();
    check('… and after a reload', after.settings.figure && after.rail.figure && !after.remove, after);

    // Kept, but not to be opened: the figure, never a broken picture, and it can still be removed.
    stub.prefs.set(KEY, { picture: `${HEAD}2Q==` });
    const broken = await settings();
    check('a kept picture that can not be opened is the figure in both places, and can be removed', broken.settings.figure && broken.rail.figure && !!broken.remove, broken);
  } finally {
    stub.fail.delete(`PATCH ${KEY}`); flip(second.session, 'idle');
    if (was === undefined) stub.prefs.delete(KEY); else stub.prefs.set(KEY, was);
    await ev(() => { localStorage.removeItem('barkbot.hiddenBots'); document.documentElement.removeAttribute('data-theme'); document.querySelector('.overlay button[aria-label="Close dialog"]')?.click(); }).catch(() => {});
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => {});
    await windowFocus(true).catch(() => {});
    rmSync(temp, { recursive: true, force: true });
  }
}
