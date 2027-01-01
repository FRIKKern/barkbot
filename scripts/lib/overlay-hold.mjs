// What a person with only the keyboard met in the windows over the page, beside what overlay-keys, modal-tab and
// dialog-buttons hold:
// - Create new Bot: Create is off while it creates, and a button that is off loses the focus. Tab then found nothing (the
//   rest of the window is inert), and a Create that failed left the next Enter without a button. Now Tab goes to the
//   dialog's first control, and a Create that failed has the focus back, so Enter tries again.
// - Keyboard shortcuts: in a window too low for the whole list, Tab went round on Close dialog alone, and no key reached the
//   last rows. Now the list is a Tab stop, and End shows its foot. Get BarkBot for mobile in a low window: the same of its middle.
//   Each is a stop only while there is something to scroll, also when the window changes size with it open.
// - Connect apps: Bot templates says that it opens a menu and whether it is open, and Down opens it, as it does Language.
//   A mouse that lies still over its list takes no row from the keys; before, Enter then picked another bot than was meant,
//   and in a low window Down could not stay on the last row. The wheel turned over it lights the row it brings in.
// The Shell is mounted on its own (gate/behaviour.tsx) with a Create the rule fails or lands, as in overlay-keys.
// BARKBOT_SHOTS=<folder> saves hold-create-failed.png, hold-shortcuts-foot.png, hold-mobile-foot.png and hold-templates.png.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function overlayHold({ check, precondition, ev, open, base, click, key, wait, until, windowFocus, page }) {
  const shot = async (name) => { if (!process.env.BARKBOT_SHOTS) return; const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(process.env.BARKBOT_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
  const focused = () => ev(() => {
    const a = document.activeElement;
    return !a || a === document.body ? 'body' : `${a.getAttribute('role') ?? a.tagName.toLowerCase()} ${a.getAttribute('aria-label') ?? a.textContent.trim()}`;
  });
  const shown = () => ev(() => document.querySelector('.overlay')?.getAttribute('data-overlay') ?? null);
  const clickOn = async (sel) => {
    const at = await ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
    if (at) await click(...at);
    await wait(250);
  };
  const press = async (k) => { await key(k); await wait(200); };
  const fresh = async () => {
    await open(`${base}/gate/oracle-turn-1040`); await windowFocus(true);
    await until(() => ev(() => !!document.querySelector('button[aria-label="New Bot"]')), 15000, 'the oracle scene').catch(() => {});
    await wait(200);
  };

  // Create new Bot: Create pressed by Enter three times: it fails, fails again, then lands.
  await fresh();
  await ev(async () => {
    const m = await import('/src/gate/behaviour.tsx');
    document.body.innerHTML = '<div id="t"></div>'; window.__made = 0;
    m.mount(document.getElementById('t'), undefined, {}, () => new Promise((land, fail) => { window.__made++; window.__land = land; window.__fail = () => fail(new Error('no room')); }));
  });
  await wait(300);
  await clickOn('button[aria-label="New Bot"]');
  await ev(() => document.querySelector('.new-bot-name')?.focus());
  await page.send('Input.insertText', { text: 'Pip' }); await wait(150);
  const onCreate = async () => { await ev(() => document.querySelector('.dialog.new-bot .pill.primary')?.focus()); return focused(); };
  const word = () => ev(() => document.querySelector('.dialog.new-bot .pill.primary')?.textContent.trim() ?? null);
  const fails = async () => { await ev(() => window.__fail?.()); await until(async () => (await word()) === 'Create', 3000, 'the refusal').catch(() => {}); await wait(200); };
  const nb = { before: await onCreate() };
  await press('Enter');
  nb.creating = await word(); nb.off = await focused();
  precondition('Create new Bot reads Creating… after Enter on Create', nb.before === 'button Create' && nb.creating === 'Creating…', nb);
  await press('Tab'); nb.tab = await focused();
  check('Create new Bot: while it creates, Tab goes to Close dialog, not out of the dialog', nb.tab === 'button Close dialog', nb);
  await fails(); nb.stays = await focused();
  check('control: the focus moved to Close dialog while it created stays there when Create fails', nb.stays === 'button Close dialog', nb);

  const again = { before: await onCreate() };
  await press('Enter'); again.creating = await word();
  await fails();
  again.failed = await focused(); again.says = await ev(() => document.querySelector('.dialog.new-bot [role=alert]')?.textContent ?? null);
  await shot('hold-create-failed');
  await press('Enter'); again.made = await ev(() => window.__made); again.word = await word();
  check('Create new Bot: a Create that failed has the focus back, and Enter tries again',
    again.before === 'button Create' && again.creating === 'Creating…' && again.failed === 'button Create' && /no room/.test(again.says ?? '') && again.made === 3 && again.word === 'Creating…', again);
  // Landed, so that no half-made bot is left in the browser for the rules after this one.
  await ev(() => window.__land?.()); await wait(300);
  const landed = { shown: await shown(), focus: await focused() };
  check('control: a Create that lands closes the dialog, the focus on New Bot', landed.shown === null && landed.focus === 'button New Bot', landed);

  // Keyboard shortcuts in a window too low for the whole list.
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 520, deviceScaleFactor: 0, mobile: false });
    await fresh();
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: '/', code: 'Slash', windowsVirtualKeyCode: 191, modifiers: 4 });
    await until(async () => (await shown()) === 'shortcuts', 3000, 'Keyboard shortcuts').catch(() => {}); await wait(200);
    const list = () => ev(() => { const b = document.querySelector('.shortcuts-body'); return b && { top: Math.round(b.scrollTop), most: b.scrollHeight - b.clientHeight }; });
    const ks = { shown: await shown(), start: await list() };
    precondition('Keyboard shortcuts is open in a window 520 high, its list longer than its room and at its top', ks.shown === 'shortcuts' && ks.start?.top === 0 && ks.start.most > 40, ks);
    await press('Tab'); ks.first = await focused();
    await press('Tab'); ks.second = await focused();
    await press('End');
    await until(async () => { const l = await list(); return l.top >= l.most - 1; }, 2000, 'the foot of the list').catch(() => {});
    ks.end = await list();
    await shot('hold-shortcuts-foot');
    await press('Tab'); ks.round = await focused();
    check('Keyboard shortcuts: Tab goes from Close dialog to the list, End shows its foot, and Tab goes round to Close dialog',
      ks.first === 'button Close dialog' && ks.second === 'region List of shortcuts' && ks.end.top >= ks.end.most - 1 && ks.round === 'button Close dialog', ks);

    // Its window made high enough for all of it, the focus on the list: no stop is left there, and the focus is not lost to the page.
    const size = async (height) => { await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height, deviceScaleFactor: 0, mobile: false }); await wait(400); };
    const on = async (n) => { const all = []; for (let i = 0; i < n; i++) { await press('Tab'); all.push(await focused()); } return all; };
    const tall = {};
    await press('Tab'); tall.from = await focused();
    await size(1000);
    tall.list = await list(); tall.kept = await focused(); tall.tabs = await on(3);
    await size(520); tall.low = await list(); tall.again = await on(2);
    precondition('Keyboard shortcuts 1000 high has nothing to scroll, and 520 high it has again', tall.from === 'region List of shortcuts' && tall.list?.most === 0 && tall.low?.most > 40, tall);
    check('Keyboard shortcuts with nothing to scroll: the list is no Tab stop, the focus it had is the dialog\'s, and in a low window it is a stop again',
      tall.kept === 'dialog Keyboard shortcuts' && tall.tabs.every((f) => f === 'button Close dialog') && tall.again.includes('region List of shortcuts'), tall);

    // Get BarkBot for mobile, opened in a low window and made higher.
    await size(400); await fresh();
    await clickOn('button[aria-label^="Open account menu"]');
    await ev(() => { const r = [...document.querySelectorAll('.overlay [role=menuitem]')].find((x) => x.textContent.trim().startsWith('Get BarkBot for mobile')); r?.setAttribute('data-test-mobile', ''); r?.scrollIntoView({ block: 'nearest' }); });
    await clickOn('.overlay [data-test-mobile]');
    const middle = () => ev(() => { const b = document.querySelector('.mobile-body'), f = document.querySelector('.mobile-foot')?.getBoundingClientRect(), n = document.querySelector('.mobile-note')?.getBoundingClientRect(); return b && { top: Math.round(b.scrollTop), most: b.scrollHeight - b.clientHeight, noteSeen: n.bottom <= f.top + 1 }; });
    const REGION = 'region The code and how to use it';
    const gm = { shown: await shown(), start: await middle() };
    precondition('Get BarkBot for mobile is open in a window 400 high, its last line under its foot', gm.shown === 'get-mobile' && gm.start?.top === 0 && gm.start.most > 40 && !gm.start.noteSeen, gm);
    await ev(() => document.querySelector('.mobile-close')?.focus());
    gm.tabs = await on(1);
    await watchEnd(ev, '.mobile-body');
    await press('End');
    await until(async () => { const m = await middle(); return m.top >= m.most - 1; }, 2000, 'the foot of the middle').catch(() => {});
    gm.end = await middle(); gm.saw = await endSaw(ev, '.mobile-body');
    await shot('hold-mobile-foot');
    gm.on = await on(3);
    check('Get BarkBot for mobile in a low window: Tab goes from Close dialog to its middle, End shows its last line, and Tab goes on to the two buttons and round',
      gm.tabs[0] === REGION && gm.end?.top >= gm.end?.most - 1 && gm.end?.noteSeen && gm.on[1] === 'button Done' && gm.on[2] === 'button Close dialog' && !gm.on.includes(REGION), gm);
    await size(760);
    const high = { middle: await middle(), tabs: await on(4) };
    check('Get BarkBot for mobile 760 high: nothing to scroll, and no stop there', high.middle?.most === 0 && high.tabs.length === 4 && !high.tabs.includes(REGION) && high.tabs.includes('button Close dialog') && high.tabs.includes('button Done'), high);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  // Connect apps: Bot templates.
  await fresh();
  await clickOn('button[aria-label="Connect apps"]');
  const says = () => ev(() => { const b = document.querySelector('.ca-templates'); return b && `${b.getAttribute('aria-haspopup')} ${b.getAttribute('aria-expanded')}`; });
  await ev(() => document.querySelector('.ca-templates')?.focus());
  const bt = { shown: await shown(), on: await focused(), shut: await says() };
  await press('ArrowDown'); bt.row = await focused(); bt.open = await says();
  await shot('hold-templates');
  await press('Escape'); bt.back = await focused(); bt.after = await says(); bt.still = await shown();
  check('Connect apps: Bot templates says it opens a menu, Down opens it on its first row and it says so; Escape closes the list only, the focus back on Bot templates',
    bt.shown === 'connect-apps' && bt.on === 'button Bot templates' && bt.shut === 'menu false' && bt.row.startsWith('menuitem Planner') && bt.open === 'menu true'
    && bt.back === 'button Bot templates' && bt.after === 'menu false' && bt.still === 'connect-apps', bt);

  // The list in a window so low that it scrolls, over a mouse left where its second row comes up. The page says itself which row
  // is under the mouse, or each check would pass with no mouse there at all.
  const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const list = () => ev(() => {
    const view = document.querySelector('.connect-apps .view-scroll'), v = view.getBoundingClientRect(), all = [...view.querySelectorAll('.ca-template')];
    const read = (r) => { if (!r) return null; const b = r.getBoundingClientRect(); return { name: r.querySelector('.ca-template-name').textContent.trim(), x: Math.round(b.x + b.width / 2), foot: Math.round(b.bottom), seen: b.bottom > v.top + 1 && b.top < v.bottom - 1 }; };
    return { on: read(all.find((r) => r === document.activeElement)), under: read(all.find((r) => r.matches(':hover'))), first: read(all[0]), second: read(all[1]), last: read(all.at(-1)), top: Math.round(view.scrollTop) };
  });
  const under = (what, is) => until(async () => is(await list()), 3000, what).catch(() => {});
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 400, deviceScaleFactor: 0, mobile: false }); await wait(300);
    await press('ArrowDown');
    const { x, foot } = (await list()).second ?? { x: 0, foot: 0 }, y = foot - 8;
    await press('Escape');
    await mouse(x + 40, y); await mouse(x, y);
    await press('ArrowDown');
    await under('the second row under the mouse', (l) => l.under?.name === l.second?.name);
    const still = await list();
    precondition('Bot templates is open in a window 400 high, at its top, its second row under the mouse', !!still.second && still.under?.name === still.second.name && still.top === 0, still);
    check('Bot templates opened with Down over a mouse that lies still has the focus on its first row', still.on?.name === still.first.name, still);
    for (let i = 0; i < 4; i++) await key('ArrowDown');
    await under('another row under the mouse', (l) => !!l.under && l.under.name !== l.second.name);
    await wait(200);
    const down = await list();
    precondition('the last row scrolled the list, and another row than the last came in under the mouse', down.top > 0 && !!down.under && ![down.second.name, down.last.name].includes(down.under.name), down);
    check('Down four times is then on the last row, and stays there', down.on?.name === down.last.name && down.on.seen, down);
    // The wheel is a person's: the row it brings in under the mouse takes the focus, or the one that has it would be out of sight.
    await press('Home');
    const top = await list();
    await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: top.last.foot - 8 - y });
    await under('the last row under the mouse', (l) => l.under?.name === l.last.name);
    await wait(200);
    const rolled = await list();
    precondition('Home put the focus on the first row, and the wheel took that row out of sight and the last one in under the mouse',
      top.on?.name === top.first.name && !rolled.first.seen && rolled.under?.name === rolled.last.name, { top, rolled });
    check('the wheel turned over the list, the mouse still, puts the focus on the row that came in under it', rolled.on?.name === rolled.last.name, rolled);
  } finally {
    await mouse(1, 1);
    await page.send('Emulation.clearDeviceMetricsOverride');
  }

  await veryLow({ check, precondition, ev, open, base, key, until, page, click });
}

