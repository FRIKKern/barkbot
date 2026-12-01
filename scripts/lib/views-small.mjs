// On a window smaller than 900 x 666 the views stay inside it (styles/views.css, settings.css,
// overlays.css): Settings and Connect apps shrink to the window less a 16 pt margin and scroll inside,
// under 700 pt wide Settings' sidebar narrows to its icons (each tab keeps its name as its label), and
// Create new Bot's dialog stays inside the window, its looks scrolling. Before, .view was a fixed
// 900 x 666 centred, so at 640 x 520 its Close button and sidebar lay off screen.
// Control: at 1040 x 760 Settings is 900 x 666, its sidebar 198, as measured on the oracle.
// The page is the oracle scene (/gate/oracle-turn-1040); Command+comma opens Settings, the rail's
// Connect apps and New Bot buttons open theirs.
const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const LOG = '[role=log][aria-label="Conversation transcript"]';
const SETTINGS = '.overlay [role=dialog][aria-label="Grok Bot settings"]';
const APPS = '.overlay [role=dialog][aria-label="Connect apps"]';
const NEW_BOT = '.overlay [role=dialog][aria-labelledby="new-bot-title"]';
const SECTIONS = ['General', 'Computer', 'Permissions', 'Vault', 'Usage & billing', 'Updates'];

export async function viewsSmall({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  // The open dialog's box, its Close button's box, its scroller and (Settings) its tabs, against the window.
  const look = (sel) => ev((q) => {
    const d = document.querySelector(q);
    if (!d) return null;
    const box = (e) => { const r = e?.getBoundingClientRect(); return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null; };
    const scroller = d.querySelector('.view-scroll, .dialog-body');
    const nav = d.querySelector('nav[aria-label="Settings sections"]');
    return {
      box: box(d),
      close: box(d.querySelector('button[aria-label="Close dialog"]')),
      scrolls: !!scroller && scroller.scrollHeight > scroller.clientHeight + 1 && getComputedStyle(scroller).overflowY === 'auto',
      nav: nav ? nav.getBoundingClientRect().width : null,
      tabs: nav ? [...nav.querySelectorAll('button')].map((b) => b.textContent.trim()) : [],
      w: innerWidth,
      h: innerHeight,
    };
  }, sel);
  const inside = (b, l) => !!b && b.left >= -0.5 && b.top >= -0.5 && b.right <= l.w + 0.5 && b.bottom <= l.h + 0.5;
  const scene = async (width, height) => {
    await size(width, height);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => !!(await ev((s) => !!document.querySelector(s), LOG)), 15000, 'the oracle scene').catch(() => {});
    await wait(200);
  };
  const settings = async (width, height) => {
    await scene(width, height);
    await ev((s) => document.querySelector(s)?.focus(), LOG);
    await send('keyDown', CMD, META); await send('rawKeyDown', COMMA, META); await send('keyUp', COMMA, META); await send('keyUp', CMD, 0);
    await until(async () => !!(await look(SETTINGS)), 3000, 'Settings').catch(() => {});
    await wait(150);
    return look(SETTINGS);
  };
  const fromRail = async (width, height, button, sel) => {
    await scene(width, height);
    await ev((b) => document.querySelector(`aside.rail button[aria-label="${b}"]`)?.click(), button);
    await until(async () => !!(await look(sel)), 3000, button).catch(() => {});
    await wait(150);
    return look(sel);
  };

  try {
    const tall = await settings(1040, 760);
    precondition('control: at 1040 x 760 Settings is 900 x 666 with its 198 pt sidebar',
      !!tall && Math.abs(tall.box.width - 900) <= 0.5 && Math.abs(tall.box.height - 666) <= 0.5 && Math.abs(tall.nav - 198) <= 0.5, tall);

    const s = await settings(640, 520);
    check('at 640 x 520 Settings and its Close button lie inside the window, its sidebar narrowed to icons, each tab keeping its name as its label',
      !!s && inside(s.box, s) && inside(s.close, s) && s.nav < 100 && JSON.stringify(s.tabs) === JSON.stringify(SECTIONS), s);

    const c = await fromRail(640, 520, 'Connect apps', APPS);
    check('at 640 x 520 Connect apps and its Close button lie inside the window and its page scrolls',
      !!c && inside(c.box, c) && inside(c.close, c) && c.scrolls, c);

    const n = await fromRail(640, 520, 'New Bot', NEW_BOT);
    check('at 640 x 520 Create new Bot and its Close button lie inside the window and its looks scroll',
      !!n && inside(n.box, n) && inside(n.close, n) && n.scrolls, n);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
