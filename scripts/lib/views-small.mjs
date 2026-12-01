// On a window smaller than 900 x 666 the views stay inside it (styles/views.css, settings.css,
// overlays.css): Settings and Connect apps shrink to the window less 16 pt a side and scroll inside,
// their Close buttons on screen; under 700 pt wide Settings' sidebar narrows to its icons, each tab
// keeping its name as its label; Create new Bot keeps inside a short window, its body scrolling.
// Before, each sat at its fixed size centred, so at 640 x 520 their edges and Close lay off screen.
// Read on the oracle scene (/gate/oracle-turn-1040). Control: at 1040 x 760 Settings is 900 x 666,
// its sidebar 198, and Create new Bot 440 wide with nothing to scroll.
const META = 4;
const COMMA = { key: ',', code: 'Comma', windowsVirtualKeyCode: 188 };
const CMD = { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 };
const LOG = '[role=log][aria-label="Conversation transcript"]';
const SETTINGS = '.overlay [role=dialog][aria-label="Grok Bot settings"]';
const APPS = '.overlay [role=dialog][aria-label="Connect apps"]';
const NEW_BOT = '.overlay [role=dialog].new-bot';

export async function viewsSmall({ check, precondition, ev, open, base, until, wait, page }) {
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  // The dialog's box, its Close button's box, whether each lies inside the window, and Settings' tabs.
  const look = (sel) => ev((s) => {
    const d = document.querySelector(s);
    if (!d) return null;
    const box = (e) => { const r = e?.getBoundingClientRect(); return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null; };
    const inside = (r) => !!r && r.width > 0 && r.height > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
    const dialog = box(d);
    const close = box(d.querySelector('button[aria-label="Close dialog"]'));
    const nav = d.querySelector('nav[aria-label="Settings sections"]');
    const tabs = nav ? [...nav.querySelectorAll('button')].map((b) => {
      const span = b.querySelector(':scope > span');
      const cs = span ? getComputedStyle(span) : null;
      return { name: b.textContent.trim(), labelled: !b.hasAttribute('aria-label') && !b.closest('[aria-hidden="true"]') && !!cs && cs.display !== 'none' && cs.visibility !== 'hidden' };
    }) : [];
    const body = d.querySelector('.dialog-body');
    const foot = box(d.querySelector('.dialog-foot'));
    return {
      dialog, close, inDialog: inside(dialog), inClose: inside(close), nav: nav ? nav.getBoundingClientRect().width : null, tabs,
      bodyScrolls: body ? body.scrollHeight > body.clientHeight + 1 : null, inFoot: foot ? inside(foot) : null, innerWidth, innerHeight,
    };
  }, sel);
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
    await wait(200);
    return look(SETTINGS);
  };
  const fromRail = async (width, height, button, sel) => {
    await scene(width, height);
    await ev((b) => document.querySelector(`button[aria-label="${b}"]`)?.click(), button);
    await until(async () => !!(await look(sel)), 3000, button).catch(() => {});
    await wait(200);
    return look(sel);
  };

  try {
    const tall = await settings(1040, 760);
    precondition('control: at 1040 x 760 Settings is 900 x 666 with its 198 pt sidebar and its tabs named',
      !!tall && Math.abs(tall.dialog.width - 900) <= 0.5 && Math.abs(tall.dialog.height - 666) <= 0.5 && Math.abs(tall.nav - 198) <= 0.5 && tall.tabs.length > 0 && tall.tabs.every((t) => t.name && t.labelled), tall);
    const tallBot = await fromRail(1040, 760, 'New Bot', NEW_BOT);
    precondition('control: at 1040 x 760 Create new Bot is 440 wide and its body does not scroll', !!tallBot && Math.abs(tallBot.dialog.width - 440) <= 0.5 && tallBot.bodyScrolls === false, tallBot);

    const small = await settings(640, 520);
    const names = (l) => l?.tabs.map((t) => t.name).join('|');
    check('at 640 x 520 Settings and its Close button lie inside the window, its sidebar narrows to icons and each tab keeps its name as its label',
      !!small && small.inDialog && small.inClose && small.nav < 198 && names(small) === names(tall) && small.tabs.every((t) => t.labelled), small);

    const apps = await fromRail(640, 520, 'Connect apps', APPS);
    check('at 640 x 520 Connect apps and its Close button lie inside the window', !!apps && apps.inDialog && apps.inClose, apps);

    const bot = await fromRail(640, 520, 'New Bot', NEW_BOT);
    check('at 640 x 520 Create new Bot, its Close button and its foot lie inside the window, its body scrolling', !!bot && bot.inDialog && bot.inClose && bot.inFoot && bot.bodyScrolls === true, bot);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