// What End did, for a check that times out on it: whether the page got the key and stopped it, where the focus was, and how far
// `s` scrolled at most. It only listens. watchEnd right before the key, endSaw after.
const watchEnd = (ev, s) => ev((s) => {
  const d = document.querySelector(s), saw = window.__end = { key: null, before: d.scrollTop, highest: d.scrollTop };
  window.addEventListener('keydown', (e) => { if (e.key === 'End') saw.key ??= e; }, { capture: true });
  d.addEventListener('scroll', () => { saw.highest = Math.max(saw.highest, d.scrollTop); }, { passive: true });
}, s);
const endSaw = (ev, s) => ev((s) => {
  const { key, before, highest } = window.__end, d = document.querySelector(s), a = document.activeElement;
  return { got: !!key, prevented: key?.defaultPrevented ?? null, windowFocus: document.hasFocus(),
    focused: a ? `${a.tagName.toLowerCase()}${[...a.classList].map((c) => `.${c}`).join('')} ${a.getAttribute('aria-label') ?? ''}`.trim() : null,
    before, highest, after: d?.scrollTop ?? null };
}, s);

// A dialog can fit and still cut the code in two, or put the whole range above the page.
async function veryLow({ check, precondition, ev, open, base, key, until, page, click }) {
  // innerWidth has the new size before the page is drawn in it. End is pressed only after that.
  const painted = () => ev(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
  const size = async (width, height) => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
    await until(() => ev((w, h) => innerWidth === w && innerHeight === h, width, height), 5000, `${width} x ${height}`);
    await painted();
  };
  const has = (s) => ev((s) => !!document.querySelector(s), s);
  const see = (s) => until(() => has(s), 5000, s);
  const enter = async (s, next) => {
    await see(s);
    await ev((s) => document.querySelector(s).focus(), s);
    precondition(`Enter on ${s} before ${next} appears`, await has(`${s}:focus`) && !(await has(next)));
    await key('Enter');
    await see(next);
  };
  // Sample the top and bottom too. The viewport alone misses an inner box clipping the target.
  const read = (s) => ev((s) => {
    const e = document.querySelector(s), r = e.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const whole = e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      && r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
      && [r.top + 1, y, r.bottom - 1].every((at) => e.contains(document.elementFromPoint(x, at)));
    return { x, y, w: r.width, h: r.height, whole, text: e.textContent.trim() };
  }, s);
  const mobile = '.mobile[role=dialog]', svg = '.mobile-code > svg', account = 'button[aria-label^="Open account menu"]';
  const scroll = (s) => ev((s) => {
    const d = document.querySelector(s);
    return { top: d.scrollTop, left: d.scrollHeight - d.clientHeight - d.scrollTop, scrolls: /auto|scroll/.test(getComputedStyle(d).overflowY) };
  }, s);
  const voice = 'button[data-picker="voice-picker"]', speed = '.slider-thumb input[aria-label="Speed"]', language = '.voice-dialog [aria-label="Language"]';
  const mouse = (type, x, y, buttons) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons });
  try {
    await size(1040, 600);
    await open(`${base}/`);
    await enter(account, '.account-menu [role=menu]');
    precondition('the account menu has Get mobile and the dialog is still closed', await ev(() => {
      const item = [...document.querySelectorAll('.account-menu [role=menuitem]')].find((e) => e.textContent.trim() === 'Get BarkBot for mobile');
      if (!item || document.querySelector('.mobile')) return false;
      item.focus();
      return item === document.activeElement;
    }));
    await key('Enter');
    await see(`${mobile}:focus ${svg} path[d^="M"]`);
    const box = await read(mobile), full = await read(svg);
    check('control at 600 high: the live dialog is 320 x 471 and the whole code is 224 square',
      box.w === 320 && box.h === 471 && full.w === 224 && full.h === 224 && full.whole, { box, full });
    for (const [w, h] of [[320, 200], [375, 128]]) {
      await size(w, h);
      await ev((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), svg);
      const code = await read(svg), frame = await read('.mobile-code'), before = await scroll(mobile);
      const drawn = await ev((s) => {
        const q = document.querySelector(s), ink = q.querySelector('path').getBBox();
        return ink.width >= 21 && ink.height === ink.width && q.viewBox.baseVal.width === ink.width + 8;
      }, svg);
      check(`${w} x ${h}: one scroll position shows the entire live QR code including its quiet zone`,
        drawn && before.scrolls && before.top > 0 && code.whole && code.w >= 120 && code.w === code.h
          && code.w === frame.w && code.h === frame.h && code.x === frame.x && code.y === frame.y, { drawn, code, frame, before });
      if (before.scrolls) {
        precondition('End starts on the focused dialog with the foot still below it',
          await has('.mobile:focus') && before.left > 1 && !(await read('.mobile-foot button:last-child')).whole, before);
        await watchEnd(ev, mobile);
        await painted();
        await key('End');
        await until(async () => (await scroll(mobile)).left <= 1, 5000, 'End to reach the buttons')
          .catch(async (e) => { throw new Error(`${e.message} at ${w} x ${h}: ${JSON.stringify({ left: before.left, ...await endSaw(ev, mobile).catch((x) => ({ unread: x.message })) })}`); });
      }
      const copy = await read('.mobile-foot button:first-child'), done = await read('.mobile-foot button:last-child');
      check(`${w} x ${h}: Copy link and Done are both wholly in reach at the foot`,
        copy.text === 'Copy link' && done.text === 'Done' && copy.whole && done.whole, { copy, done });
    }
    await size(1040, 600);
    precondition('Get mobile keeps focus after resizing', await has('.mobile:focus'));

    // At 400 high the buttons stay put below the scrolling middle. A refusal must be visible there.
    await size(1040, 400);
    const pill = '.mobile-foot button:first-child', ready = await read(pill), note = await read('.mobile-note');
    precondition('Copy link is in view with its status clipped away', ready.whole && ready.text === 'Copy link' && !note.whole, { ready, note });
    await ev(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      document.execCommand = () => false;
    });
    await click(ready.x, ready.y);
    await until(async () => (await read('.mobile-note')).text === 'Could not copy', 3000, 'the refusal');
    const refused = await read(pill);
    check('Get mobile shows Could not copy on the visible button while the status is out of sight',
      refused.whole && refused.text === 'Could not copy' && await has(`${pill}:focus`), refused);
    await until(async () => (await read(pill)).text === 'Copy link', 4000, 'Copy link to return');
    await size(1040, 600);
    precondition('Escape starts inside Get mobile', await has(`${pill}:focus`));
    await key('Escape');
    await until(async () => !(await has(mobile)) && await has(`${account}:focus`), 5000, 'focus back on the account button');

    for (const w of [900, 600]) {
      await size(w, 600);
      await open(`${base}/gate/oracle-turn-1040`);
      if (w === 600) {
        await enter('.bot-pill[aria-expanded=false]', '.app[data-narrow-open]');
        await until(() => ev(() => document.querySelector('.details').offsetWidth === document.querySelector('.details-body').offsetWidth), 5000, 'the open panel');
      }
      await enter(voice, '.voice-card[aria-checked=true]:focus');
      const grid = await read('.voice-grid'), dialog = await read('.voice-dialog');
      check(`control at ${w} x 600: Voice has its 322 grid and 300 x 425.5 window`,
        grid.h === 322 && dialog.w === 300 && dialog.h === 425.5, { grid, dialog });
      await size(w, 140);
      await until(() => ev(() => document.querySelector('.voice-picker')?.getBoundingClientRect().bottom === 132), 5000, 'Voice 8 above the bottom');
      precondition('Home starts on Helix', await has('.voice-card[aria-checked=true]:focus') && (await read('.voice-card:focus .voice-name')).text === 'Helix');
      await key('Home');
      await see('.voice:first-child .voice-card[aria-checked=true]:focus');
      precondition('Shift+Tab starts on Altair at 1.0x', (await read('.voice-card:focus .voice-name')).text === 'Altair' && await has(`${speed}[aria-valuetext="1.0x"]`));
      for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
      await see(`${speed}:focus`);
      const thumb = await read('.slider-thumb'), track = await read('.slider-track'), top = await scroll('.voice-dialog');
      const reachable = thumb.whole && thumb.w === 20 && thumb.h === 20 && track.whole && track.w > 40;
      check(`${w} x 140: Shift+Tab shows the whole Speed thumb and track in a scrolling dialog`,
        reachable && top.scrolls && top.left > 0, { thumb, track, top });
      if (reachable) {
        const end = track.x + track.w / 2 - 2;
        await mouse('mouseMoved', thumb.x, thumb.y, 0);
        precondition('the focused thumb starts at 1.0x', await has(`${speed}:focus[aria-valuetext="1.0x"]`) && (await read('.speed-value')).text === '1.0x');
        await mouse('mousePressed', thumb.x, thumb.y, 1);
        try {
          precondition('the press alone has not changed Speed', await has(`${speed}[aria-valuetext="1.0x"]`));
          await mouse('mouseMoved', end, thumb.y, 1);
          await see(`${speed}[aria-valuetext="2.0x"]`);
        } finally { await mouse('mouseReleased', end, thumb.y, 0); }
        check(`${w} x 140: dragging to the right reads 2.0x`, (await read('.speed-value')).text === '2.0x');
      }
      await ev((s) => document.querySelector(s).scrollIntoView({ block: 'end', behavior: 'instant' }), language);
      const button = await read(language), bottom = await scroll('.voice-dialog');
      check(`${w} x 140: the Voice dialog scrolls down from Speed to Language`, bottom.top > top.top && button.whole, { top, bottom, button });
      precondition('Language is in reach with its list closed', button.whole && await has(`${language}[aria-expanded=false]`) && !(await has('.language-picker')), button);
      await click(button.x, button.y);
      await see('.language-picker [role=option][aria-selected=true]:focus');
      const first = await read('.language-picker [role=option]:focus');
      precondition('End starts on Auto-detect', first.text === 'Auto-detect' && first.whole, first);
      await key('End');
      await see('.language-picker [role=option]:last-child:focus');
      const last = await read('.language-picker [role=option]:focus');
      check(`${w} x 140: Language shows both ends of its list`, last.text === 'Vietnamese' && last.whole, { first, last });
      precondition('Escape starts in the open list', await has('.language-picker [role=option]:focus'));
      await key('Escape');
      await see(`${language}[aria-expanded=false]:focus`);
      precondition('Escape starts back on Language with the list gone', !(await has('.language-picker')) && await has(`${language}:focus`));
      await key('Escape');
      await until(async () => !(await has('.voice-picker')) && await has(`${voice}:focus`), 5000, 'focus back on Voice');
    }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await open(`${base}/gate/oracle-turn-1040`);
  }
}
