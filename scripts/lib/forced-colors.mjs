// Two idle bots with the same face. The third pinned bot has both activity marks. Move the
// keyboard first, then open the other conversation, then take the focus off the bot tiles.
async function railSelection({ check, precondition, ev, open, base, until, page }) {
  const media = (forced, theme) => page.send('Emulation.setEmulatedMedia', { media: '', features: [
    { name: 'forced-colors', value: forced ? 'active' : 'none' }, { name: 'prefers-color-scheme', value: theme },
    { name: 'prefers-reduced-motion', value: 'reduce' },
  ] });
  const key = async (key, vk) => {
    const event = { key, code: key, windowsVirtualKeyCode: vk };
    try { await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: key === 'Enter' ? '\r' : '' }); }
    finally { await page.send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }); }
  };
  const read = () => ev(() => {
    const probe = document.createElement('span');
    probe.style.cssText = 'forced-color-adjust: none; color: CanvasText; background: Canvas';
    document.body.append(probe);
    try {
      const box = (e, r) => { const b = e.getBoundingClientRect(); return [b.x - r.x, b.y - r.y, b.width, b.height]; };
      const tiles = [...document.querySelectorAll('.rail-tile:not(.rail-me)')].map((e) => {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e), bar = getComputedStyle(e, '::after');
        return {
          id: e.closest('[data-bot]')?.dataset.bot ?? 'main', current: e.getAttribute('aria-current'), focus: e === document.activeElement,
          visible: e.contains(document.elementFromPoint(r.x + 27, r.y + 48)) && s.visibility === 'visible' && s.opacity === '1' && s.position === 'relative',
          box: [r.x, r.y, r.width, r.height], fill: s.backgroundColor,
          ring: e.matches(':focus-visible') && s.outlineStyle === 'solid' && s.outlineWidth === '2px' && s.outlineOffset === '-2px'
            && s.outlineColor !== 'rgba(0, 0, 0, 0)' && s.outlineColor !== getComputedStyle(probe).backgroundColor,
          dots: [...e.querySelectorAll('.unread, .rail-waiting')].map((d) => [d.className, ...box(d, r)]),
          bar: bar.content === 'none' ? null : [bar.content, bar.position, bar.left, bar.bottom, bar.width, bar.height,
            bar.backgroundColor, bar.visibility, bar.opacity, bar.display, bar.forcedColorAdjust],
        };
      });
      return { width: innerWidth, theme: document.documentElement.dataset.theme, forced: matchMedia('(forced-colors: active)').matches,
        text: getComputedStyle(probe).color, ground: getComputedStyle(probe).backgroundColor, tiles,
        heading: document.querySelector('.bot-pill [role=heading]')?.textContent,
        away: document.activeElement.matches(innerWidth === 390 ? '.rail-icon[aria-label="New Bot"]' : '.convo-head .bot-pill') };
    } finally { probe.remove(); }
  });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const layout = (v) => v.tiles.map((t) => [t.box, t.dots]);
  const current = (v, id) => v.heading === id && v.tiles.map((t) => t.id).join() === 'main,Ada,Bea,Cal'
    && v.tiles.every((t) => t.current === (t.id === id ? 'page' : null));
  const shown = (v) => v.tiles.length === 4 && v.tiles.every((t) => t.visible && t.box[2] === 54 && t.box[3] === 54);
  const drawer = async (id) => {
    await until(() => ev(() => document.querySelector('.app[data-panel=closed] .convo-head .rail-toggle[aria-expanded=false]')?.offsetWidth > 0
      && getComputedStyle(document.querySelector('aside.rail')).visibility === 'hidden'), 10000, 'closed Bots drawer');
    const from = await read();
    precondition('Bots is closed on ' + id, current(from, id) && from.tiles.every((t) => !t.visible), from);
    await ev(() => document.querySelector('.convo-head .rail-toggle').click());
    await until(async () => { const v = await read(); return shown(v) && v.tiles.some((t) => t.id === id && t.focus); }, 10000, 'drawer focused on ' + id);
  };
  try {
    for (const width of [900, 390]) for (const theme of ['dark', 'light']) {
      const where = width + ' ' + theme;
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 0, mobile: false });
      await media(false, theme);
      await open(base + '/gate/oracle-turn-1040');
      // As in library-top.mjs, use the dev page's own React to give Shell live state.
      await ev(async (theme) => {
        const src = await (await fetch('/src/gate/behaviour.tsx')).text();
        const dep = async (name) => { const m = await import(new RegExp('"([^"]*/' + name + '\\.js[^"]*)"').exec(src)[1]); return m.default ?? m; };
        const [{ Shell }, { oracle }, { jsxDEV }, { createRoot }] = [await import('/src/components/Shell.tsx'), await import('/src/gate/scenes/oracle.ts'), await dep('react_jsx-dev-runtime'), await dep('react-dom_client')];
        const bots = [oracle.bots[0], ...['Ada', 'Bea', 'Cal'].map((id) => ({ id, name: id }))];
        document.documentElement.dataset.theme = theme;
        document.body.innerHTML = '<div id="rail-test"></div>';
        createRoot(document.getElementById('rail-test')).render(jsxDEV(Shell, { scene: { ...oracle, bots, active: 'Ada' }, unreadBots: ['Cal'], waitingBots: ['Cal'] }));
      }, theme);
      await until(async () => current(await read(), 'Ada'), 15000, where + ' Ada open');
      if (width === 390) await drawer('Ada');
      const plain = await read(), wash = theme === 'dark' ? 'rgba(245, 245, 245, 0.08)' : 'rgba(17, 17, 17, 0.08)';
      precondition(where + ' two idle bots and both dots on Cal', shown(plain) && !plain.forced && plain.width === width && plain.theme === theme
        && same(plain.tiles.map((t) => t.dots), [[], [], [], [['unread', 35, 35, 8, 8], ['rail-waiting', 35, 11, 8, 8]]]), plain);
      check(where + ' control: only Ada has the captured wash and no tile has an underline',
        plain.tiles.every((t) => !t.bar && t.fill === (t.id === 'Ada' ? wash : 'rgba(0, 0, 0, 0)')), plain);
      await media(true, theme);
      await until(async () => (await read()).forced, 5000, 'forced colours on the rail');
      const inspect = async (id, focus) => {
        const v = await read();
        precondition(where + ' open ' + id + ', focus on ' + focus, v.forced && v.theme === theme && v.width === width && current(v, id)
          && shown(v) && (focus === 'another control' ? v.away : v.tiles.some((t) => t.id === focus && t.focus)), v);
        check(where + ' control: the tiles and both dots stay put and the keyboard alone has its ring',
          same(layout(v), layout(plain)) && v.tiles.every((t) => t.ring === (t.id === focus)), v);
        const mark = ['""', 'absolute', '18px', '4px', '18px', '3px', v.text, 'visible', '1', 'block', 'none'];
        check(where + ' forced colours: only ' + id + ' is underlined with focus on ' + focus,
          v.text !== v.ground && v.tiles.every((t) => t.id === id ? same(t.bar, mark) && t.fill !== v.text : !t.bar), v);
        return v;
      };
      await ev(() => document.querySelector('.rail-main .rail-tile').focus());
      const start = await read();
      precondition(where + ' main focused before Down, Ada open', current(start, 'Ada') && start.tiles[0].focus && shown(start), start);
      await key('ArrowDown', 40);
      await inspect('Ada', 'Ada');
      await key('ArrowDown', 40);
      const before = await inspect('Ada', 'Bea');
      precondition(where + ' Bea has no underline before Enter', !before.tiles[2].bar, before);
      await key('Enter', 13);
      await until(async () => current(await read(), 'Bea'), 10000, where + ' Bea to open');
      if (width === 390) await drawer('Bea');
      // Leaving the drawer closes it. There, put the focus on its New Bot button instead.
      await ev(() => document.querySelector(innerWidth === 390 ? '.rail-icon[aria-label="New Bot"]' : '.convo-head .bot-pill').focus());
      await inspect('Bea', 'another control');
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}

