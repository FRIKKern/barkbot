// The keyboard's ring is for the keyboard (app/src/components/byHand.ts). What the mouse opened and Escape closes gives the
// focus back to the control it opened from, with no ring round it, as 1.11.1 draws it; the first key that moves the focus or
// works the control brings the ring. Control: what the keyboard opened gives the focus back with the ring. And what the mouse
// opened and the person then walked in, with Tab or an arrow, gives it back with the ring at once. Through every
// place on the open page that gives the focus back: the +, the gear's page, Voice and its Language, Create new Bot, the
// avatar editor, the picture viewer, your own picture's menu, a bot's menu, and More in a live conversation.
// So with what else shows where the keyboard is: a small label or a bot's card (tips.tsx), the bot's picture dark under its
// pencil, its name lit, a message's actions. After the mouse and Escape none of them; the label comes when the pointer comes
// to rest there anew. Control: after the keyboard and Escape all of them.
// Tab goes on from each of those controls, but from Voice on a gate scene: it is the last control there, so Tab leaves the
// page for the browser's own bar, and Shift+Tab comes back to it. Where bots are saved (the live page) the line More comes
// after Voice (Details.tsx), and Tab goes to it. Control: with More out of the keyboard's way the same reading says no.
// Keys and presses are real (CDP input). The pages are gate scenes. BARKBOT_SHOTS=<folder> also saves mouse-ring-<place>.png
// there, the window after the mouse and Escape, and mouse-ring-<place>-rest.png, the same with the pointer moved away
// (for a person, no check reads them).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { liveMessages } from './interactions.mjs';
import { BLUE, VOICE, clean } from './keyboard-ring.mjs';

const OWN = 'rgb(56, 150, 255)'; // the ring in your own messages (transcript.css .bubble-user)
const GEAR = 'aside.details button[aria-label="Bot settings"]';
const LINE = 'aside.details .more-row'; // the line More, under Voice

// `at`: the control; `opens`: what it opens; `first`: a control pressed before it, and what that opens; `round`: Tab and
// Shift+Tab are tried from it; `last`: no control comes after it on its page; `right`: opened by the right button, and by
// Shift+F10; `tip`: its small label's words, or true for a bot's card; `lit`: what the keyboard on it shows besides,
// [element, its opacity at rest, and then]; `down`: a list, walked with the arrow down, where Tab goes nowhere. The others with Tab.
const PLACES = [
  { id: 'plus', name: 'the +', at: '.convo > .composer-wrap button[aria-label="Composer actions"]', opens: '.composer-menu', round: true, down: true },
  { id: 'gear', name: "the gear's page", at: GEAR, opens: '.bot-page', round: true },
  { id: 'voice', name: 'Voice', at: VOICE, opens: '.voice-dialog', round: true, last: true },
  { id: 'language', name: 'Language in the Voice window', first: [VOICE, '.voice-dialog'], at: '.voice-dialog button[aria-haspopup="listbox"]', opens: '.language-picker', down: true },
  { id: 'new-bot', name: 'Create new Bot', at: 'button[aria-label="New Bot"]', opens: '[data-overlay="new-bot-dialog"]', round: true, tip: 'New Bot' },
  { id: 'avatar', name: 'the avatar editor', at: '.who-face', opens: '.avatar-editor', round: true, tip: 'Edit avatar', lit: [['.who-face .who-pencil .icon', '0', '1'], ['.who-face > :is(.face, .face-looks)', '1', '0.18']] },
  { id: 'viewer', name: 'the picture viewer', at: '.tile-open', opens: '.viewer' },
  { id: 'account', name: "your own picture's menu", at: '.rail-me', opens: '.account-menu', down: true },
  { id: 'bot', name: "a bot's menu", at: '.rail-tile:not(.rail-me)', opens: '[role="menu"]', right: true, tip: true, down: true },
];
const MORE = { id: 'more', name: "a message's More", live: true, at: '.turn-assistant[data-key="m8"] .msg-action[data-act="more"]', over: '.turn-assistant[data-key="m8"] .bubble', opens: '.msg-menu', down: true, lit: [['.turn-assistant[data-key="m8"] .msg-actions', '0', '1']] };

export const mouseRing = (tools) => clean(tools, drive);

