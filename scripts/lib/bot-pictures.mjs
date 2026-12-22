// A bot has the same picture everywhere it appears. Before, only the rail drew the Main Bot's Labrador; the name
// pill, the panel, the computer card, the hover preview and the away card drew the grey square of a bot with no
// look, and the computer card drew it whatever the bot had. The page is the live one: the Main Bot open, first with
// no look on its record, then with a colour, then with a shape and a colour. (Settings' bot list has no Main Bot row.)
// That a tilted picture turns upright under the pointer is interactions.mjs's (its `upright` rows). Here is the rest
// of that turn: it takes 0.25 s and goes back after, on its tile and in the panel, where the picture also darkens
// behind the pencil (Grok 1.11.1, 119 to 36); the Labrador, not tilted, does not move; with reduced motion nothing turns.
const HEART = 'M18 31L6 19a7 7 0 0 1 12-9 7 7 0 0 1 12 9z';
const BLUE = 'rgb(24, 132, 252)';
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
  // What a place draws: the dog (its line's colour, and how many px one stitch is), a shape, or the plain square.
  const drawn = (where) => ev((where) => Object.fromEntries(Object.entries(where).map(([k, sel]) => {
    const el = document.querySelector(sel);
    if (!el) return [k, null];
    const dog = el.querySelector('.face-main svg.mark'), shape = el.querySelector('svg.face-looks');
    const at = dog ?? shape, size = at ? at.getBoundingClientRect().width : null;
    if (dog) return [k, { is: 'dog', size, px: Math.round(dog.getScreenCTM().a * 2 * 100) / 100, line: getComputedStyle(dog.querySelectorAll('path')[1]).fill }];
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
  const every = (seen, ok) => Object.entries(seen).every(([k, v]) => !!v && Math.round(v.size) === SIZES[k] && ok(v));
  try {
    stub.sessions = [...keptSessions, session(SID)]; stub.rowsBy.set(SID, [{ seq: 1, role: 'user', source_markdown: 'plums please' }, { seq: 2, role: 'assistant', source_markdown: 'Here are the plums.' }]);

    put({});
    await show(mainId, mainName);
    const none = await places();
    check('with the Main Bot open and no look chosen, its tile, name pill, panel, computer card and preview all draw the Labrador, none the grey square, each stitch a whole number of px', every(none, (v) => v.is === 'dog' && v.px >= 1 && v.px % 1 === 0 && v.line === none.tile.line), none);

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
    const at = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    const face = (sel) => ev((sel) => {
      const f = document.querySelector(`${sel} .face`), s = getComputedStyle(f), m = new DOMMatrix(s.transform), turn = f.getAnimations().find((a) => a.transitionProperty === 'transform');
      return { angle: Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI), ms: turn ? turn.effect.getComputedTiming().duration : 0, opacity: Number(s.opacity) };
    }, sel);
    const turn = async (sel, over) => {
      const out = { before: await face(sel) };
      await mouse('mouseMoved', ...over); await until(async () => (await face(sel)).ms > 0, 300, 'the turn').catch(() => {});
      out.start = await face(sel); await wait(450); out.on = await face(sel);
      await rest(); out.after = await face(sel);
      return out;
    };
    const turns = (t) => t.before.angle === -14 && t.start.ms === 250 && t.after.angle === -14;
    const TILE = ".rail-list .rail-tile[aria-current='page']", PANEL = '.who-face';
    const tile = await turn(TILE, await at(TILE));
    check(`the picture on ${plain.name}'s tile takes 0.25 s to turn under the pointer, and it turns back after`, turns(tile) && tile.on.opacity === 1, tile);
    const panel = await turn(PANEL, await at(PANEL));
    check(`${plain.name}'s picture in the panel takes 0.25 s too and darkens behind the pencil, and both go back after`, turns(panel) && panel.on.opacity === 0.2 && panel.after.opacity === 1, panel);
    const dog = await turn('.rail-main .rail-tile', await at('.rail-main .rail-tile'));
    check('control: the Labrador, not tilted, does not move under the pointer', [dog.before, dog.start, dog.on, dog.after].every((x) => x.angle === 0 && x.ms === 0), dog);
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const still = [await turn(TILE, await at(TILE)), await turn(PANEL, await at(PANEL))];
    check('with reduced motion neither picture turns, and the panel\'s still darkens', still.every((t) => t.on.angle === -14 && t.start.ms === 0) && still[1].on.opacity === 0.2, still);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
    if (kept === undefined) stub.prefs.delete(key); else stub.prefs.set(key, kept);
    stub.sessions = keptSessions; stub.rowsBy.delete(SID); stub.stateBy.delete(SID);
    await ev(() => { if (window.__realNow) Date.now = window.__realNow; delete window.__realNow; delete document.hasFocus; }).catch(() => {});
  }
}
