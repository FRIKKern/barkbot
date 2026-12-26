// The keyboard's ring is for the keyboard (app/src/components/byHand.ts). What the mouse opened and Escape closes gives the
// focus back to the control it opened from, with no ring round it, as 1.11.1 draws it; the first key that moves the focus or
// works the control brings the ring. Control: what the keyboard opened gives the focus back with the ring. Through every
// place on the open page that gives the focus back: the +, the gear's page, Voice and its Language, Create new Bot, the
// avatar editor, the picture viewer, your own picture's menu, a bot's menu, and More in a live conversation.
// Keys and presses are real (CDP input). The pages are gate scenes. BARKBOT_SHOTS=<folder> also saves mouse-ring-<place>.png
// there, the window after the mouse and Escape (for a person, no check reads them).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { liveMessages } from './interactions.mjs';
import { BLUE, VOICE, clean } from './keyboard-ring.mjs';

const OWN = 'rgb(56, 150, 255)'; // the ring in your own messages (transcript.css .bubble-user)
const GEAR = 'aside.details button[aria-label="Bot settings"]';

// `at`: the control; `opens`: what it opens; `first`: a control pressed before it, and what that opens; `round`: Tab and
// Shift+Tab are tried from it; `right`: opened by the right button, and by Shift+F10.
const PLACES = [
  { id: 'plus', name: 'the +', at: '.convo > .composer-wrap button[aria-label="Composer actions"]', opens: '.composer-menu', round: true },
  { id: 'gear', name: "the gear's page", at: GEAR, opens: '.bot-page', round: true },
  { id: 'voice', name: 'Voice', at: VOICE, opens: '.voice-dialog', round: true },
  { id: 'language', name: 'Language in the Voice window', first: [VOICE, '.voice-dialog'], at: '.voice-dialog button[aria-haspopup="listbox"]', opens: '.language-picker' },
  { id: 'new-bot', name: 'Create new Bot', at: 'button[aria-label="New Bot"]', opens: '[data-overlay="new-bot-dialog"]', round: true },
  { id: 'avatar', name: 'the avatar editor', at: '.who-face', opens: '.avatar-editor', round: true },
  { id: 'viewer', name: 'the picture viewer', at: '.tile-open', opens: '.viewer' },
  { id: 'account', name: "your own picture's menu", at: '.rail-me', opens: '.account-menu' },
  { id: 'bot', name: "a bot's menu", at: '.rail-tile:not(.rail-me)', opens: '[role="menu"]', right: true },
];
const MORE = { id: 'more', name: "a message's More", live: true, at: '.turn-assistant[data-key="m8"] .msg-action[data-act="more"]', over: '.turn-assistant[data-key="m8"] .bubble', opens: '.msg-menu' };

export const mouseRing = (tools) => clean(tools, drive);

async function drive({ check, precondition, ev, page, click, key, press, tab, settled, until, wait, media, centre, scene }) {
  await media(false);
  const up = (sel) => ev((s) => !!document.querySelector(s), sel);
  // The control that has the focus and its ring, and every other ring in the keyboard's blue. A sent picture's is its tile's.
  const look = (at) => ev(([at, blues]) => {
    const ring = (e) => { const s = getComputedStyle(e); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : 'none'; };
    const e = document.activeElement, on = !!e && e !== document.body;
    const t = on && e.matches('.tile-open') ? e.parentElement : e;
    return {
      back: on && e.matches(at), on: on ? e.getAttribute('aria-label') || e.className || e.tagName : null, ring: on ? ring(t) : null,
      others: [...document.querySelectorAll('*')].filter((x) => x !== t && blues.some((b) => ring(x).endsWith(b)) && x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((x) => `${x.tagName} ${x.className}`),
    };
  }, [at, [BLUE, OWN]]);
  const bare = (s) => s.back && s.ring === 'none' && !s.others.length;
  const ringed = (s) => s.back && [BLUE, OWN].some((b) => s.ring === `solid 2px ${b}`);
  const opened = async (sel) => { await until(() => up(sel), 5000, sel).catch(() => {}); await settled(); return up(sel); };
  const shut = async (sel) => { await key('Escape'); await until(async () => !(await up(sel)), 5000, `${sel} gone`).catch(() => {}); await wait(100); await settled(); return !(await up(sel)); };
  const mouse = async (p) => {
    await ev((s) => document.querySelector(s)?.scrollIntoView({ block: 'nearest' }), p.at);
    if (p.over) { const m = await centre(p.over); if (m) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: m[0], y: m[1] }); await wait(400); }
    const at = await centre(p.at);
    if (!at) return;
    if (!p.right) return click(...at);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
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
    if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `mouse-ring-${p.id}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check(`${p.name}, opened with the mouse and closed with Escape: its control has the focus, with no ring`, came && went && bare(after), { came, went, after });

    if (p.round) {
      await tab(); await settled(); const next = await look(p.at);
      await tab(true); await settled(); const again = await look(p.at);
      check(`${p.name}: Tab goes on from its control, and Shift+Tab comes back to it with the ring`, !!next.on && !next.back && ringed(again), { next, again });
    }
    // The control has the focus: a key opens it, and Escape gives the ring back.
    await work(p);
    const again = await opened(p.opens), gone = again && (await shut(p.opens)), keyed = await look(p.at);
    check(`control: ${p.name}, opened with the keyboard and closed with Escape: its control has the focus and the ring`, again && gone && ringed(keyed), { again, gone, keyed });
  };
  for (const p of PLACES) await run(p);

  // The gear's page and then its panel, by two Escapes: the panel hands the focus on to the bot's name.
  await scene();
  const gear = PLACES.find((p) => p.id === 'gear');
  await mouse(gear);
  const came = await opened(gear.opens), went = came && (await shut(gear.opens));
  await key('Escape'); await wait(400); await settled();
  const name = await look('.bot-pill');
  check("the gear's page opened with the mouse, then two Escapes: the panel is closed too and the bot's name has the focus, with no ring", came && went && bare(name), { came, went, name });

  // Last, and on a page made anew: a live conversation is drawn into the open one.
  await run(MORE);
}