async function drive({ check, precondition, ev, page, click, key, press, tab, settled, until, wait, media, centre, scene }) {
  await media(false);
  const up = (sel) => ev((s) => !!document.querySelector(s), sel);
  // The control that has the focus and its ring, and every other ring in the keyboard's blue. A sent picture's is its tile's.
  // And the labels and cards that are up, and how `lit` stands.
  const look = (at, lit = []) => ev(([at, blues, lit]) => {
    const ring = (e) => { const s = getComputedStyle(e); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : 'none'; };
    const e = document.activeElement, on = !!e && e !== document.body;
    const t = on && e.matches('.tile-open') ? e.parentElement : e;
    return {
      back: on && e.matches(at), on: on ? e.getAttribute('aria-label') || e.className || e.tagName : null, ring: on ? ring(t) : null,
      others: [...document.querySelectorAll('*')].filter((x) => x !== t && blues.some((b) => ring(x).endsWith(b)) && x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((x) => `${x.tagName} ${x.className}`),
      tips: [...document.querySelectorAll('[role="tooltip"], .preview')].map((x) => x.textContent.trim()),
      lit: lit.map((s) => { const x = document.querySelector(s); return x && getComputedStyle(x).opacity; }),
    };
  }, [at, [BLUE, OWN], lit.map(([s]) => s)]);
  // The controls a person sees after this one on the page, told by what they are and not by whether Tab reaches them: one
  // that has lost its place is still named here.
  const later = (at) => ev((s) => {
    const from = document.querySelector(s);
    return [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="switch"], [role="checkbox"]')]
      .filter((e) => from && from.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING && !e.matches(':disabled') && !e.closest('[inert]') && e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length)
      .map((e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.className || e.tagName).slice(0, 40));
  }, at);
  const bare = (s) => s.back && s.ring === 'none' && !s.others.length;
  const ringed = (s) => s.back && [BLUE, OWN].some((b) => s.ring === `solid 2px ${b}`);
  const tipped = (p, s) => s.tips.length === 1 && (p.tip === true || s.tips[0] === p.tip);
  const opened = async (sel) => { await until(() => up(sel), 5000, sel).catch(() => {}); await settled(); return up(sel); };
  const shut = async (sel) => { await key('Escape'); await until(async () => !(await up(sel)), 5000, `${sel} gone`).catch(() => {}); await wait(100); await settled(); return !(await up(sel)); };
  const move = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  // On the message box: it has no label, and no message and no button lies there.
  const away = async () => { await move(...((await centre('.convo > .composer-wrap')) ?? [520, 380])); await wait(200); await settled(); };
  const shot = async (name) => { if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `mouse-ring-${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
  const mouse = async (p) => {
    await ev((s) => document.querySelector(s)?.scrollIntoView({ block: 'nearest' }), p.at);
    if (p.over) { const m = await centre(p.over); if (m) await move(...m); await wait(400); }
    const at = await centre(p.at);
    if (!at) return;
    if (!p.right) return click(...at);
    await move(...at);
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'right', clickCount: 1 });
  };
  const work = (p) => (p.right ? press('F10', 121, 8) : key('Enter'));

  const run = async (p) => {
    await scene();
    if (p.live) await liveMessages({ ev, wait });
    if (p.first) { const at = await centre(p.first[0]); if (at) await click(...at); await opened(p.first[1]); }
    precondition(`${p.name}: its control is there, and what it opens is not`, !!(await centre(p.at)) && !(await up(p.opens)), p.at);

    await mouse(p);
    const came = await opened(p.opens), went = came && (await shut(p.opens)), after = await look(p.at);
    await shot(p.id);
    check(`${p.name}, opened with the mouse and closed with Escape: its control has the focus, with no ring`, came && went && bare(after), { came, went, after });
    check(`${p.name}, opened with the mouse and closed with Escape: no label comes up with the focus`, came && went && after.back && !after.tips.length, { came, went, after });

    if (p.tip || p.lit) {
      await away();
      const rest = await look(p.at, p.lit);
      await shot(`${p.id}-rest`);
      if (p.lit) check(`${p.name}, opened with the mouse and closed with Escape, the pointer moved away: all as at rest, the focus still on its control`, came && went && bare(rest) && !rest.tips.length && p.lit.every(([, still], i) => rest.lit[i] === still), { came, went, rest });
      if (p.tip) {
        const at = await centre(p.at);
        if (at) await move(...at);
        await until(async () => (await look(p.at)).tips.length > 0, 3000, 'the label').catch(() => {});
        const anew = await look(p.at);
        await away();
        const left = await look(p.at);
        check(`${p.name}: the pointer comes to its control anew and the label is there, and goes with the pointer`, anew.back && tipped(p, anew) && !left.tips.length, { anew, left });
      }
    }

    if (p.round) {
      const rest = p.last ? await later(p.at) : null;
      await tab(); await settled(); const next = await look(p.at);
      await tab(true); await settled(); const again = await look(p.at, p.lit);
      if (p.last) check(`${p.name}: no control comes after it on this page, so Tab leaves the page, and Shift+Tab comes back to it with the ring`, rest.length === 0 && next.on === null && ringed(again), { rest, next, again });
      else check(`${p.name}: Tab goes on from its control, and Shift+Tab comes back to it with the ring${p.tip ? ' and the label' : ''}`, !!next.on && !next.back && ringed(again) && (!p.tip || tipped(p, again)) && (p.lit ?? []).every(([, , then], i) => again.lit[i] === then), { next, again });
    }
    // The control has the focus: a key opens it, and Escape gives the ring back, and all that goes with it.
    await work(p);
    const again = await opened(p.opens), gone = again && (await shut(p.opens)), keyed = await look(p.at, p.lit);
    check(`control: ${p.name}, opened with the keyboard and closed with Escape: its control has the focus and the ring`, again && gone && ringed(keyed), { again, gone, keyed });
    if (p.tip || p.lit) check(`control: ${p.name}, opened with the keyboard and closed with Escape: what else the keyboard shows there is there`, again && gone && keyed.back && (!p.tip || tipped(p, keyed)) && (p.lit ?? []).every(([, , then], i) => keyed.lit[i] === then), { again, gone, keyed });

    // The mouse opens it, and the person walks in it by the keyboard: from there on they are one who uses the keyboard.
    await mouse(p);
    const third = await opened(p.opens);
    await ev(() => { window.__from = document.activeElement; });
    // On past a control with a small label: the first Escape there puts the label away, and only the next one closes the window.
    for (let i = 0; i < (p.down ? 1 : 8); i++) {
      if (p.down) await key('ArrowDown'); else await tab();
      await settled();
      if (!(await up('[role="tooltip"]'))) break;
    }
    const inside = await ev((s) => { const e = document.activeElement; return e !== window.__from && !!e.closest(s); }, p.opens);
    const closed = third && (await shut(p.opens)), walked = await look(p.at);
    check(`${p.name}, opened with the mouse, walked in with ${p.down ? 'the arrow down' : 'Tab'} and closed with Escape: its control has the focus and the ring at once`, third && inside && closed && ringed(walked), { third, inside, closed, walked });
  };
  const hovers = await ev(() => matchMedia('(hover: hover)').matches);
  precondition('the browser says it has a mouse: with none the pencil is always lit (details.css, hover: none)', hovers, { hovers });
  for (const p of PLACES) await run(p);

  // Voice with a control after it: the same Shell, told that bots are saved, as on the live page, draws the line More there.
  await scene();
  await ev(async () => {
    const { mount } = await import('/src/gate/behaviour.tsx');
    document.body.innerHTML = '<div id="t"></div>';
    mount(document.getElementById('t'), undefined, { onPref: () => {} });
  });
  await until(() => up(LINE), 5000, 'the line More').catch(() => {});
  await settled();
  const after = await later(VOICE);
  precondition('where bots are saved the line More is drawn after Voice', (await up(VOICE)) && (await up(LINE)) && after.length > 0, { after });
  const fromVoice = async () => { await ev((s) => document.querySelector(s).focus(), VOICE); await tab(); await settled(); return look(LINE); };
  const on = await fromVoice();
  await tab(true); await settled(); const back = await look(VOICE);
  check('Voice with the line More after it: Tab goes to More, with the ring, and Shift+Tab comes back to Voice with the ring', ringed(on) && ringed(back), { on, back, after });
  await ev((s) => { document.querySelector(s).tabIndex = -1; }, LINE);
  const past = await fromVoice(), still = await later(VOICE);
  check("control: with More taken out of the keyboard's way Tab from Voice does not come to it, and it still counts as a control after Voice", !past.back && still.length === after.length, { past, still, after });

  // The gear's page and then its panel, by two Escapes: the panel hands the focus on to the bot's name.
  const gear = PLACES.find((p) => p.id === 'gear');
  const named = async () => {
    const came = await opened(gear.opens), went = came && (await shut(gear.opens));
    await key('Escape'); await wait(400); await settled();
    return { came, went, name: await look('.bot-pill'), ground: await ev(() => getComputedStyle(document.querySelector('.bot-pill')).backgroundImage) };
  };
  await scene();
  await mouse(gear);
  const hand = await named();
  check("the gear's page opened with the mouse, then two Escapes: the panel is closed too and the bot's name has the focus, with no ring and not lit", hand.came && hand.went && bare(hand.name) && hand.ground === 'none', hand);
  await scene();
  await ev((s) => document.querySelector(s)?.focus(), gear.at);
  await key('Enter');
  const keys = await named();
  check("control: the same with the keyboard: the bot's name has the focus and the ring, and is lit", keys.came && keys.went && ringed(keys.name) && keys.ground !== 'none', keys);

  // Last, and on a page made anew: a live conversation is drawn into the open one.
  await run(MORE);
}
