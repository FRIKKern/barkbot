// Connect apps' tiles as oracle-connect-apps (Grok Bot 1.3.0) draws them, on the scene
// /gate/oracle-connect-apps:
// - each Recommended app's tile holds one plain square where the oracle draws the app's logo
//   (img 399, 410, 421, 432, 443, 454: left, top and size from the tile's outer edge, O2), and the
//   first of Your plugins' avatars one where its logo is (img 351, 21.8 x 27.1, cut by the tile);
// - Reminders' tile shows three dots of colour and grey lines (span 493: 25 x 21), not a white glyph on
//   its white tile, which drew nothing anyone could see;
// - Calendar's tile reads the captured day, Fri over 27 (span 514, 515);
// - Bot templates' glyph box is 27.6 on its 18 slot's centre (svg 375), the drawing still 16-grid.
// Control: Messages' tile keeps its own white glyph, and Notes' tile holds no logo stand-in.
const LOGOS = { 'Google Drive': [4.2, 4.5, 31.6], 'Google Calendar': [3.6, 4.9, 32.2], Notion: [6.4, 6.4, 27.2], Slack: [2.1, 2.4, 35.2], Granola: [0.7, 1, 37.9], Firecrawl: [-1.1, -1.1, 42.2] };
export async function connectTiles({ check, precondition, ev, open, base, until }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const tileOf = (name) => view?.querySelector(`button[aria-label="Open ${name}"] .ca-tile`);
    const logos = {};
    for (const name of ['Google Drive', 'Google Calendar', 'Notion', 'Slack', 'Granola', 'Firecrawl', 'Notes']) {
      const tile = tileOf(name);
      const arts = tile ? [...tile.querySelectorAll('.ca-art')] : [];
      logos[name] = tile ? { tile: box(tile), arts: arts.map(box), fill: arts[0] ? getComputedStyle(arts[0]).backgroundColor : null } : null;
    }
    const ring = view?.querySelector('.ca-stack > span > span');
    const ringArt = ring?.querySelector('.ca-art');
    const rem = tileOf('Reminders');
    const dots = rem ? [...rem.querySelectorAll('.ca-rem > span > span:first-child')].map((d) => getComputedStyle(d).backgroundColor) : [];
    const cal = tileOf('Calendar');
    const slot = view?.querySelector('.ca-templates-icon');
    const glyph = slot?.querySelector('svg');
    const msg = tileOf('Messages')?.querySelector('svg.ca-glyph');
    return {
      logos,
      ring: ring ? { tile: box(ring), art: ringArt ? box(ringArt) : null } : null,
      rem: rem ? { svgs: rem.querySelectorAll('svg').length, dots, tile: getComputedStyle(rem).backgroundImage } : null,
      day: cal ? [...cal.querySelectorAll('.ca-day > span')].map((s) => s.textContent) : null,
      slot: slot ? box(slot) : null, glyph: glyph ? box(glyph) : null,
      messages: msg ? getComputedStyle(msg).stroke : null,
    };
  });
  await open(`${base}/gate/oracle-connect-apps`);
  await until(async () => (await look()).logos['Google Drive'] !== null, 3000, 'the Connect apps scene').catch(() => {});
  const l = await look();
  precondition('the Connect apps scene shows the six Recommended tiles, Reminders, Calendar, Your plugins and Bot templates', Object.values(l.logos).every(Boolean) && l.rem && l.day && l.ring && l.slot, l);

  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const placed = Object.entries(LOGOS).map(([name, [left, top, size]]) => {
    const t = l.logos[name];
    const a = t.arts[0];
    return { name, ok: t.arts.length === 1 && near(a[0] - t.tile[0], left) && near(a[1] - t.tile[1], top) && near(a[2], size) && near(a[3], size) && t.fill !== 'rgba(0, 0, 0, 0)', got: t };
  });
  check('each Recommended app\'s tile holds one plain square at the box the oracle draws its logo in (within 0.5)', placed.every((p) => p.ok), placed.filter((p) => !p.ok));
  check('control: Notes\' tile (This Mac) holds no logo stand-in', l.logos.Notes.arts.length === 0, l.logos.Notes);
  const r = l.ring;
  check('Your plugins\' first avatar holds a 21.8 x 27.1 square 1.9 left of and 4.6 above its 18 tile, as the oracle\'s logo', !!r.art && near(r.art[0] - r.tile[0], -1.9) && near(r.art[1] - r.tile[1], -4.6) && near(r.art[2], 21.8) && near(r.art[3], 27.1), r);
  check('Reminders\' tile shows a blue, a red and an orange dot, no white glyph on its white tile', l.rem.svgs === 0 && JSON.stringify(l.rem.dots) === JSON.stringify(['rgb(0, 122, 255)', 'rgb(255, 59, 48)', 'rgb(255, 149, 0)']), l.rem);
  check('control: Messages\' tile keeps its white glyph', l.messages === 'rgb(255, 255, 255)', { messages: l.messages });
  check('Calendar\'s tile reads the captured day, Fri over 27', JSON.stringify(l.day) === '["Fri","27"]', { day: l.day });
  const c = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
  check('Bot templates\' glyph box is 27.6 on its 18 slot\'s centre', !!l.glyph && near(l.glyph[2], 27.6) && near(l.glyph[3], 27.6) && c(l.glyph).every((v, i) => near(v, c(l.slot)[i])) && near(l.slot[2], 18), { slot: l.slot, glyph: l.glyph });
}
