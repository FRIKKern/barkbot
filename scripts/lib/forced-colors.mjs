// In forced-colours mode (Windows contrast themes) backgrounds and shadows are dropped, so a Settings
// switch's on and off, the picked swatch's ring, the picked shape's wash and the picked voice card's
// wash all vanish. A @media (forced-colors: active) block (settings.css, overlays.css, voice.css)
// gives the switch a rule and a text-colour knob, and outlines the picked swatch, shape and voice.
// A Black bot's knob, and the light theme's, take the text colour as every knob does, or they are lost on the track; and
// a Black shape's eyes are not its own colour.
// Control: with no forced colours the switch has no border and the picks no outline, as captured.
// The composer (composer.css) keeps a border on its round buttons and a waiting file card.
// The picture viewer (viewer.css) outlines its shown thumb and keeps a border on its round buttons.
// The transcript (transcript.css) keeps an edge on each bubble, yours a Highlight one, and the working line's words a colour.
// The pages are the oracle scenes /gate/oracle-settings, -new-bot-dialog, -voice-picker, -file-waiting, -picture-viewer and -turn-1040.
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
        if (black) { o.dataset.accent = 'Black'; o.style.setProperty('--accent', 'var(--black)'); }
        document.documentElement.setAttribute('data-theme', theme);
        const probe = document.createElement('span'); probe.style.cssText = 'forced-color-adjust: none; color: CanvasText; background-color: Canvas'; document.body.append(probe);
        const of = (checked) => getComputedStyle(document.querySelector(`.set-switch[aria-checked='${checked}'] > span`)).backgroundColor;
        const out = { on: of('true'), off: of('false'), text: getComputedStyle(probe).color, ground: getComputedStyle(probe).backgroundColor };
        probe.remove(); delete o.dataset.accent; o.style.removeProperty('--accent');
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
    await ev(() => document.querySelector('.dialog.new-bot [aria-label="Black character color"]').click());
    await wait(150);
    const face = await ev(() => Object.fromEntries(['.new-bot-preview svg.shape', '.shape-btn svg.shape'].map((q) => { const s = document.querySelector(q); return [q, { body: getComputedStyle(s.querySelector('path')).fill, eyes: getComputedStyle(s.querySelector('.eyes')).fill }]; })));
    const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).reduce((n, v) => n + Number(v), 0);
    check('forced colours: a Black shape\'s eyes stand out from it, in the large preview and the grid', Object.values(face).every((f) => Math.abs(lum(f.body) - lum(f.eyes)) > 380), face);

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
        other: line(document.querySelector('.viewer-thumb:not(.on)')), rounds: [...document.querySelectorAll('.viewer-round')].map(edge) };
    });
    await forced(false);
    await open(`${base}/gate/oracle-picture-viewer`);
    await until(async () => { const v = await viewer(); return !!v.on && !!v.other && v.rounds.length === 4; }, 15000, 'the picture viewer').catch(() => {});
    const p0 = await viewer();
    precondition('the picture viewer is up with a shown thumb, another thumb and four round buttons', !!p0.on && !!p0.other && p0.rounds.length === 4 && !p0.forced, p0);
    check('control: with no forced colours the shown thumb has no outline', !shown(p0.on), p0);
    await forced(true);
    await wait(150);
    const p1 = await viewer();
    precondition('forced colours are emulated on the viewer', p1.forced, p1);
    check("forced colours: the viewer's shown thumb has an outline the others lack, and its four round buttons a visible border",
      shown(p1.on) && !!p1.other && !shown(p1.other) && p1.rounds.length === 4 && p1.rounds.every(edged), p1);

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
    await forced(false);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => { const t = await talk(); return !!t.bot && !!t.you; }, 15000, 'a reply bubble and yours').catch(() => {});
    const t0 = await talk();
    precondition('the transcript is up with a reply bubble and yours', !!t0.bot && !!t0.you && !!t0.label && !t0.forced, t0);
    check('control: with no forced colours the bubbles have no border', !edged(t0.bot) && !edged(t0.you), t0);
    await forced(true);
    await wait(150);
    const t1 = await talk();
    precondition('forced colours are emulated on the transcript', t1.forced, t1);
    check("forced colours: a reply bubble and yours have a visible border of different colours, and a working line's label a non-transparent colour",
      edged(t1.bot) && edged(t1.you) && t1.bot.color !== t1.you.color && seen(t1.label), t1);
  } finally {
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
  }
}
