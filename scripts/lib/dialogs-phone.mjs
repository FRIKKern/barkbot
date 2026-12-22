// On a phone Create new Bot and Get mobile fit the screen, Close, Create and Done in reach: both cap at
// the window 16 pt in and scroll inside (styles/overlays.css .dialog, styles/mobile.css .mobile).
// At 375 x 667 (a phone upright) Create new Bot, its Close and its Create lie inside the viewport; at
// 667 x 375 (held sideways) Get mobile, its Close and Done do too, each the top thing at its middle.
// Control: at 1040 x 760 they are 440 x 524, as on 1.11.1 (film-newbot), and 320 x 471, as captured (oracle-get-mobile). The pages are those oracle scenes under /gate/.
const SCENES = {
  bot: { path: 'oracle-new-bot-dialog', sel: '[role=dialog][aria-labelledby="new-bot-title"]', close: '.dialog-close', act: '.dialog-foot button', text: 'Create' },
  mobile: { path: 'oracle-get-mobile', sel: '[role=dialog].mobile', close: '.mobile-close', act: '.mobile-foot button', text: 'Done' },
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
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
