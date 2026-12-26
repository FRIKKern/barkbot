// A bot has the same picture everywhere it appears. Before, only the rail drew the Main Bot's Labrador; the name
// pill, the panel, the computer card, the hover preview and the away card drew the grey square of a bot with no
// look, and the computer card drew it whatever the bot had. The page is the live one: the Main Bot open, first with
// no look on its record, then with a colour, then with a shape and a colour. (Settings' bot list has no Main Bot row.)
// And a tilted picture turns upright in 0.25 s under the pointer and back after, on its tile and in the panel, where
// it also darkens behind the pencil (Grok 1.11.1, 119 to 36); the Labrador, not tilted, does not move; with
// reduced motion nothing turns.
const HEART = 'M18 31L6 19a7 7 0 0 1 12-9 7 7 0 0 1 12 9z';
const BLUE = 'rgb(24, 132, 252)';
// The 10-stitch Labrador's eyes and nose with its eyes closed (mark.ts MARK_ASLEEP).
const ASLEEP = 'M4 8h4v2h-4zM12 8h4v2h-4zM8 12h4v2h-4z';
const SIZES = { tile: 34, pill: 24, panel: 52, card: 20, preview: 16, away: 20 };

export async function botPictures({ check, precondition, ev, open, base, page, mouse, until, wait, live, flip, stub, tileOf, session, mainId, mainName, plain }) {
  const key = `barkbot.bot.${mainId}`, kept = stub.prefs.get(key), keptSessions = stub.sessions, SID = '00000000-0000-4000-8000-0000000000c1';
  const put = (looks) => stub.prefs.set(key, { ...kept, session_id: SID, ...looks });
  const rest = async () => { await mouse('mouseMoved', ...(await ev(() => [innerWidth / 2, innerHeight / 2]))); await wait(400); };
  const show = async (id, name) => {
    await open(`${base}/?bot=${id}`);
    await until(async () => (await live()).header === name, 15000, `${name}'s page`).catch(() => {});
    await rest();
    precondition(`${name}'s page is open with the panel`, (await live()).header === name && (await ev(() => !!document.querySelector('.who-face'))), await live());
  };
  // What a place draws: the dog (its line's colour, its eyes and nose, and how many px one stitch is), a shape, or the
  // plain square. The sleeping card's picture breathes (scale 1 to 1.04): it is held at its start while it is read.
  const drawn = (where) => ev((where) => Object.fromEntries(Object.entries(where).map(([k, sel]) => {
    const el = document.querySelector(sel);
    if (!el) return [k, null];
    const dog = el.querySelector('.face-main svg.mark'), shape = el.querySelector('svg.face-looks');
    const breath = [...el.querySelectorAll('.sleeper-face')].flatMap((e) => e.getAnimations());
    const at = dog ?? shape;
    let size = null, px = null;
    try {
      for (const a of breath) { a.pause(); a.currentTime = 0; }
      if (at) size = at.getBoundingClientRect().width;
      if (dog) px = Math.round(dog.getScreenCTM().a * 2 * 100) / 100;
    } finally { for (const a of breath) a.play(); }
    if (dog) return [k, { is: 'dog', size, px, line: getComputedStyle(dog.querySelectorAll('path')[1]).fill, ink: dog.querySelectorAll('path')[2].getAttribute('d') }];
    if (shape) return [k, { is: shape.getAttribute('data-shape'), size, d: shape.querySelector('path').getAttribute('d'), fill: getComputedStyle(shape.querySelector('path')).fill }];
    return [k, { is: 'square' }];
  })), where);
  const places = async () => {
    const still = await drawn({ tile: '.rail-main .rail-tile', pill: '.bot-pill', panel: '.who-face', card: '.computer .thumb' });
    await mouse('mouseMoved', ...(await tileOf(mainName)));
    await until(() => ev(() => !!document.querySelector('.preview')), 8000, 'the preview').catch(() => {});
    const all = { ...still, ...(await drawn({ preview: '.preview-head' })) };
    await rest();
    return all;
  };
  const at = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const every = (seen, ok) => Object.entries(seen).every(([k, v]) => !!v && Math.round(v.size) === SIZES[k] && ok(v));
  try {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }); // a machine that asks for less motion must not decide this rule
    stub.sessions = [...keptSessions, session(SID)]; stub.rowsBy.set(SID, [{ seq: 1, role: 'user', source_markdown: 'plums please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the plums.' }]);

    put({});
    await show(mainId, mainName);
    const none = await places();
    check('with the Main Bot open and no look chosen, its tile, name pill, panel, computer card and preview all draw the Labrador, none the grey square, each stitch a whole number of px', every(none, (v) => v.is === 'dog' && v.px >= 1 && v.px % 1 === 0 && v.line === none.tile.line), none);

    const state = await ev(() => document.querySelector('.computer-state')?.textContent ?? null);
    check('while the computer is asleep its card\'s Labrador has its eyes closed (control: the name pill\'s has not)', state === 'Asleep' && none.card?.ink === ASLEEP && !!none.pill?.ink && none.pill.ink !== ASLEEP, { state, card: none.card, pill: none.pill });
    const hovers = await ev(() => matchMedia('(hover: hover)').matches);
    precondition('the browser says it has a mouse: with none the pencil is always lit and the picture never dark (details.css, hover: none). That is the machine, not the app (chrome-launch.mjs)', hovers, { mouse: hovers });
    const pencil = () => ev(() => { const o = (e) => Number(getComputedStyle(e).opacity); return { pencil: o(document.querySelector('.who-pencil .icon')), dog: [...document.querySelectorAll('.who-face .mark path')].map(o) }; });
    const clear = { rest: await pencil() };
    await mouse('mouseMoved', ...(await at('.who-face'))); await wait(300);
    clear.on = await pencil(); await rest();
    check('while the pencil shows on the Main Bot\'s picture in the panel, the Labrador\'s eyes and nose are hidden (control: both the other way with the pointer away)', JSON.stringify(clear) === JSON.stringify({ rest: { pencil: 0, dog: [1, 1, 1] }, on: { pencil: 1, dog: [1, 1, 0] } }), clear);

    put({ colour: 'Blue' });
    await show(mainId, mainName);
    const tinted = await places();
    check('with only a colour chosen, all five draw the Labrador in that colour (control: another line colour than before)', every(tinted, (v) => v.is === 'dog' && v.line === tinted.tile.line && v.line !== none.tile?.line), tinted);

    put({ shape: 'heart', colour: 'Blue' });
    await show(mainId, mainName);
    const chosen = await places();
    check('with a blue heart chosen for the Main Bot, all five draw the blue heart', every(chosen, (v) => v.is === 'heart' && v.d === HEART && v.fill === BLUE), chosen);

    // Away: the Main Bot ends a turn while another bot is open and the window has no focus for two minutes.
    put({});
    await show(plain.id, plain.name);
    await ev(() => { window.__focused = true; document.hasFocus = () => window.__focused; window.__realNow = Date.now.bind(Date); window.__skew = 0; Date.now = () => window.__realNow() + window.__skew; window.dispatchEvent(new Event('focus')); });
    await ev(() => { window.__focused = false; window.dispatchEvent(new Event('blur')); });
    const works = async () => (await live()).tiles.some((t) => t.startsWith(mainName) && t.includes('Working'));
    flip(SID, 'working'); await until(works, 5000, 'Working').catch(() => {});
    flip(SID, 'idle'); await until(async () => !(await works()), 5000, 'the end of the turn').catch(() => {}); await wait(300);
    await ev(() => { window.__skew += 130000; window.__focused = true; window.dispatchEvent(new Event('focus')); });
    await until(() => ev(() => !!document.querySelector('.away-bot')), 5000, 'the away card').catch(() => {});
    const away = await drawn({ away: '.away-bot' });
    check('While you were away draws the Main Bot as the Labrador', every(away, (v) => v.is === 'dog' && v.px % 1 === 0), away);

    // The turn, on a bot with no look: its tile, then its picture in the panel.
    await show(plain.id, plain.name);
    const face = (sel) => ev((sel) => {
      const f = document.querySelector(`${sel} .face`), s = getComputedStyle(f), m = new DOMMatrix(s.transform), b = f.getBoundingClientRect();
      return { angle: Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI), box: [Math.round(b.width), Math.round(b.height)], opacity: Number(s.opacity), turning: f.getAnimations().some((a) => a.transitionProperty === 'transform') };
    }, sel);
    // The page notes each turn as it starts, with its length, so a slow run cannot miss one: the running transition's,
    // or the style's own if it is over by then. One listener at a time, gone when the turn is read.
    const note = (sel) => ev((sel) => {
      const f = document.querySelector(`${sel} .face`);
      window.__noted?.abort(); window.__noted = new AbortController(); window.__turns = [];
      f.addEventListener('transitionrun', (e) => {
        if (e.target !== f || e.propertyName !== 'transform') return;
        window.__turns.push(f.getAnimations().find((a) => a.transitionProperty === 'transform')?.effect.getComputedTiming().duration ?? Math.round(parseFloat(getComputedStyle(f).transitionDuration) * 1000));
      }, { signal: window.__noted.signal });
    }, sel);
    const still = async (sel) => { await wait(100); await until(async () => !(await face(sel)).turning, 3000, 'the turn to end').catch(() => {}); return face(sel); };
    const turn = async (sel, over) => {
      await note(sel);
      const out = { before: await still(sel) };
      await mouse('mouseMoved', ...over); out.on = await still(sel);
      await rest(); out.after = await still(sel);
      out.ms = await ev(() => { const t = window.__turns; window.__noted.abort(); delete window.__noted; delete window.__turns; return t; });
      return out;
    };
    const turns = (t) => t.before.angle === -14 && t.on.angle === 0 && t.after.angle === -14 && JSON.stringify(t.ms) === '[250,250]';
    const TILE = ".rail-list .rail-tile[aria-current='page']", PANEL = '.who-face';
    const tile = await turn(TILE, await at(TILE));
    check(`pointing at ${plain.name}'s tile turns its tilted picture upright in 0.25 s, and it turns back after`, turns(tile) && tile.on.opacity === 1, tile);
    const panel = await turn(PANEL, await at(PANEL));
    check(`pointing at ${plain.name}'s picture in the panel turns it upright too, 52 x 52, and darkens it behind the pencil, and both go back after`, turns(panel) && panel.on.box.join() === '52,52' && panel.on.opacity === 0.18 && panel.after.opacity === 1, panel);
    const dog = await turn('.rail-main .rail-tile', await at('.rail-main .rail-tile'));
    check('control: the Labrador, not tilted, does not move under the pointer', [dog.before, dog.on, dog.after].every((x) => x.angle === 0) && dog.ms.length === 0, dog);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const calm = [await turn(TILE, await at(TILE)), await turn(PANEL, await at(PANEL))];
    check('with reduced motion neither picture turns, and the panel\'s still darkens', calm.every((t) => t.on.angle === -14 && t.ms.length === 0) && calm[1].on.opacity === 0.18, calm);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    if (kept === undefined) stub.prefs.delete(key); else stub.prefs.set(key, kept);
    stub.sessions = keptSessions; stub.rowsBy.delete(SID); stub.stateBy.delete(SID);
    await ev(() => { try { sessionStorage.removeItem('barkbot.away'); } catch {} if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
