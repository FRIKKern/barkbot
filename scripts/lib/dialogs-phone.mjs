// On a phone Create new Bot and Get mobile fit the screen, Close, Create and Done in reach: both cap at
// the window 16 pt in and scroll inside (styles/overlays.css .dialog, styles/mobile.css .mobile).
// At 375 x 667 (a phone upright) Create new Bot, its Close and its Create lie inside the viewport; at
// 667 x 375 (held sideways) Get mobile, its Close and Done do too, each the top thing at its middle.
// Control: at 1040 x 760 they are 440 x 524, as on 1.11.1 (film-newbot), and 320 x 471, as captured (oracle-get-mobile). The pages are those oracle scenes under /gate/.
// Last, an iPhone's keyboard played by hand (chat/above-keyboard.ts): of the 667 only 90 to 420 is seen, and Create new Bot, Connect apps and the
// phone's panel with its Bot name lie in that part, the field with the focus and what they are left by in reach. Control: in another browser
// nothing moves. BARKBOT_SHOTS=<folder> also saves iphone-keyboard-<name>-played.png there: this browser, never an iPhone.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SCENES = {
  bot: { path: 'oracle-new-bot-dialog', sel: '[role=dialog][aria-labelledby="new-bot-title"]', close: '.dialog-close', act: '.dialog-foot button', text: 'Create' },
  mobile: { path: 'oracle-get-mobile', sel: '[role=dialog].mobile', close: '.mobile-close', act: '.mobile-foot button', text: 'Done' },
};
const SEEN = { top: 90, height: 330 };
const WRITTEN = {
  'new-bot': { what: 'Create new Bot', path: 'oracle-new-bot-dialog', sel: SCENES.bot.sel, field: '.new-bot-name', reach: ['.new-bot-name', '.dialog-close', '.dialog-foot .pill.primary'] },
  apps: { what: 'Connect apps', path: 'oracle-connect-apps', sel: '[role=dialog][aria-label="Connect apps"]', field: '.ca-search input', reach: ['.ca-search input', '.ca-close'] },
  'bot-name': { what: "the panel with its Bot name", path: 'oracle-turn-1040', sel: 'aside.details', field: '.who-name', reach: ['.who-name', 'button[aria-label="Close"]'], press: 'button[aria-label="View conversation details"]', fills: true },
};

export async function dialogsPhone({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = (s) => ev((s) => {
    const d = document.querySelector(s.sel);
    if (!d) return null;
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    const inside = (b) => b.l >= 0 && b.t >= 0 && b.r <= innerWidth && b.b <= innerHeight;
    // In reach: inside the viewport and the top thing at its middle (not clipped under a scroll).
    const reach = (el) => {
      if (!el) return null;
      const b = box(el), r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { ...b, in: inside(b), top: !!hit && el.contains(hit) };
    };
    const close = d.querySelector(s.close);
    const act = [...d.querySelectorAll(s.act)].find((b) => b.textContent.trim() === s.text);
    return { vw: innerWidth, vh: innerHeight, dialog: { ...box(d), in: inside(box(d)) }, close: reach(close), act: reach(act) };
  }, s);
  const at = async (name, w, h) => {
    await size(w, h);
    await open(`${base}/gate/${SCENES[name].path}`);
    await until(async () => { const l = await look(SCENES[name]); return !!l && l.vw === w && l.vh === h; }, 15000, `the ${name} scene at ${w}x${h}`).catch(() => {});
    await wait(300);
    return look(SCENES[name]);
  };
  const reached = (l) => !!l && l.dialog.in && l.close?.in === true && l.close.top && l.act?.in === true && l.act.top;

  try {
    const deskBot = await at('bot', 1040, 760);
    precondition('Create new Bot is up at 1040x760', !!deskBot && deskBot.vw === 1040, deskBot);
    check('control: at 1040x760 Create new Bot is 440 x 524 as on 1.11.1', deskBot.dialog.w === 440 && Math.abs(deskBot.dialog.h - 524) <= 1, deskBot);
    const deskMobile = await at('mobile', 1040, 760);
    precondition('Get mobile is up at 1040x760', !!deskMobile && deskMobile.vw === 1040, deskMobile);
    check('control: at 1040x760 Get mobile is 320 x 471 as captured', deskMobile.dialog.w === 320 && deskMobile.dialog.h === 471, deskMobile);

    const bot = await at('bot', 375, 667);
    precondition('Create new Bot is up at 375x667', !!bot && bot.vw === 375 && bot.vh === 667, bot);
    check('at 375x667 Create new Bot, its Close and its Create lie inside the viewport', reached(bot), bot);

    const mobile = await at('mobile', 667, 375);
    precondition('Get mobile is up at 667x375', !!mobile && mobile.vw === 667 && mobile.vh === 375, mobile);
    check('at 667x375 Get mobile, its Close and its Done lie inside the viewport', reached(mobile), mobile);

    await size(375, 667);
    for (const [name, s] of Object.entries(WRITTEN)) {
      const written = () => ev((s) => {
        const d = document.querySelector(s.sel);
        const box = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
        return d && { on: document.documentElement.hasAttribute('data-keyboard'), window: box(d), focus: !!document.activeElement?.matches(s.field), wide: Math.round(d.getBoundingClientRect().width),
          reach: s.reach.map((sel) => {
            const el = d.querySelector(sel), r = el?.getBoundingClientRect(), hit = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return el ? [...box(el), !!hit && el.contains(hit)] : null;
          }) };
      }, s);
      const keyboard = (up, iphone) => ev((up, iphone, seen, field) => {
        const view = window.visualViewport;
        if (iphone) { window.GestureEvent = class {}; Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 }); }
        if (up) document.querySelector(field)?.focus();
        for (const [k, value] of [['height', seen.height], ['pageTop', seen.top], ['offsetTop', seen.top], ['scale', 1]]) { if (up) Object.defineProperty(view, k, { configurable: true, value }); else delete view[k]; }
        view.dispatchEvent(new Event('resize'));
      }, up, iphone, SEEN, s.field);
      await open(`${base}/gate/${s.path}`);
      await until(async () => !!(await written()), 15000, s.what).catch(() => {});
      if (s.press) { await ev((sel) => document.querySelector(sel)?.click(), s.press); await until(async () => (await written()).wide >= 370, 3000, `${s.what} to open`).catch(() => {}); }
      await wait(400);
      const rest = await written();
      precondition(`${s.what} is up at 375x667 with its field`, !!rest && !rest.reach.includes(null), rest);
      await keyboard(true, false); await wait(200);
      const other = await written();
      check(`control: ${s.what} stays where it is in another browser with a part of the page out of sight`, !other.on && JSON.stringify(other.window) === JSON.stringify(rest.window), { rest, other });
      await keyboard(true, true); await wait(200);
      const over = await written();
      if (process.env.BARKBOT_SHOTS) writeFileSync(join(process.env.BARKBOT_SHOTS, `iphone-keyboard-${name}-played.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      const { top } = SEEN, foot = top + SEEN.height, inside = ([a, b]) => a >= top && b <= foot;
      check(`an iPhone's keyboard played by hand, ${top} to ${foot} of the page in sight: ${s.what} lies in it, with the field and what it is left by in reach`,
        over.on && over.focus && (s.fills ? over.window[0] === top && over.window[1] === foot : inside(over.window)) && over.reach.every((r) => r && inside(r) && r[2]), over);
      await keyboard(false, true); await wait(200);
      const away = await written();
      check(`the keyboard gone, ${s.what} is where it was`, !away.on && JSON.stringify(away.window) === JSON.stringify(rest.window), { rest, away });
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
