// A bot with a chosen shape has eyes, everywhere it is drawn. Before, only the Labrador and the plain square had: a
// heart or a star was a blank shape. Thirteen bots, one of each shape, stand in the rail together; the New Bot dialog
// shows the same thirteen in its grid and the picked one large; and three of them, a heart and the two narrowest, are
// opened, to read the panel, name pill, preview and the computer card, where the eyes are closed while it sleeps.
// The browser itself says whether an eye is on its shape (isPointInFill). Places and contrast at every size:
// shape-eyes.test.mjs. Control: the shape's own path and colour are as they were.
const BLUE = 'rgb(24, 132, 252)';
const OPENED = ['heart', 'sparkle', 'wedge'];
const idOf = (n) => `d0000000-0000-4000-8000-0000000000${String(n + 10)}`;

export async function shapeFaces({ check, precondition, ev, open, base, page, mouse, click, until, live, stub, tileOf }) {
  const { shapes, shapeRows } = await import('../../app/src/components/overlays/data.ts');
  const all = shapeRows.flat(), kept = new Map(stub.prefs);
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity));
  });
  const rest = async () => { await mouse('mouseMoved', ...(await ev(() => [innerWidth / 2, innerHeight / 2]))); await settled(); };
  // Each drawing that matches: its shape's path and fill, and its eyes in px, each corner on the shape or not.
  const drawn = (sel) => ev((sel) => [...document.querySelectorAll(sel)].map((svg) => {
    const [body, eyes] = [svg.querySelector('path'), svg.querySelector('path.eyes')], unit = Number(svg.getAttribute('viewBox').split(' ')[2]) / Number(svg.getAttribute('width'));
    const boxes = [...(eyes?.getAttribute('d') ?? '').matchAll(/M([-\d.]+) ([-\d.]+)h([\d.]+)v([\d.]+)/g)].map((m) => m.slice(1).map(Number));
    const on = (x, y) => body.isPointInFill(new DOMPoint(x, y));
    return {
      d: body.getAttribute('d'), fill: getComputedStyle(body).fill, seen: eyes ? Number(getComputedStyle(eyes).opacity) : null, hidden: svg.getAttribute('aria-hidden'),
      eyes: boxes.map(([x, y, w, h]) => ({ w: Math.round((w / unit) * 10) / 10, h: Math.round((h / unit) * 10) / 10, on: [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].every((p) => on(...p)) })),
    };
  }), sel);
  const two = (f, closed = false) => !!f && f.eyes.length === 2 && f.seen === 1 && f.hidden === 'true' && f.eyes.every((e) => e.on && e.w >= 2 && (closed ? e.w > e.h : e.w === e.h));
  const wrong = (list, closed) => all.filter((s) => !two(list.find((f) => f.d === shapes[s]), closed));
  const show = async (name) => {
    await open(`${base}/?bot=${idOf(all.indexOf(name))}`);
    await until(async () => (await live()).header === name && (await ev(() => !!document.querySelector('.computer .thumb .sleeper-face svg'))), 15000, `${name}'s page, its computer asleep`).catch(() => {});
    await rest();
    precondition(`${name}'s page is open with a sleeping computer`, (await live()).header === name && (await ev(() => !!document.querySelector('.computer .thumb .sleeper-face svg'))), await live());
  };
  try {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const like = [...kept].find(([k]) => k.startsWith('barkbot.bot.'))[1];
    all.forEach((shape, n) => stub.prefs.set(`barkbot.bot.${idOf(n)}`, { ...like, name: shape, session_id: null, shape, colour: 'Blue' }));
    stub.prefs.set('barkbot.bots', { ids: all.map((_, n) => idOf(n)) });
    const places = {};
    for (const name of OPENED) {
      await show(name);
      const p = (places[name] = { panel: (await drawn('.who-face svg.face-looks'))[0], pill: (await drawn('.bot-pill svg.face-looks'))[0], card: (await drawn('.computer .thumb svg.face-looks'))[0] });
      await mouse('mouseMoved', ...(await tileOf(name)));
      await until(() => ev(() => !!document.querySelector('.preview')), 8000, 'the preview').catch(() => {});
      p.preview = (await drawn('.preview-head svg.face-looks'))[0];
      await rest();
    }
    const rail = await drawn('.rail-list .rail-tile svg.face-looks');
    check('all 13 shapes in the rail have two square eyes, each wholly on its shape', rail.length === 13 && wrong(rail).length === 0, { wrong: wrong(rail), rail });
    check('control: each shape is drawn as it was, in its colour', all.every((s) => rail.find((f) => f.d === shapes[s])?.fill === BLUE), rail.map((f) => f.fill));
    check(`${OPENED.join(', ')}: open eyes in the panel, name pill and preview, closed ones on the sleeping computer card`, OPENED.every((n) => ['panel', 'pill', 'preview'].every((k) => two(places[n][k])) && two(places[n].card, true)), places);
    await mouse('mouseMoved', ...(await ev(() => { const r = document.querySelector('.who-face').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })));
    await settled();
    const pencil = (await drawn('.who-face svg.face-looks'))[0];
    await rest();
    check('they stay while the pencil is over the panel\'s picture', pencil?.seen === 1, pencil);

    await click(...(await ev(() => { const r = document.querySelector('button[aria-label="New Bot"]:not(.rail-tile)').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })));
    await until(() => ev(() => document.querySelectorAll('.shape-btn svg.shape').length === 13), 5000, 'the New Bot dialog').catch(() => {});
    await settled();
    const grid = await drawn('.shape-btn svg.shape');
    const large = [];
    for (const s of all) { await ev((n) => document.querySelector(`.shape-btn[aria-label="${n} character shape"]`).click(), s); await settled(); large.push(...(await drawn('.new-bot-preview svg.shape'))); }
    const big = await ev(() => Number(document.querySelector('.new-bot-preview svg.shape')?.getAttribute('width')));
    check('the New Bot dialog draws them in its grid of 13 and in the large preview of each one picked', grid.length === 13 && wrong(grid).length === 0 && large.length === 13 && wrong(large).length === 0 && big === 84, { grid: wrong(grid), large: wrong(large), big });
    // Black, white on the dark capture, was white on our light page too: a shape nobody saw, with two eyes afloat.
    await ev(() => document.querySelector('.swatch[aria-label="Black character color"]').click());
    const light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [light(a) + 0.05, light(b) + 0.05]; return Math.max(x, y) / Math.min(x, y); };
    const black = {};
    for (const theme of ['dark', 'light']) {
      await ev((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await settled();
      black[theme] = await ev(() => { const of = (svg) => ({ fill: getComputedStyle(svg.querySelector('path')).fill, eyes: getComputedStyle(svg.querySelector('.eyes')).fill }); const d = document.querySelector('[role=dialog]:not(.preview)'); return { ground: getComputedStyle(d).backgroundColor, card: getComputedStyle(document.documentElement).getPropertyValue('--bg-raised').trim(), dot: getComputedStyle(d.querySelector('.swatch[aria-label^=Black] > span')).backgroundColor, large: of(d.querySelector('.new-bot-preview svg.shape')), grid: of(d.querySelector('.shape-btn svg.shape')) }; });
    }
    check('Black can be seen in both themes, its dot, its large preview and the grid, and the eyes on it turn with it; its captured white stays in the dark one',
      black.dark.dot === 'rgb(255, 255, 255)' && Object.values(black).every((b) => [b.dot, b.large.fill, b.grid.fill].every((c) => ratio(c, b.card) >= 3) && [b.large, b.grid].every((f) => ratio(f.fill, f.eyes) >= 3)), black);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    stub.prefs.clear(); for (const [k, v] of kept) stub.prefs.set(k, v);
    await ev(() => document.querySelector('.dialog.new-bot [aria-label="Close dialog"]')?.click()).catch(() => {}); // its draft goes with the next open()
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await mouse('mouseMoved', 1, 1).catch(() => {});
  }
}
