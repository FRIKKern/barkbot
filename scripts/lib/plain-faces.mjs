// Nobody in the app is an empty shape. A bot with no look, drawn as a tilted grey square, has eyes in every place it
// is drawn: its tile, the name pill, the panel, the preview, the bot's own page, the picked voice and the computer card, where they are closed while the
// computer sleeps. Before, it was a bare square, and the account's picture at the rail's foot an empty disc; now a
// plain person stands in it. The eyes are square and well apart, as the Labrador's (mark.ts): tall and close they
// were a wall socket's slots once the square stood upright. They read 3:1 or more on the
// square in both themes, turn with it, darken with it under the panel's pencil, and move no box. A colour keeps them;
// a chosen shape is no plain square (control; its own eyes: shape-faces.mjs). The working line's square is held by work-picture.mjs.
const SIZES = { tile: 34, panel: 52, card: 20 };
const EYE = { tile: [4, 4], pill: [3, 3], panel: [6, 6], card: [5, 2], preview: [3, 3], page: [6, 6], voice: [3, 3] }; // on the card they are closed

export async function plainFaces({ check, precondition, ev, open, base, page, mouse, until, live, stub, tileOf, id, name }) {
  const pref = `barkbot.bot.${id}`, kept = stub.prefs.get(pref);
  // Nothing is read on the move: no turn or entry still running (one that never ends, as the asleep face's, is no wait).
  const settled = () => ev(async () => {
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const end = performance.now() + 3000;
    do { await frame(); await frame(); } while (performance.now() < end && document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity));
  });
  const move = async (x, y) => { await mouse('mouseMoved', x, y); await settled(); };
  const rest = async () => move(...(await ev(() => [innerWidth / 2, innerHeight / 2])));
  const at = (sel) => ev((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const click = async (sel) => { const p = await at(sel); await move(...p); await mouse('mousePressed', ...p); await mouse('mouseReleased', ...p); await settled(); };
  const show = async (looks) => {
    stub.prefs.set(pref, { ...kept, shape: '', colour: '', ...looks });
    await open(`${base}/?bot=${id}`);
    await until(async () => (await live()).header === name && (await ev(() => !!document.querySelector('.computer .thumb .sleeper-face'))), 15000, `${name}'s page, its computer asleep`).catch(() => {});
    await rest();
    precondition(`${name}'s page is open with the panel and a sleeping computer`, (await live()).header === name && (await ev(() => !!document.querySelector('.who-face') && !!document.querySelector('.computer .thumb .sleeper-face'))), await live());
  };
  // The eyes a place draws: how wide and tall one is, the ink and the ground it is on, or null for none.
  const eyes = (where) => ev((where) => Object.fromEntries(Object.entries(where).map(([k, sel]) => {
    const el = document.querySelector(sel);
    if (!el) return [k, 'not there'];
    const face = el.querySelector('span.face'), svg = el.querySelector('svg.face-picture:not(.face-looks)');
    if (face) {
      const b = getComputedStyle(face, '::before'), s = getComputedStyle(face);
      return [k, b.content === 'none' ? null : { eye: [parseFloat(b.width), parseFloat(b.height)], apart: Number(/(\d+)px 0px 0px 0px$/.exec(b.boxShadow)?.[1] ?? 0) - parseFloat(b.width), ink: b.backgroundColor, ground: s.backgroundColor, seen: Number(b.opacity), box: [face.offsetWidth, face.offsetHeight], angle: Math.round((Math.atan2(new DOMMatrix(s.transform).b, new DOMMatrix(s.transform).a) * 180) / Math.PI) }];
    }
    const p = svg?.querySelector('path.eyes'), r = svg?.querySelector('rect');
    if (!p) return [k, null];
    const box = p.getBBox(), one = /h(\d+)v(\d+)/.exec(p.getAttribute('d'));
    return [k, { eye: [Number(one[1]), Number(one[2])], apart: Math.round(box.width) - 2 * Number(one[1]), ink: getComputedStyle(p).fill, ground: getComputedStyle(r).fill, turned: p.getAttribute('transform') === r.getAttribute('transform') }];
  })), where);
  const STILL = { tile: ".rail-list .rail-tile[aria-current='page']", pill: '.bot-pill', panel: '.who-face', card: '.computer .thumb' };
  const shut = []; // each time the page and the Voice window were opened: whether they were gone after their own close
  const places = async () => {
    const still = await eyes(STILL);
    await move(...(await tileOf(name)));
    await until(() => ev(() => !!document.querySelector('.preview')), 8000, 'the preview').catch(() => {});
    const all = { ...still, ...(await eyes({ preview: '.preview-head' })), over: (await eyes({ tile: STILL.tile })).tile };
    // Two places stand behind a press: the bot's own page (the gear, then its Close) and the picked voice (the Voice
    // row, then the row again). Each is shut before the next, so nothing is left open.
    for (const [k, opens, sel, shuts] of [['page', 'aside.details .bot-gear', '.bot-page-face', '.bot-page-close'], ['voice', '[data-picker="voice-picker"]', '.voice-mark', '[data-picker="voice-picker"]']]) {
      await click(opens);
      await until(() => ev((s) => !!document.querySelector(s), sel), 5000, `the picture on ${k}`).catch(() => {});
      await settled();
      Object.assign(all, await eyes({ [k]: sel }));
      await click(shuts);
      shut.push([k, await until(() => ev((s) => !document.querySelector(s), sel), 5000, `${k} to close`).then(() => true, () => false)]);
    }
    await rest();
    return all;
  };
  const light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [light(a) + 0.05, light(b) + 0.05]; return Math.max(x, y) / Math.min(x, y); };
  const DRAWN = Object.keys(EYE);
  const has = (seen, k) => !!seen[k]?.eye && seen[k].apart >= 3 && ratio(seen[k].ink, seen[k].ground) >= 3 && JSON.stringify(seen[k].eye) === JSON.stringify(EYE[k]);
  try {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); // a machine that asks for less motion must not decide this rule
    await show({});
    const dark = await places();
    check(`${name}, made with no look, has two eyes on its tile, name pill, panel, computer card, preview, own page and picked voice, square ones of 3 px or more, 3 or more apart, 3:1 or more on the square`, DRAWN.every((k) => has(dark, k)), dark);
    check('… closed on the card while the computer sleeps: wide lids, where the others are square (control)', dark.card?.eye?.[0] > dark.card?.eye?.[1] && dark.tile?.eye?.[0] === dark.tile?.eye?.[1], { card: dark.card, tile: dark.tile });
    check('… and no box is changed: 34, 52 and 20 wide, 0.88 as tall', Object.entries(SIZES).every(([k, s]) => dark[k]?.box?.[0] === s && Math.abs(dark[k].box[1] - s * 0.88) <= 1), dark);
    check('they turn with the square: tilted at rest, upright under the pointer', dark.tile?.angle === -14 && dark.over?.angle === 0 && dark.over.seen === 1 && dark.pill?.turned === true, { tile: dark.tile, over: dark.over, pill: dark.pill });
    await move(...(await at('.who-face')));
    const pencil = (await eyes({ panel: '.who-face' })).panel;
    await rest();
    const back = (await eyes({ panel: '.who-face' })).panel;
    check('they stay while the pencil is over the panel\'s picture (how faint: panel-bottom.mjs)', pencil?.seen === 1 && back?.seen === 1, { pencil, back });

    // The account, on the same page.
    const person = () => ev(() => { const m = document.querySelector('.rail-me .me'); const of = (p) => { const s = getComputedStyle(m, p); return s.content === 'none' ? null : { w: parseFloat(s.width), h: parseFloat(s.height), t: parseFloat(s.top), ink: s.backgroundColor }; }; return { head: of('::before'), body: of('::after'), ground: getComputedStyle(m).backgroundColor, box: [m.offsetWidth, m.offsetHeight], cut: getComputedStyle(m).overflow, words: document.querySelector('.rail-me').textContent, name: document.querySelector('.rail-me').getAttribute('aria-label') }; });
    const stands = (p) => !!p.head && !!p.body && p.head.w >= 10 && p.body.w > p.head.w && p.body.t >= p.head.t + p.head.h && p.cut === 'hidden' && ratio(p.head.ink, p.ground) >= 3 && ratio(p.body.ink, p.ground) >= 3 && p.box.join() === '36,36';
    const me = { dark: await person() };
    await ev(() => document.documentElement.setAttribute('data-theme', 'light'));
    await settled();
    const pale = await places();
    me.light = await person();
    await ev(() => document.documentElement.removeAttribute('data-theme'));
    check('in the light theme the same eyes, 3:1 or more on the lighter square', DRAWN.every((k) => has(pale, k)) && pale.tile.ground !== dark.tile?.ground, pale);
    check('the account with no photo shows a person, a head over shoulders, 3:1 or more on its disc in both themes; the button reads as before', stands(me.dark) && stands(me.light) && me.dark.name === 'Open account menu' && me.dark.words === '', me);

    await show({ colour: 'Blue' });
    const blue = await places();
    check('a colour alone keeps the square and its eyes', DRAWN.every((k) => has(blue, k)) && blue.tile.ground === 'rgb(24, 132, 252)', blue);
    await show({ shape: 'heart', colour: 'Blue' });
    const heart = await places();
    check('control: a chosen shape is drawn instead of the square, with none of these', DRAWN.every((k) => heart[k] === null), heart);
    check('the bot\'s page and the Voice window close again each of the 4 times they are opened', shut.length === 8 && shut.every(([, gone]) => gone), shut);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    if (kept === undefined) stub.prefs.delete(pref); else stub.prefs.set(pref, kept);
    await ev(() => document.documentElement.removeAttribute('data-theme')).catch(() => {});
    await mouse('mouseMoved', 1, 1).catch(() => {});
  }
}
