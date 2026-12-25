// Voice in one place, as Grok Bot 1.11.1 has it (decision 0014, scripts/lib/grok-1.11.1.mjs voice-row): the
// panel has one row, Voice, reading the voice's name, and a press on it opens one window with three parts:
// Speed (a track with seven stops, filled up to its thumb, and its value), the voices (two to a row, a name,
// two words and Play on each, each bot's picture on the voice it uses) and Language, its last row.
// Before, the panel had two rows ("Helix 1.0x" and Language) with a window each. Gate A scores the boxes; this
// holds what it cannot see (the stops, the lines, the picture, that it opens at once) and what a person does:
// a voice, a speed and a language chosen by pointer are there after a reload; Escape leaves the Language list
// first, then the window, and the focus goes back each time.
// Controls: the window is not there before the press; the picks are read against what the row said before them.
import { LANGUAGE, VOICE, voiceCard } from './voice-card.mjs';

export async function voiceWindow(run) {
  const { ev, key, page, stub, bot } = run;
  // Motion is asked for, whatever the computer says (the hosted macOS runner reports reduced motion), or
  // "stands still" would hold by itself.
  const motion = (features) => page.send('Emulation.setEmulatedMedia', { media: '', features });
  await motion([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  try {
    await steps(run);
  } finally {
    // The window shut (never an Escape with nothing open: that closes the panel), the kept picks gone and the
    // computer's own motion setting back, also after a failure.
    for (let i = 0; i < 2 && await ev(() => !!document.querySelector('[role=dialog][aria-label=Voice]')).catch(() => false); i++) await key('Escape').catch(() => {});
    stub.prefs.delete(keyOf(bot)); stub.prefs.delete(keyOf(BEA)); stub.prefs.delete(USUAL);
    await motion([]).catch(() => {});
  }
}
const USUAL = 'barkbot.voice.default';
const keyOf = (bot) => `barkbot.voice.${bot.id}`;
// The second bot of behaviour.mjs' two.
const BEA = { name: 'Bea', id: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e' };

async function steps({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, stub, bot, other = BEA }) {
  const { row, read } = voiceCard({ ev, until });
  const press = async (sel, at = 0.5) => {
    const p = await ev(([s, at]) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width * at, r.y + r.height / 2] : null; }, [sel, at]);
    if (p) await click(...p);
    return !!p;
  };
  const isUp = () => ev(() => !!document.querySelector('[role=dialog][aria-label=Voice]'));
  // Where a person is: the window, its list, and what has the focus.
  const now = () => ev(([voice, language]) => {
    const f = document.activeElement;
    return {
      window: !!document.querySelector('[role=dialog][aria-label=Voice]'),
      list: !!document.querySelector('[role=listbox][aria-label=Language]'),
      focus: f?.matches(voice) ? 'the Voice row' : f?.matches(language) ? 'Language' : f?.getAttribute('role') === 'option' ? `option ${f.textContent.trim()}` : f?.querySelector('.voice-name')?.textContent ?? f?.tagName ?? null,
    };
  }, [VOICE, LANGUAGE]);

  // ── The look, on the oracle's own window (1040 x 760) ──
  await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
  await until(() => ev((s) => !!document.querySelector(s), VOICE), 15000, 'the oracle scene').catch(() => {});
  await wait(300); // the page at rest before anything is measured
  const rows = await ev(() => {
    const card = document.querySelector('aside.details [data-picker="voice-picker"]')?.closest('ul');
    return { rows: [...(card?.children ?? [])].map((li) => li.innerText.replace(/\s+/g, ' ').trim()), language: document.querySelectorAll('aside.details [aria-label="Language"]').length, open: !!document.querySelector('[role=dialog][aria-label=Voice]') };
  });
  check('the panel\'s Voice chat card is one row, Voice, reading the voice\'s name alone (control: no window open yet)', JSON.stringify(rows.rows) === '["Voice Helix"]' && rows.language === 0 && !rows.open, rows);

  // The first frame the window is in, against 400 ms later: it stands still from the start.
  await ev(() => {
    window.__first = null;
    const see = () => {
      const w = document.querySelector('.voice-dialog');
      if (!w) return requestAnimationFrame(see);
      const r = w.getBoundingClientRect();
      window.__first = { box: [r.x, r.y, r.width, r.height], opacity: getComputedStyle(w.parentElement).opacity, moving: w.parentElement.getAnimations({ subtree: true }).length };
    };
    requestAnimationFrame(see);
  });
  await press(VOICE);
  await until(isUp, 3000, 'the Voice window').catch(() => {});
  await wait(400);
  const w = await ev(([voice, language]) => {
    const q = (s, of = document) => of.querySelector(s);
    const box = (e) => { const r = e?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom } : null; };
    const win = q('.voice-dialog');
    if (!win) return null;
    const grid = q('.voice-grid');
    // In the grid: the composer's Start voice chat button has the class `voice` too.
    const cards = [...document.querySelectorAll('.voice-grid .voice')];
    return {
      first: window.__first, win: box(win), row: box(q(voice)), radius: getComputedStyle(win).borderTopLeftRadius,
      speed: { row: box(q('.speed')), line: getComputedStyle(q('.speed')).borderBottomWidth, track: box(q('.slider-track')), fill: box(q('.slider-fill')), thumb: box(q('.slider-thumb')), value: q('.speed-value')?.textContent, stops: [...document.querySelectorAll('.slider-stop')].map((s) => ({ ...box(s), colour: getComputedStyle(s).backgroundColor, shown: s.checkVisibility({ opacityProperty: true, visibilityProperty: true }) })) },
      grid: { ...box(grid), scrolls: grid.scrollHeight > grid.clientHeight + 1, columns: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().x))).size },
      cards: cards.map((c) => ({ name: q('.voice-name', c)?.textContent, says: [...q('.voice-card', c).children].map((x) => x.textContent), play: !!q('button[aria-label^="Play the "]', c), picture: !!q('.voice-mark :is(svg, .face)', c), checked: q('[role=radio]', c)?.getAttribute('aria-checked') === 'true' })),
      language: { row: box(q('.voice-language')), line: getComputedStyle(q('.voice-language'), '::before').height, value: q(language)?.textContent.trim(), button: box(q(language)) },
    };
  }, [VOICE, LANGUAGE]);
  precondition('a press on the row opens the Voice window', !!w, { w });
  if (!w) return;
  const near = (a, b, tol = 1) => typeof a === 'number' && Math.abs(a - b) <= tol;
  check('the window is 300 x 425.5, 4 over the row\'s value with their right edges level, and stands still from its first frame',
    near(w.win.w, 300) && near(w.win.h, 425.5) && near(w.win.b, w.row.y - 4) && near(w.win.r, w.row.r) && !!w.first && w.first.moving === 0 && w.first.opacity === '1' && w.first.box.every((v, i) => near(v, [w.win.x, w.win.y, w.win.w, w.win.h][i], 0.1)), { win: w.win, row: w.row, first: w.first });
  // The stops' colours as drawn, not what they are marked as: two on the fill in one colour, five off it in another.
  const colours = w.speed.stops.map((x) => x.colour), clear = (c) => !c || c === 'transparent' || /[,/] ?0\)$/.test(c);
  const toldApart = w.speed.stops.every((x) => x.shown && !clear(x.colour)) && new Set(colours.slice(0, 2)).size === 1 && new Set(colours.slice(3)).size === 1 && colours[0] !== colours[3];
  const s = w.speed, mid = (b) => b.x + b.w / 2;
  check('Speed is its top row: seven stops evenly along the track, the thumb on the third at 1.0x, the blue filled up to it, the stops under the fill told apart, and a line below',
    s.value === '1.0x' && s.stops.length === 7 && s.stops.every((x, i) => near(mid(x), s.track.x + 10 + (s.track.w - 20) * i / 6, 0.6)) && near(mid(s.thumb), mid(s.stops[2]), 0.6) && near(s.fill.x, s.track.x) && near(s.fill.r, s.thumb.r) && toldApart && s.line === '1px' && near(s.row.b, w.win.y + 55), s);
  check('the voices are a grid two to a row that scrolls under it: each a name, two words and Play, nothing more; the bot\'s own picture is on the picked one alone',
    w.grid.columns === 2 && w.grid.scrolls && w.grid.y >= s.row.b && w.cards.length >= 28 && w.cards.every((c) => c.says.length === 2 && c.says.every(Boolean) && c.play && c.picture === c.checked) && w.cards.filter((c) => c.checked).map((c) => c.name).join() === 'Helix', { grid: w.grid, odd: w.cards.filter((c) => c.says.length !== 2 || !c.play || c.picture !== c.checked) });
  check('Language is its last row, under a line, with its value',
    w.language.value === 'Auto-detect' && near(w.language.row.y, w.grid.b, 0.6) && near(w.language.row.b, w.win.b, 0.6) && w.language.line === '1px' && w.language.button.r < w.win.r && w.language.button.b < w.win.b, w.language);
  await key('Escape'); await wait(100);

  // ── What a person does, on the live page, with a reload after ──
  const mine = keyOf(bot);
  stub.prefs.delete(mine); stub.prefs.delete(USUAL);
  const load = async () => {
    await open(`${base}/?bot=${bot.id}`); await windowFocus(true);
    await until(async () => (await ev((n) => document.querySelector('.bot-pill [role=heading]')?.textContent === n, bot.name)) && !!(await row()), 15000, `${bot.name}'s page`).catch(() => {});
    await wait(300);
  };
  await load();
  const before = await read();
  precondition('control: with nothing kept the row reads Helix, its window 1.0x and Auto-detect', before.voice === 'Helix' && before.speed === '1.0x' && before.language === 'Auto-detect', before);

  await press(VOICE); await until(isUp, 3000, 'the Voice window').catch(() => {}); await wait(100);
  const opened = await now();
  // Eve's card, then the track's right end, by pointer.
  await ev(() => { const c = [...document.querySelectorAll('.voice-grid .voice')].find((v) => v.querySelector('.voice-name')?.textContent === 'Eve'); c?.scrollIntoView({ block: 'nearest' }); c?.querySelector('.voice-name')?.setAttribute('data-test-eve', ''); });
  await press('[data-test-eve]'); await wait(150);
  await press('.slider-track', 0.98); await wait(150);
  const picked = { ...(await read()), window: await isUp(), picture: await ev(() => [...document.querySelectorAll('.voice-grid .voice')].filter((v) => v.querySelector('.voice-mark')).map((v) => v.querySelector('.voice-name').textContent)) };
  check('opened with a press the focus is on the picked voice; a press on Eve and one at the track\'s right end read Eve in the row and 2.0x, the bot\'s picture goes to Eve, and the window stays',
    opened.focus === 'Helix' && picked.voice === 'Eve' && picked.speed === '2.0x' && picked.checked.join() === 'Eve' && picked.picture.join() === 'Eve' && picked.window, { opened, picked });

  await press(LANGUAGE); await wait(200);
  const list = { ...(await now()), over: await ev(() => { const l = document.querySelector('.language-picker')?.getBoundingClientRect(), b = document.querySelector('.voice-dialog [role=combobox]')?.getBoundingClientRect(); return l && b ? { gap: b.top - l.bottom, right: b.right - l.right, top: l.top } : null; }) };
  await key('Escape'); await wait(150);
  const left = await now();
  check('Language opens its list 4 over its value, right edges level, on Auto-detect; Escape closes the list alone and the focus is back on Language',
    list.window && list.list && list.focus === 'option Auto-detect' && !!list.over && near(list.over.gap, 4, 0.6) && near(list.over.right, 0, 0.6) && list.over.top >= 0 && left.window && !left.list && left.focus === 'Language', { list, left });

  await press(LANGUAGE); await wait(200);
  await ev(() => { const o = [...document.querySelectorAll('[role=option]')].find((x) => x.textContent.trim() === 'Danish'); o?.scrollIntoView({ block: 'nearest' }); o?.setAttribute('data-test-danish', ''); });
  await press('[data-test-danish]'); await wait(200);
  const danish = { ...(await now()), language: (await read()).language };
  await key('Escape'); await wait(150);
  const closed = await now();
  check('a press on Danish closes the list, Language reads Danish with the focus and the window stays; Escape then closes the window and the focus is back on the Voice row',
    danish.window && !danish.list && danish.focus === 'Language' && danish.language === 'Danish' && !closed.window && closed.focus === 'the Voice row', { danish, closed });

  // The row again closes the whole window, also with the list open; so does a press outside.
  await press(VOICE); await wait(200); await press(LANGUAGE); await wait(200);
  const both = await now();
  await press(VOICE); await wait(200);
  const again = await now();
  await press(VOICE); await wait(200);
  const third = await now();
  await press('main .transcript, main [role=log]', 0.02); await wait(200);
  const outside = await now();
  check('with the list open a press on the Voice row closes list and window, and a press outside the window closes it (control: each was open before)', both.window && both.list && !again.window && !again.list && third.window && !outside.window, { both, again, third, outside });

  await until(() => { const p = stub.prefs.get(mine); return p?.voice === 'Eve' && p?.speed === 2 && p?.language === 'Danish'; }, 5000, 'the saves').catch(() => {});
  await load();
  const after = await read();
  check('after a reload the row reads Eve and its window 2.0x and Danish (control: Helix, 1.0x and Auto-detect before the picks)', after.voice === 'Eve' && after.speed === '2.0x' && after.language === 'Danish' && after.checked.join() === 'Eve', { after, kept: stub.prefs.get(mine) });

  // Every bot's picture is on the voice it uses (Liora kept for Bea): in the place the open bot's has on its own card, with no ring.
  const yours = keyOf(other);
  const faces = async () => {
    await press(VOICE); await until(isUp, 3000, 'the Voice window').catch(() => {});
    await until(() => ev(() => !!document.querySelector('.voice-others')), 5000, "the other bots' pictures").catch(() => {});
    const seen = await ev(() => Object.fromEntries([...document.querySelectorAll('.voice-grid .voice')].filter((v) => v.querySelector('.voice-mark, .voice-others')).map((v) => {
      const at = v.getBoundingClientRect(), r = v.querySelector('.voice-mark > *, .voice-others > *').getBoundingClientRect(), under = v.querySelector('.voice-others > *')?.getBoundingClientRect();
      return [v.querySelector('.voice-name').textContent, { first: [r.x - at.x, r.y - at.y, r.width, r.height].map((n) => Math.round(n)), others: v.querySelector('.voice-others')?.getAttribute('aria-label') ?? null, ring: v.querySelector('[role=radio]').getAttribute('aria-checked') === 'true' }];
    })));
    await press(VOICE); await wait(150);
    return seen;
  };
  stub.prefs.set(yours, { voice: 'Liora', speed: 1, language: 'Auto-detect' });
  await load();
  const apart = await faces();
  stub.prefs.set(yours, { voice: 'Eve', speed: 1, language: 'Auto-detect' });
  await load();
  const together = await faces();
  check(`${other.name}'s picture is on Liora, the voice kept for it, where ${bot.name}'s is on Eve, and the ring is on Eve alone; with both on Eve they stand on that card and none is on Liora`,
    apart.Eve?.ring && !!apart.Liora && !apart.Liora.ring && apart.Liora.others?.includes(other.name) && JSON.stringify(apart.Liora.first) === JSON.stringify(apart.Eve.first) && together.Eve?.ring && together.Eve.others?.includes(other.name) && !together.Liora, { apart, together });
}
