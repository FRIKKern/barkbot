// On a window smaller than 900 x 666 the views (styles/views.css .view: Settings, Connect apps) keep
// 16 pt inside it and scroll inside; under 700 pt wide Settings' sidebar keeps only its icons, each
// tab's name still its label (styles/settings.css). Create new Bot's 524-tall dialog keeps inside a
// short window, its body scrolling (styles/overlays.css .dialog). Control: at 1040 x 760 Settings is
// 900 x 666 and Create new Bot 524 tall, as captured (oracle-settings) and on 1.11.1 (film-newbot).
// The pages are the oracle scenes /gate/oracle-settings, -connect-apps and -new-bot-dialog.
const SCENES = {
  settings: { path: 'oracle-settings', sel: '[role=dialog][aria-label="BarkBot settings"]' },
  apps: { path: 'oracle-connect-apps', sel: '[role=dialog][aria-label="Connect apps"]' },
  bot: { path: 'oracle-new-bot-dialog', sel: '[role=dialog][aria-labelledby="new-bot-title"]' },
};

export async function viewsSmall({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const look = (sel) => ev((s) => {
    const d = document.querySelector(s);
    if (!d) return null;
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    const inside = (b) => b.l >= 0 && b.t >= 0 && b.r <= innerWidth && b.b <= innerHeight;
    const close = d.querySelector('button[aria-label="Close dialog"]');
    const tabs = [...d.querySelectorAll('nav[aria-label="Settings sections"] .set-tab')];
    const create = [...d.querySelectorAll('.dialog-foot button')].find((b) => b.textContent.trim() === 'Create');
    return {
      vw: innerWidth, vh: innerHeight,
      dialog: box(d), dialogIn: inside(box(d)),
      close: close ? box(close) : null, closeIn: close ? inside(box(close)) : false,
      tabs: tabs.map((t) => ({ text: t.textContent.trim(), w: Math.round(t.getBoundingClientRect().width), seen: (() => { const n = t.querySelector('span'); return n ? getComputedStyle(n).clipPath === 'none' && n.getBoundingClientRect().width > 1 : null; })() })),
      createIn: create ? inside(box(create)) : null,
    };
  }, sel);
  const at = async (name, w, h) => {
    await size(w, h);
    await open(`${base}/gate/${SCENES[name].path}`);
    await until(async () => { const l = await look(SCENES[name].sel); return !!l && l.vw === w && l.vh === h; }, 15000, `the ${name} scene at ${w}x${h}`).catch(() => {});
    await wait(300);
    return look(SCENES[name].sel);
  };

  try {
    const desk = await at('settings', 1040, 760);
    precondition('Settings is up at 1040x760 with its sidebar tabs', !!desk && desk.tabs.length > 0, desk);
    check('control: at 1040x760 Settings is 900 x 666 and its tabs show their names', desk.dialog.w === 900 && desk.dialog.h === 666 && desk.tabs.every((t) => t.seen === true), desk);
    const deskBot = await at('bot', 1040, 760);
    precondition('Create new Bot is up at 1040x760', !!deskBot, deskBot);
    check('control: at 1040x760 Create new Bot is 440 wide and 524 tall', deskBot.dialog.w === 440 && Math.abs(deskBot.dialog.h - 524) <= 1, deskBot);

    const set = await at('settings', 640, 520);
    precondition('Settings is up at 640x520', !!set && set.vw === 640 && set.vh === 520, set);
    check('at 640x520 the Settings dialog and its Close button lie inside the viewport', set.dialogIn && set.closeIn, set);
    check("at 640x520 Settings' sidebar keeps only its icons and each tab keeps its name as its label",
      set.tabs.length > 0 && set.tabs.every((t) => t.text.length > 0 && t.seen === false && t.w <= 40), set.tabs);

    // Shrink the open window to the space left by 400% zoom on a 1280 x 480 page.
    await size(320, 120);
    const short = await ev(() => {
      const nav = document.querySelector('.settings .set-nav');
      const updates = [...nav.querySelectorAll('.set-tab')].find((b) => b.textContent.trim() === 'Updates');
      if (!updates) return null;
      nav.scrollTop = nav.scrollHeight;
      const r = updates.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { width: innerWidth, height: innerHeight, scroll: getComputedStyle(nav).overflowY,
        inReach: updates.contains(hit), target: r.height, dialogScroll: nav.closest('.view').scrollTop };
    });
    precondition('the open Settings dialog still has Updates at 320x120', short?.width === 320 && short.height === 120, short);
    check('scrolling the sections brings Updates under the pointer without moving the dialog',
      ['auto', 'scroll'].includes(short.scroll) && short.inReach && short.target >= 24 && short.dialogScroll === 0, short);

    const apps = await at('apps', 640, 520);
    precondition('Connect apps is up at 640x520', !!apps && apps.vw === 640, apps);
    check('at 640x520 the Connect apps dialog and its Close button lie inside the viewport', apps.dialogIn && apps.closeIn, apps);

    const bot = await at('bot', 640, 520);
    precondition('Create new Bot is up at 640x520', !!bot && bot.vh === 520, bot);
    check('at 640x520 Create new Bot, its Close and its Create button lie inside the viewport', bot.dialogIn && bot.closeIn && bot.createIn === true, bot);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