// In forced-colours mode (Windows contrast themes) backgrounds and shadows are dropped, so a Settings
// switch's on and off, the picked swatch's ring, the picked shape's wash and the picked voice card's
// wash all vanish. A @media (forced-colors: active) block (settings.css, overlays.css, voice.css)
// gives the switch a rule and a text-colour knob, and outlines the picked swatch, shape and voice.
// A Black bot's knob, and the light theme's, take the text colour as every knob does, or they are lost on the track; and
// a Black shape's eyes are not its own colour.
// Control: with no forced colours the switch has no border and the picks no outline, as captured.
// The composer (composer.css) keeps a border on its round buttons and a waiting file card.
// The picture viewer (viewer.css) outlines its shown thumb and keeps a border on its buttons.
// The transcript (transcript.css) keeps an edge on each bubble, yours a Highlight one, and the working line's words a colour.
// What is picked by its ground alone (an answer's letter, a tab, a section, a found setting, a text size, a filter: base.css) is
// filled with the system's own pair, and the keyboard's ring still stands round it. An unread bot has a round dot, a waiting one a
// square with an edge (rail.css), the dots on Bots and Jump to latest are seen (phone.css, transcript.css), and Mark up's pens
// keep their colours (viewer.css). Control for each: its look with no forced colours, and its place and size with them.
// The pages are the oracle scenes /gate/oracle-settings, -new-bot-dialog, -voice-picker, -file-waiting, -picture-viewer, -turn-1040,
// -edit-avatar and -connect-apps, and the same Shell with a live conversation in it, drawn on the dev server's page by its own React.
export async function forcedColors({ check, precondition, ev, open, base, until, wait, page }) {
  const forced = (on) => page.send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'forced-colors', value: on ? 'active' : 'none' }] });
  const switches = () => ev(() => {
    const one = (checked) => {
      const s = document.querySelector(`.set-switch[aria-checked='${checked}']`), k = s?.querySelector('span');
      if (!s || !k) return null;
      const cs = getComputedStyle(s), ks = getComputedStyle(k);
      return { border: parseFloat(cs.borderTopWidth), style: cs.borderTopStyle, knobX: k.getBoundingClientRect().left - s.getBoundingClientRect().left, knob: ks.backgroundColor };
    };
    return { forced: matchMedia('(forced-colors: active)').matches, on: one('true'), off: one('false') };
  });
  const outline = (sel) => ev((sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const cs = getComputedStyle(e);
    return { forced: matchMedia('(forced-colors: active)').matches, style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  }, sel);
  const shown = (v) => !!v && v.style !== 'none' && v.width > 0;
  const seen = (c) => !!c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c);
  const PICKS = { swatch: ".swatch[aria-pressed='true']", shape: ".shape-btn[aria-pressed='true']" };
  const VOICE = ".voice-card[aria-checked='true']";

  // Reads until `ok` holds and gives the last reading back, so a wait that runs out is a red in the check that takes it.
  const when = async (read, ok, ms = 15000) => { for (const end = Date.now() + ms; ;) { const v = await read(); if (ok(v) || Date.now() > end) return v; await wait(100); } };
  // Every element of the two selectors: its paint, and its box from its parent's corner. `sys`: the system's own colours.
  const paint = (on, off) => ev(([on, off]) => {
    const probe = document.createElement('span'); probe.style.cssText = 'forced-color-adjust: none; color: HighlightText; background-color: Highlight; border: 1px solid Canvas; outline: 1px solid CanvasText'; document.body.append(probe);
    const p = getComputedStyle(probe), sys = { fill: p.backgroundColor, ink: p.color, ground: p.borderTopColor, text: p.outlineColor };
    probe.remove();
    const all = (q) => [...document.querySelectorAll(q)].map((e) => {
      const cs = getComputedStyle(e), r = e.getBoundingClientRect(), b = e.parentElement.getBoundingClientRect();
      return { fill: cs.backgroundColor, ink: cs.color, shadow: cs.boxShadow, edge: `${cs.borderTopStyle} ${cs.borderTopWidth} ${cs.borderTopColor}`, corner: parseFloat(cs.borderTopLeftRadius), box: [r.x - b.x, r.y - b.y, r.width, r.height].map((v) => Math.round(v * 10) / 10) };
    });
    return { forced: matchMedia('(forced-colors: active)').matches, moving: document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity), sys, on: all(on), off: all(off) };
  }, [on, off]);
  const themed = async (theme, run) => {
    const was = await ev((t) => { const e = document.documentElement, was = e.getAttribute('data-theme'); e.setAttribute('data-theme', t); return was; }, theme);
    try { return await run(); } finally { await ev((was) => (was === null ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', was)), was); }
  };
  // One place: `n` elements at `on` and at least one at `off`. First as it is with no forced colours (`plain`), then `good` with them, in both themes.
  const place = async (name, { on, n = 1, off, plain, good, says }) => {
    const there = (v) => v.on.length === n && v.off.length > 0 && !v.moving && v.on.concat(v.off).every((e) => e.box[2] > 0 && e.box[3] > 0);
    await forced(false);
    const before = await themed('dark', () => when(() => paint(on, off), (v) => there(v) && !v.forced));
    precondition(`${name}: ${n} there, and another to tell it from, with no forced colours`, there(before) && !before.forced, before);
    check(`control: with no forced colours ${name} looks as it did`, plain(before), before);
    await forced(true);
    const holds = (v) => v.forced && there(v) && v.sys.fill !== v.sys.ground && v.sys.ink !== v.sys.fill && v.sys.text !== v.sys.ground && good(v);
    const after = {};
    for (const theme of ['dark', 'light']) after[theme] = await themed(theme, () => when(() => paint(on, off), holds, 3000));
    check(`forced colours: ${says}, in both themes`, Object.values(after).every(holds), after);
    const boxes = (v) => JSON.stringify([v.on, v.off].map((l) => l.map((e) => e.box)));
    check(`control: forced colours neither move ${name} nor change its size`, Object.values(after).every((v) => v.forced && there(v) && boxes(v) === boxes(before)), { before, after });
  };
  const picked = (name, on, off, fill, n = 1) => place(name, { on, off, n, says: `${name} is filled with the system's own pair for what is picked, and no other is`,
    plain: (v) => v.on.every((e) => e.fill === fill) && v.off.every((e) => e.fill !== fill),
    good: (v) => v.on.every((e) => e.fill === v.sys.fill && e.ink === v.sys.ink) && v.off.every((e) => e.fill !== v.sys.fill) });
  // The keyboard on a picked control, forced colours on: Shift+Tab off it and Tab back, so the ring is the keyboard's. It is on the
  // control before the first key and off it before the second: a key that does nothing is a red, not a focus that was there already.
  const ringed = async (name, on) => {
    const tab = async (modifiers) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers }); };
    const look = () => ev((q) => { const e = document.querySelector(q), cs = getComputedStyle(e); return { on: document.activeElement === e, held: document.activeElement === e && e.matches(':focus-visible'), ring: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, offset: cs.outlineOffset }; }, on);
    await ev((q) => document.querySelector(q).focus(), on);
    const from = await look();
    precondition(`the focus is on ${name} before Shift+Tab`, from.on, from);
    await tab(8);
    const off = await when(look, (v) => !v.on, 5000);
    precondition(`Shift+Tab has taken the focus off ${name}, before Tab`, !off.on, off);
    await tab(0);
    const at = await when(look, (v) => v.held, 5000), { sys, on: [own] } = await paint(on, on);
    precondition(`Tab has put the keyboard on ${name}`, at.held, at);
    check(`forced colours: with the keyboard on it ${name} keeps its fill, and the ring stands round it in the text's colour on a rim of the ground`,
      at.ring === `solid 2px ${sys.text}` && at.offset === '1px' && own.fill === sys.fill && sys.fill !== sys.text && own.shadow === `${sys.ground} 0px 0px 0px 4px`, { at, sys, own });
  };
  // The Shell with what only the live page has: a question of several choices, a conversation to scroll, two bots unread (one of them
  // the open one) and one waiting unless `waiting` says none, and Settings with its search and text sizes. (library-top.mjs draws the same way.)
  const live = async (overlay, waiting = ['Bea']) => {
    await open(`${base}/gate/oracle-turn-1040`);
    await ev(async ([overlay, waiting]) => {
      const [src, { Shell }, { Transcript }, { oracle }] = [await (await fetch('/src/gate/behaviour.tsx')).text(), await import('/src/components/Shell.tsx'), await import('/src/components/Transcript.tsx'), await import('/src/gate/scenes/oracle.ts')];
      const dep = async (name) => { const m = await import(new RegExp(`"([^"]*/${name}\\.js[^"]*)"`).exec(src)[1]); return m.default ?? m; };
      const { jsxDEV } = await dep('react_jsx-dev-runtime'), { createRoot } = await dep('react-dom_client');
      const bubbles = Array.from({ length: 40 }, (_, i) => ({ key: `m${i}`, role: i % 2 ? 'assistant' : 'user', text: `Line ${i + 1}`, at: '2026-12-22T04:00:00.000Z' }));
      const ask = { id: 'fruits', what: 'ask you something', detail: null, answering: null, questions: [{ question: 'Which fruits?', header: null, multi: true, options: ['Apple', 'Pear', 'Plum'].map((label) => ({ label, description: null })) }] };
      const scene = { ...oracle, bots: [...oracle.bots, { id: 'Ada', name: 'Ada' }, { id: 'Bea', name: 'Bea' }], ...(overlay && { overlay, prefs: {}, onPref: () => {} }) };
      document.body.innerHTML = '<div id="live"></div>';
      createRoot(document.getElementById('live')).render(jsxDEV(Shell, { scene, unreadBots: ['Oracle', 'Ada'], waitingBots: waiting, transcript: jsxDEV(Transcript, { bot: 'Oracle', startedAt: null, bubbles, working: null, error: null, ask, onChoose: () => {}, of: { botId: 'Oracle', hostId: 'host' } }) }));
    }, [overlay, waiting]);
  };
  const HIDDEN = 'barkbot.hiddenBots';
  let hidden; // what this browser kept there, once it is read

  try {
    // Control: no forced colours, nothing changes.
    await forced(false);
    await open(`${base}/gate/oracle-settings`);
    await until(async () => { const s = await switches(); return !!s.on && !!s.off; }, 15000, 'Settings switches').catch(() => {});
    const plain = await switches();
    precondition('Settings is up with an on and an off switch', !!plain.on && !!plain.off && !plain.forced, plain);
    check('control: with no forced colours a switch has no border', plain.on.border === 0 && plain.off.border === 0, plain);

    await forced(true);
    await wait(150);
    const sw = await switches();
    precondition('forced colours are emulated', sw.forced, sw);
    check('forced colours: an on and an off switch each have a visible border and a visible knob, and their knobs sit apart',
      sw.on.border >= 1 && sw.on.style !== 'none' && sw.off.border >= 1 && sw.off.style !== 'none' && seen(sw.on.knob) && seen(sw.off.knob) && Math.abs(sw.on.knobX - sw.off.knobX) >= 8, sw);

    // The same for a Black bot (index.tsx: the overlay carries its colour) and in the light theme, whose rules weigh more.
    const knobs = {};
    for (const [name, black, theme] of [['black', true, 'dark'], ['light', false, 'light'], ['blackLight', true, 'light']]) {
      knobs[name] = await ev(([black, theme]) => {
        const o = document.querySelector('.overlay'), was = document.documentElement.getAttribute('data-theme');
        if (black) { o.dataset.knob = 'own'; o.style.setProperty('--accent', 'var(--black)'); o.style.setProperty('--knob', 'var(--on-black)'); }
        document.documentElement.setAttribute('data-theme', theme);
        const probe = document.createElement('span'); probe.style.cssText = 'forced-color-adjust: none; color: CanvasText; background-color: Canvas'; document.body.append(probe);
        const of = (checked) => getComputedStyle(document.querySelector(`.set-switch[aria-checked='${checked}'] > span`)).backgroundColor;
        const out = { on: of('true'), off: of('false'), text: getComputedStyle(probe).color, ground: getComputedStyle(probe).backgroundColor };
        probe.remove(); delete o.dataset.knob; o.style.removeProperty('--accent'); o.style.removeProperty('--knob');
        if (was === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', was);
        return out;
      }, [black, theme]);
    }
    check('forced colours: a Black bot\'s knobs, and the light theme\'s, are the text colour, never the ground\'s', Object.values(knobs).every((k) => k.text !== k.ground && k.on === k.text && k.off === k.text), knobs);

    await forced(false);
    await open(`${base}/gate/oracle-new-bot-dialog`);
    await until(async () => !!(await outline(PICKS.swatch)) && !!(await outline(PICKS.shape)), 15000, 'Create new Bot').catch(() => {});
    const before = { swatch: await outline(PICKS.swatch), shape: await outline(PICKS.shape) };
    precondition('Create new Bot is up with a picked swatch and shape', !!before.swatch && !!before.shape, before);
    check('control: with no forced colours the picked swatch and shape have no outline', !shown(before.swatch) && !shown(before.shape), before);
    await forced(true);
    await wait(150);
    const after = { swatch: await outline(PICKS.swatch), shape: await outline(PICKS.shape), other: await outline(".swatch[aria-pressed='false']") };
    check('forced colours: the picked swatch and shape are outlined, an unpicked swatch is not',
      after.swatch?.forced && shown(after.swatch) && shown(after.shape) && !!after.other && !shown(after.other), after);
    // Body and eyes, in the colour the dialog opens with, in Red and in Black; the body is the picked colour's own.
    const faces = () => ev(() => Object.fromEntries(['.new-bot-preview svg.shape', '.shape-btn svg.shape'].map((q) => { const s = document.querySelector(q); return [q, { body: getComputedStyle(s.querySelector('path')).fill, eyes: getComputedStyle(s.querySelector('.eyes')).fill }]; })));
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a) + 0.05, lum(b) + 0.05]; return Math.max(x, y) / Math.min(x, y); };
    const drawn = {};
    for (const colour of [null, 'Red', 'Black']) for (const theme of ['dark', 'light']) { // the opening colour first, in both, before any press
      await ev(([t, c]) => { document.documentElement.setAttribute('data-theme', t); if (c) document.querySelector(`.dialog.new-bot [aria-label="${c} character color"]`).click(); }, [theme, colour ?? 'Blue']);
      await wait(150);
      drawn[`${theme} ${colour ?? 'Blue, as it opens'}`] = await faces();
    }
    await ev(() => document.documentElement.removeAttribute('data-theme'));
    const own = { Blue: 'rgb(24, 132, 252)', Red: 'rgb(252, 44, 62)' };
    check('forced colours: a shape keeps its colour in the large preview as in the grid, and its eyes stand out from it, 3:1 or more, in both themes',
      Object.entries(drawn).every(([k, f]) => { const [a, b] = Object.values(f), c = own[k.split(' ')[1].replace(',', '')]; return a.body === b.body && (!c || a.body === c) && [a, b].every((x) => ratio(x.body, x.eyes) >= 3); }), drawn);

    await forced(false);
    await open(`${base}/gate/oracle-voice-picker`);
    await until(async () => !!(await outline(VOICE)), 15000, 'the voice picker').catch(() => {});
    const v0 = await outline(VOICE);
    precondition('the voice picker is up with a picked voice', !!v0, v0);
    check('control: with no forced colours the picked voice card has no outline', !shown(v0), v0);
    await forced(true);
    await wait(150);
    const v1 = { picked: await outline(VOICE), other: await outline(".voice-card[aria-checked='false']") };
    check('forced colours: the picked voice card is outlined, an unpicked one is not', v1.picked?.forced && shown(v1.picked) && !!v1.other && !shown(v1.other), v1);

    // The composer (oracle-file-waiting): its round buttons and a waiting file card keep an edge, a pressed mic a Highlight one.
    const composer = () => ev(() => {
      const edge = (e) => { if (!e) return null; const cs = getComputedStyle(e); return { width: parseFloat(cs.borderTopWidth), style: cs.borderTopStyle, color: cs.borderTopColor }; };
      const probe = document.createElement('span');
      probe.style.color = 'Highlight';
      document.body.append(probe);
      const highlight = getComputedStyle(probe).color;
      probe.remove();
      return { forced: matchMedia('(forced-colors: active)').matches, highlight,
        rounds: ['act', 'mic', 'send'].map((a) => edge(document.querySelector(`.composer .round-${a}`))),
        file: edge(document.querySelector('.attach-file-box')) };
    });
    const edged = (b) => !!b && b.width >= 1 && b.style !== 'none';
    await forced(false);
    await open(`${base}/gate/oracle-file-waiting`);
    await until(async () => { const c = await composer(); return c.rounds.every(Boolean) && !!c.file; }, 15000, 'the composer with a waiting file').catch(() => {});
    const c0 = await composer();
    precondition('the composer is up with its three round buttons and a waiting file card', c0.rounds.every(Boolean) && !!c0.file && !c0.forced, c0);
    check('control: with no forced colours the round buttons have no border', c0.rounds.every((b) => !edged(b)), c0);
    await forced(true);
    await wait(150);
    const c1 = await composer();
    precondition('forced colours are emulated on the composer', c1.forced, c1);
    check("forced colours: the composer's three round buttons and a waiting file card each have a visible border",
      c1.rounds.every(edged) && edged(c1.file), c1);
    await ev(() => document.querySelector('.composer .round-mic')?.setAttribute('aria-pressed', 'true'));
    await wait(50);
    const c2 = await composer();
    check('forced colours: a pressed mic has a Highlight border, an unpressed button does not',
      edged(c2.rounds[1]) && c2.rounds[1].color === c2.highlight && c2.rounds[0].color !== c2.highlight, c2);

    // The picture viewer (oracle-picture-viewer, at 2 of 5; viewer.css): the shown thumb is outlined, the
    // others are not, and Mark up, Download and Back to chat keep a border.
    const viewer = () => ev(() => {
      const line = (e) => { if (!e) return null; const cs = getComputedStyle(e); return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) }; };
      const edge = (e) => { const cs = getComputedStyle(e); return { width: parseFloat(cs.borderTopWidth), style: cs.borderTopStyle }; };
      return { forced: matchMedia('(forced-colors: active)').matches, on: line(document.querySelector('.viewer-thumb.on')),
        other: line(document.querySelector('.viewer-thumb:not(.on)')), rounds: [...document.querySelectorAll('.viewer-button')].map(edge) };
    });
    await forced(false);
    await open(`${base}/gate/oracle-picture-viewer`);
    await until(async () => { const v = await viewer(); return !!v.on && !!v.other && v.rounds.length === 3; }, 15000, 'the picture viewer').catch(() => {});
    const p0 = await viewer();
    precondition('the picture viewer is up with a shown thumb, another thumb and three buttons', !!p0.on && !!p0.other && p0.rounds.length === 3 && !p0.forced, p0);
    check('control: with no forced colours the shown thumb has no outline', !shown(p0.on), p0);
    await forced(true);
    await wait(150);
    const p1 = await viewer();
    precondition('forced colours are emulated on the viewer', p1.forced, p1);
    check("forced colours: the viewer's shown thumb has an outline the others lack, and its three buttons a visible border",
      shown(p1.on) && !!p1.other && !shown(p1.other) && p1.rounds.length === 3 && p1.rounds.every(edged), p1);

    try {
      await railSelection({ check, precondition, ev, open, base, until, page });
    } finally {
      // Drop the test Shell, including its theme and focus, and restore the plain transcript scene.
      await forced(false);
      await open(`${base}/gate/oracle-turn-1040`);
    }

    // The transcript (oracle-turn-1040; transcript.css): a reply bubble and yours keep edges of two colours,
    // and a working line's label (put in the column here; the live line needs a running turn) a colour of its own.
    const talk = () => ev(() => {
      const edge = (e) => { if (!e) return null; const cs = getComputedStyle(e); return { width: parseFloat(cs.borderTopWidth), style: cs.borderTopStyle, color: cs.borderTopColor }; };
      const col = document.querySelector('.column');
      let label = null;
      if (col) {
        const row = document.createElement('div'); row.className = 'working'; row.dataset.probe = '';
        const l = document.createElement('span'); l.className = 'work-label'; l.textContent = 'Thinking';
        row.append(l); col.append(row);
        label = getComputedStyle(l).color;
        row.remove();
      }
      return { forced: matchMedia('(forced-colors: active)').matches, bot: edge(document.querySelector('.bubble[data-role="assistant"]')), you: edge(document.querySelector('.bubble[data-role="user"]')), label };
    });
    await until(async () => { const t = await talk(); return !!t.bot && !!t.you; }, 15000, 'a reply bubble and yours').catch(() => {});
    const t0 = await talk();
    precondition('the transcript is up with a reply bubble and yours', !!t0.bot && !!t0.you && !!t0.label && !t0.forced, t0);
    check('control: with no forced colours the bubbles have no border', !edged(t0.bot) && !edged(t0.you), t0);
    await forced(true);
    await wait(150);
    const t1 = await talk();
    precondition('forced colours are emulated on the transcript', t1.forced, t1);
    // The faces that stand on the page: the Labrador's ink is the system's text colour, the account's person is not its disc's.
    const stand = {};
    for (const theme of ['dark', 'light']) stand[theme] = await ev((t) => {
      const was = document.documentElement.getAttribute('data-theme'); document.documentElement.setAttribute('data-theme', t);
      const probe = document.createElement('span'); probe.style.cssText = 'forced-color-adjust: none; color: CanvasText'; document.body.append(probe);
      const me = document.querySelector('.rail-me .me'), out = { text: getComputedStyle(probe).color, dog: getComputedStyle(document.querySelector('.rail-main .mark > :last-child')).fill, disc: getComputedStyle(me).backgroundColor, head: getComputedStyle(me, '::before').backgroundColor };
      probe.remove(); if (was === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', was);
      return out;
    }, theme);
    check('forced colours: the Labrador\'s eyes are the text colour, and the account\'s person stands out from its disc, in both themes', Object.values(stand).every((s) => s.dog === s.text && s.head !== s.disc), stand);
    check("forced colours: a reply bubble and yours have a visible border of different colours, and a working line's label a non-transparent colour",
      edged(t1.bot) && edged(t1.you) && t1.bot.color !== t1.you.color && seen(t1.label), t1);

    // What is picked. The fills in the last place are those of the dark theme with no forced colours.
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 }); // on nothing: a tab under the pointer has a wash of its own
    const TAB = ".tab[aria-selected='true']", SIZE = ".set-sizes .pill[aria-checked='true']";
    await picked('the open tab in the panel', TAB, ".tab[aria-selected='false']", 'rgba(245, 245, 245, 0.04)');
    await ringed('the open tab in the panel', TAB);
    await open(`${base}/gate/oracle-edit-avatar`);
    await picked('the open tab in the avatar editor', ".avatar-tab[aria-selected='true']", ".avatar-tab[aria-selected='false']", 'rgba(245, 245, 245, 0.04)');
    await open(`${base}/gate/oracle-connect-apps`);
    await picked('the picked filter in Connect apps', ".ca-cat[aria-pressed='true']", ".ca-cat:not([aria-pressed='true'])", 'rgb(245, 245, 245)');
    await live('settings');
    await picked('the open section in Settings', ".set-tab[aria-current='page']", '.set-tab:not([aria-current])', 'rgba(245, 245, 245, 0.08)');
    await picked('the picked Text size', SIZE, ".set-sizes .pill[aria-checked='false']", 'rgb(245, 245, 245)');
    await ringed('the picked Text size', SIZE);
    const hits = await ev(() => { const f = document.querySelector('.set-search input'), n = document.querySelectorAll('.set-hit').length; return { field: !!f, words: f?.value, n }; });
    precondition('Search settings is empty and lists nothing', hits.field && hits.words === '' && hits.n === 0, hits);
    await ev(() => { const f = document.querySelector('.set-search input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, 'text'); f.dispatchEvent(new Event('input', { bubbles: true })); });
    await picked('the lit row in Search settings', ".set-hit[aria-selected='true']", ".set-hit[aria-selected='false']", 'rgba(245, 245, 245, 0.08)');

    // A question of several choices, the first and then the last pressed, each from the state the one before it left.
    await forced(false);
    await live();
    const choices = () => ev(() => [...document.querySelectorAll('.ask .ask-choice')].map((b) => `${b.querySelector('.ask-letter')?.textContent}${b.getAttribute('aria-pressed') === 'true' ? '+' : '-'}`).join(' '));
    const unpressed = await when(choices, (v) => v === 'A- B- C-');
    precondition('a question with three choices is up, none picked', unpressed === 'A- B- C-', unpressed);
    const press = (i) => ev((i) => document.querySelectorAll('.ask .ask-choice')[i].click(), i);
    await press(0);
    const first = await when(choices, (v) => v === 'A+ B- C-', 5000);
    precondition('A alone is picked, before C is pressed', first === 'A+ B- C-', first);
    await press(2);
    const pressed = await when(choices, (v) => v === 'A+ B- C+', 5000);
    precondition('A and C are picked, B is not', pressed === 'A+ B- C+', pressed);
    await picked("a picked answer's letter", ".ask-choice[aria-pressed='true'] .ask-letter", ".ask-choice[aria-pressed='false'] .ask-letter", 'rgb(17, 109, 210)', 2);

    // Who has replied and who waits: on the tiles, and on the account button for hidden bots.
    const BLUE = 'rgb(77, 155, 255)', ORANGE = 'rgb(246, 148, 18)';
    const marks = (name, on, off, n) => place(name, { on, off, n, says: `${name}: each unread mark a round dot on a rim of the ground, the waiting one a square with an edge in the text's colour, both filled`,
      plain: (v) => v.on.every((e) => e.fill === BLUE && e.corner > 4) && v.off.every((e) => e.fill === ORANGE && e.corner > 4),
      good: (v) => v.on.every((e) => e.fill === v.sys.fill && e.corner > 4 && e.shadow === `${v.sys.ground} 0px 0px 0px 2px`) && v.off.every((e) => e.fill === v.sys.fill && e.corner === 0 && e.shadow === `${v.sys.text} 0px 0px 0px 2px`) });
    await marks('the marks in the bot list', '.rail-list .rail-tile > .unread', '.rail-list .rail-tile > .rail-waiting', 2);

    // The dot on Jump to latest, for a reader who has scrolled up. The button round it is there to tell it from.
    const dot = (name, on, off, fill) => place(name, { on, off, says: `${name} is filled with the system's own colour`, plain: (v) => v.on[0].fill === fill, good: (v) => v.on[0].fill === v.sys.fill && v.off.every((e) => e.fill !== v.sys.fill) });
    const stands = () => ev(() => { const t = document.querySelector('.transcript'), room = t.scrollHeight - t.clientHeight; return { room, left: room - t.scrollTop, jump: !!document.querySelector('.jump-latest'), dot: !!document.querySelector('.jump-latest > .jump-dot') }; });
    const atEnd = (v) => v.room > 200 && Math.abs(v.left) < 2 && !v.jump;
    const down = await when(stands, atEnd, 5000);
    precondition('the conversation can be scrolled, and stands at its end with no Jump to latest', atEnd(down), down);
    await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop = 0; t.dispatchEvent(new Event('scroll')); }); // once: what follows only reads
    const up = await when(stands, (v) => v.dot, 5000);
    precondition('scrolled up once over a question that waits, Jump to latest has its dot', up.dot && up.left > 200, up);
    await dot('the dot on Jump to latest', '.jump-dot', '.jump-latest', 'rgb(90, 160, 255)');

    // The dot on Bots says unread. No bot waits here, so that a mark for one can not stand in the dot's place.
    await live(null, []);
    const list = () => ev(() => ({ unread: document.querySelectorAll('.rail-list .rail-tile > .unread').length, waits: document.querySelectorAll('.rail-waiting').length, bots: document.querySelector('.convo-head .rail-toggle')?.getBoundingClientRect().width }));
    const quiet = (v) => v.unread === 2 && v.waits === 0 && v.bots === 0;
    const wide = await when(list, quiet);
    precondition('two bots are unread, none waits, and Bots is not drawn before the window is a phone\'s', quiet(wide), wide);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 760, deviceScaleFactor: 0, mobile: false });
    await dot('the dot on Bots on a phone', '.bots-dot', '.rail-toggle', BLUE);
    // Another bot waits, and Bots says that in the dot's place: a square as on a tile, its own edge in the text's colour on a rim of the ground.
    await live(null, ['Bea']);
    await place('the waiting mark on Bots on a phone', { on: '.convo-head .rail-toggle > .rail-waiting', off: '.convo-head .rail-toggle',
      says: "the waiting mark on Bots on a phone is a filled square, its edge in the text's colour on a rim of the ground",
      plain: (v) => v.on[0].fill === ORANGE && v.on[0].corner > 4 && v.on[0].edge === 'solid 2px rgb(245, 245, 245)',
      good: (v) => v.on[0].fill === v.sys.fill && v.on[0].corner === 0 && v.on[0].edge === `solid 2px ${v.sys.text}` && v.on[0].shadow === `${v.sys.ground} 0px 0px 0px 1.5px` && v.off.every((e) => e.fill !== v.sys.fill) });
    await page.send('Emulation.clearDeviceMetricsOverride');

    hidden = await ev((k) => localStorage.getItem(k), HIDDEN);
    precondition('neither Ada nor Bea is hidden yet', !/"(Ada|Bea)"/.test(hidden ?? ''), { hidden });
    await ev((k) => localStorage.setItem(k, JSON.stringify(['Ada', 'Bea'])), HIDDEN);
    await live();
    await marks('the marks on the account button', '.rail-me > .unread', '.rail-me > .rail-waiting', 1);

    // Mark up's pens, each in the colour it draws in.
    await forced(false);
    await open(`${base}/gate/oracle-picture-viewer`);
    const viewed = () => ev(() => { const i = document.querySelector('.viewer .viewer-stage img'); return { loaded: !!i?.complete && i.naturalWidth > 0, button: document.querySelector('.viewer [aria-label="Mark up image"]')?.getAttribute('aria-pressed') ?? null, pens: document.querySelectorAll('.markup-pen').length }; });
    const unmarked = (v) => v.loaded && v.button === 'false' && v.pens === 0;
    const shownPicture = await when(viewed, unmarked);
    precondition("the viewer's picture is loaded, Mark up is not pressed and there are no pens", unmarked(shownPicture), shownPicture);
    await ev(() => document.querySelector('.viewer [aria-label="Mark up image"]').click());
    const pens = () => ev(() => ({ forced: matchMedia('(forced-colors: active)').matches, pens: [...document.querySelectorAll('.markup-pen > span')].map((s) => ({ own: s.style.backgroundColor, drawn: getComputedStyle(s).backgroundColor })) }));
    const inOwn = (v) => v.pens.length === 3 && new Set(v.pens.map((p) => p.own)).size === 3 && v.pens.every((p) => p.own !== '' && p.drawn === p.own);
    const k0 = await when(pens, (v) => !v.forced && inOwn(v), 5000);
    check("control: with no forced colours Mark up's three pens are in their own colours", !k0.forced && inOwn(k0), k0);
    await forced(true);
    const k1 = await when(pens, (v) => v.forced && inOwn(v), 3000);
    check("forced colours: Mark up's three pens keep their own colours", k1.forced && inOwn(k1), k1);
  } finally {
    try {
      if (hidden !== undefined) await ev(([k, was]) => (was === null ? localStorage.removeItem(k) : localStorage.setItem(k, was)), [HIDDEN, hidden]);
    } finally {
      await page.send('Emulation.clearDeviceMetricsOverride');
      await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    }
  }
}
