// The gear at the panel's top left opens the bot's own page over the conversation and the panel (Grok 1.11.1,
// seen 22 December 2026 in pictures at 1042 x 760; components/BotPage.tsx, styles/bot-page.css), and X or
// Escape closes it. On the oracle scene, with real pointer and key events: the gear (place, 31 to 44 under the
// pointer), the page's places against the picture, X, Escape and the focus, the tabs, the lines that say what is
// not here yet, Connect apps, the keys that wait, the gear beside the Library's Search, and 390 px. That scroll
// place and draft come back is bot-page-live.mjs's (the live page).
// Controls: before the press there is no page; the pointer off the gear leaves it 31; Escape with the page
// closed still closes the panel.
import { drawn, near as alike } from './drawn.mjs';

const GEAR = 'aside.details button[aria-label="Bot settings"]';
const PAGE = '.bot-page';

const at = (ev, sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height] : null; }, sel);
const mid = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];
const near = (a, b, tol) => !!a && b.every((v, i) => v === null || Math.abs(a[i] - v) <= tol);

export async function botPage({ check, precondition, ev, open, base, until, wait, click, key, page }) {
  const look = () => ev((g, p) => {
    const f = document.activeElement;
    return {
      page: !!document.querySelector(p),
      gear: document.querySelector(g) === f,
      onPage: document.querySelector(p) === f,
      focus: f && f !== document.body ? `${f.tagName.toLowerCase()} ${f.getAttribute('aria-label') ?? f.textContent.trim().slice(0, 30)}` : null,
      convo: document.querySelector('main.convo')?.inert ?? null,
      details: document.querySelector('aside.details')?.inert ?? null,
      panel: document.querySelector('.app')?.dataset.panel ?? null,
      dialog: document.querySelector('[role=dialog]:not(.preview)')?.getAttribute('aria-label') ?? null,
      tab: document.querySelector(`${p} [role=tab][aria-selected=true]`)?.textContent.trim() ?? null,
      said: document.querySelector(`${p} [role=tabpanel]`)?.innerText.trim() ?? null,
      tips: [...document.querySelectorAll('.tip')].map((t) => t.textContent.trim()),
      share: document.querySelector(`${p} .bot-page-acts [role=status]`)?.textContent ?? null,
      rail: document.querySelector('aside.rail')?.inert ?? false,
    };
  }, GEAR, PAGE);
  const press = async (sel) => { const b = await at(ev, sel); if (b) await click(...mid(b)); return !!b; };
  const settle = async (want) => { await until(async () => want(await look()), 3000, 'the page').catch(() => {}); await wait(80); return look(); };
  const openPage = async () => { await press(GEAR); return settle((l) => l.page); };
  const combo = async (k, code, vk, modifiers) => {
    await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers });
    await wait(100);
  };
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });

  try {
    await size(1042, 760); // the picture's own size
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => near(await at(ev, 'aside.details'), [722, 0, 320, 760], 0.5), 15000, 'the oracle scene').catch(() => {});
    const start = await look();
    precondition('the oracle scene is up at 1042 with the panel open and no page', !start.page && start.panel === 'open' && start.details === false, start);

    // The gear: its place, and what the pointer does to it. A drawn colour: its fill with the wash over it.
    const fill = () => ev((g) => { const e = document.querySelector(g); if (!e) return null; const s = getComputedStyle(e); const n = (c) => (c.match(/[\d.]+/g) ?? []).map(Number); const wash = /rgba?\([^)]*\)|color\([^)]*\)/.exec(s.backgroundImage)?.[0]; const w = wash ? n(wash) : null; const base = n(s.backgroundColor)[0]; return w ? Math.round(245 * (w[3] ?? 1) + base * (1 - (w[3] ?? 1))) : base; }, GEAR);
    const gear = await at(ev, GEAR);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400, y: 740 });
    await wait(80);
    const rest = await fill();
    if (gear) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: mid(gear)[0], y: mid(gear)[1] });
    await wait(80);
    const lit = await fill();
    check('the panel has a gear at its top left, 36 round at 734,12, that reads 31 and lights up to 43-44 under the pointer (control: 31 with the pointer elsewhere)', near(gear, [734, 12, 36, 36], 0.5) && rest === 31 && lit >= 43 && lit <= 45, { gear, rest, lit });

    const opened = await openPage();
    check("a press on the gear opens the bot's page, focused; the conversation and the panel under it are inert, the rail is not (control: no page before the press)", !start.page && opened.page && opened.onPage && opened.convo === true && opened.details === true && !opened.rail, { start, opened });

    // Places, against the picture (about +-1 px). Words by their left edge and middle: the font is a stand-in (F6).
    const places = await ev((p) => {
      const box = (s) => { const r = document.querySelector(`${p} ${s}`)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10) : null; };
      const words = (s) => { const e = document.querySelector(`${p} ${s}`); if (!e) return null; const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.right].map((v) => Math.round(v * 10) / 10); };
      return { band: box('.bot-page-band'), share: box('.bot-page-share'), close: box('.bot-page-close'), general: box('[role=tab]'), card: box('.bot-page-card'), plug: box('.bot-page-plug'), face: box('.bot-page-face'),
        name: words('.bot-page-name'), line: (() => { const e = document.querySelector(`${p} .bot-page-line`), r = e?.getBoundingClientRect(); return r ? [r.x + parseFloat(getComputedStyle(e).paddingLeft), r.y + r.height / 2] : null; })(), priv: words('.bot-page-private'), head: words('h2'), apps: words('.bot-page-apps') };
    }, PAGE);
    const want = { band: [88, 0, 954, 124], share: [913, 12, 73, 36], close: [994, 12, 36, 36], general: [141, 258, 64, 26], card: [137, 338, 856, 46], plug: [150, 349, 24, 24], face: [146, 92, 68, 62], name: [149, 176], line: [149, 207], priv: [149, 232], head: [149, 318.5], apps: [null, 318.5, 979] };
    const off = Object.keys(want).filter((k) => !near(places[k], want[k], 1.5));
    check('the page stands where the picture has it, within 1.5: band, picture, name, description, Private to you, tabs, connectors and its card, Share and X', off.length === 0, { off, places, want });

    await press(`${PAGE} button[aria-label="Close"]`);
    const shut = await settle((l) => !l.page);
    check('X closes the page: the conversation and the panel are back, open, and the focus is on the gear', opened.page && !shut.page && shut.convo === false && shut.details === false && shut.panel === 'open' && shut.gear, shut);

    const second = await openPage();
    await key('Escape');
    const escaped = await settle((l) => !l.page);
    check('Escape closes the page only: the panel stays open and the focus is on the gear', second.page && !escaped.page && escaped.panel === 'open' && escaped.gear, { second, escaped });
    await key('Enter');
    const entered = await settle((l) => l.page);
    check('Enter on the gear opens it too', entered.page && entered.onPage, entered);

    // Tab goes to the page's own first control, and what is under the page takes no keys.
    await key('Tab');
    const tabbed = await settle((l) => l.tips.length > 0);
    await combo('\\', 'Backslash', 220, 4);
    const kept = await look();
    check('Tab from the page reaches Share, which says it shares the conversation, and Command+\\ leaves the panel under the page open', tabbed.focus === 'button Share conversation' && tabbed.tips.includes('Share conversation') && kept.page && kept.panel === 'open', { tabbed, kept });

    // The two tabs, by key, and the lines that say what is not here yet.
    await press(`${PAGE} [role=tab]`);
    await key('ArrowRight');
    const knowledge = await look();
    await key('ArrowLeft');
    const general = await look();
    check('Right shows Knowledge, which says it is not in BarkBot yet, and Left shows General again', knowledge.tab === 'Knowledge' && /not in BarkBot yet/.test(knowledge.said ?? '') && knowledge.focus === 'button Knowledge' && general.tab === 'General' && /Connectors are not in BarkBot yet/.test(general.said ?? ''), { knowledge, general });

    // Connect apps opens the one we have; its Escape is its own, and the page stays.
    await press(`${PAGE} .bot-page-apps`);
    const apps = await settle((l) => l.dialog === 'Connect apps');
    await key('Escape');
    const appsShut = await settle((l) => !l.dialog);
    check('Connect apps on the page opens Connect apps; Escape closes that one only, the focus back on the button', apps.dialog === 'Connect apps' && !appsShut.dialog && appsShut.page && appsShut.focus === 'button Connect apps', { apps, appsShut });

    await press(`${PAGE} button[aria-label="Share conversation"]`);
    const shared = await settle((l) => !!l.share);
    check("Share on the page shares the conversation, and says that both under the button and to a screen reader", shared.page && /conversation/i.test(shared.share ?? '') && shared.tips.includes(shared.share), shared);

    // The open bot's own tile closes the page.
    await press('.rail-tile[aria-current="page"]');
    const home = await settle((l) => !l.page);
    const left = await ev(() => [...document.querySelectorAll('.tip')].map((t) => t.textContent));
    check("a press on the open bot's own tile closes the page, and Share's line goes with it", shared.page && shared.tips.includes(shared.share) && !home.page && home.convo === false && left.length === 0, { shared, home, left });

    // On the Library tab the gear keeps its place, and Search and the open field stand clear of it.
    await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
    await until(async () => !!(await at(ev, 'aside.details .lib-search')), 3000, "Library's Search").catch(() => {});
    const search = await at(ev, 'aside.details .lib-search');
    const gearThere = await at(ev, GEAR);
    await press('aside.details .lib-search');
    const field = await at(ev, 'aside.details .lib-search-field');
    check("on the Library tab the gear is in the same place, Search 8 right of it, and Search's open field starts clear of the gear", near(gearThere, gear ?? [NaN], 0.5) && near(search, [778, 12, 36, 36], 0.5) && !!field && field[0] >= 778, { gearThere, search, field });
    await key('Escape');

    // 390 px: from the panel's sheet, over everything, and nothing wider than the window.
    await size(390, 800);
    await open(`${base}/gate/oracle-turn-1040`);
    await until(async () => (await ev(() => document.querySelector('.bot-pill')?.getAttribute('aria-expanded'))) === 'false', 5000, 'the phone').catch(() => {});
    await press('button[aria-label="View conversation details"]');
    await until(async () => (await at(ev, 'aside.details'))?.[2] === 390, 3000, 'the sheet').catch(() => {});
    await wait(350);
    const phone = await openPage();
    const wide = await ev((p) => { const e = document.querySelector(p); if (!e) return null; const r = e.getBoundingClientRect(); const s = e.querySelector('.bot-page-scroll'); return { box: [r.x, r.y, r.width, r.height], over: s.scrollWidth - s.clientWidth, out: [...e.querySelectorAll('button, h1, h2, p')].filter((x) => { const b = x.getBoundingClientRect(); return b.width > 1 && (b.left < 0 || b.right > innerWidth); }).map((x) => x.textContent.trim()) }; }, PAGE);
    check('at 390 the page covers the window, nothing on it is cut or runs past the side', phone.page && near(wide?.box, [0, 0, 390, 800], 0.5) && wide.over === 0 && wide.out.length === 0, wide);
    // The box above fits even when the last word inside it is clipped. Try both kinds of long name in the same heading.
    const names = await ev(() => {
      const heading = document.querySelector('.bot-page-name'), text = heading.firstChild, original = text.data;
      const scroll = heading.closest('.bot-page-scroll');
      try {
        return [original, 'West Harbour Maintenance Schedule North', 'WestHarbourMaintenanceScheduleSouth'].map((name) => {
          text.data = name;
          return { name, lines: heading.clientHeight / parseFloat(getComputedStyle(heading).lineHeight),
            fits: heading.scrollWidth <= heading.clientWidth && heading.scrollHeight <= heading.clientHeight && scroll.scrollWidth <= scroll.clientWidth };
        });
      } finally { text.data = original; }
    });
    check('at 390 the full bot name fits above the description, even without spaces, and a short name stays on one line',
      names[0].lines === 1 && names.slice(1).every((n) => n.lines > 1) && names.every((n) => n.fits), names);
    // Bots, with the keyboard's ring and an unread dot (put in here: the scene has none), is painted over the band and not only
    // pressed through it: the same pixels stand there with the band as without (control: beside the button they are others).
    await key('Tab');
    const bots = await at(ev, `${PAGE} .rail-toggle`);
    const mark = await ev((p) => { const b = document.querySelector(`${p} .rail-toggle`); if (!b) return null; if (!b.querySelector('.bots-dot')) b.insertAdjacentHTML('beforeend', '<span class="bots-dot" data-put></span>'); const r = b.querySelector('.bots-dot').getBoundingClientRect(); return { dot: [r.x + r.width / 2, r.y + r.height / 2], focus: document.activeElement === b }; }, PAGE);
    const see = drawn(page, ev);
    const shown = async (seen) => { await ev((p, seen) => new Promise((ok) => { document.querySelector(`${p} .bot-page-band`).style.visibility = seen ? '' : 'hidden'; requestAnimationFrame(() => requestAnimationFrame(ok)); }), PAGE, seen); return see(0, 0, 90, 60); };
    const withBand = await shown(true), without = await shown(false);
    await shown(true);
    await ev((p) => document.querySelector(`${p} .bots-dot[data-put]`)?.remove(), PAGE);
    const [cx, cy] = bots ? mid(bots) : [NaN, NaN];
    const points = withBand.flatMap((row, y) => row.map((_, x) => [x, y])), other = ([x, y]) => !alike(withBand[y][x], without[y][x], 3);
    const under = points.filter(([x, y]) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < 21).filter(other); // 18, and 3 to the ring's outside
    const dot = mark && withBand[Math.floor(mark.dot[1])][Math.floor(mark.dot[0])], ringed = bots && withBand[Math.round(cy)][Math.floor(cx + 19.5)];
    const beside = points.filter(([x]) => x >= 60).filter(other).length;
    check('at 390 Bots is painted over the band: its disc, its dot and the keyboard\'s ring round it (control: the band is drawn beside it)', near(bots, [12, 12, 36, 36], 0.5) && !!mark?.focus && under.length === 0 && dot?.[2] > dot?.[0] + 100 && ringed?.[2] > ringed?.[0] + 100 && beside > 500, { bots, mark, under: under.length, at: under[0], dot, ringed, beside });
    // The keyboard's focus is off Bots again, on the page as it was: left there, the list would open as for the keyboard, with the
    // open bot's hint beside its tile, and the first Escape would hide that hint and not close the list (tips.tsx; rail-card.mjs).
    await ev((p) => document.querySelector(p)?.focus({ preventScroll: true }), PAGE);
    // The list of bots is in reach from the page there too; Escape closes the list first, not the page.
    await press(`${PAGE} .rail-toggle`);
    await until(() => ev(() => { const r = document.querySelector('aside.rail')?.getBoundingClientRect(); return !!r && r.left === 0; }), 3000, 'the list of bots').catch(() => {});
    const list = await ev((p) => { const r = document.querySelector('aside.rail').getBoundingClientRect(); return { left: r.left, over: !!document.elementFromPoint(r.left + 44, 300)?.closest('aside.rail, .rail-scrim'), page: !!document.querySelector(p) }; }, PAGE);
    await key('Escape');
    const listShut = await ev((p) => ({ open: document.querySelector('.app').hasAttribute('data-rail-open'), page: !!document.querySelector(p), focus: document.activeElement === document.querySelector(`${p} .rail-toggle`) }), PAGE);
    check('at 390 Bots on the page opens the list of bots over it; Escape closes the list and the page stays, the focus on Bots', list.left === 0 && list.over && list.page && !listShut.open && listShut.page && listShut.focus, { list, listShut });
    // The keyboard's own way (rail-card.mjs has it in the conversation): Bots reached with Tab and opened with Enter, the focus is on
    // the open bot with its card beside it, and Escape takes one thing at a time: the card, then the list, then (not here) the page.
    const byKey = () => ev((p) => {
      const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom] : null; };
      const f = document.activeElement, tile = f?.closest('.rail-tile[aria-current="page"]');
      return { page: !!document.querySelector(p), list: document.querySelector('.app').hasAttribute('data-rail-open'), rail: box('aside.rail'), bots: f === document.querySelector(`${p} .rail-toggle`), ring: !!f?.matches(':focus-visible'), tile: !!tile, at: tile ? box('.rail .rail-tile[aria-current="page"]') : null, focus: f?.getAttribute('aria-label') ?? null, card: box('.preview'), of: document.querySelector('.preview-name')?.textContent ?? null };
    }, PAGE);
    const stands = async (want, what) => {
      let was = null;
      await until(async () => { const now = await byKey(), same = want(now) && JSON.stringify(now) === was; was = JSON.stringify(now); return same; }, 3000, what).catch(() => {});
      return byKey();
    };
    const putBack = async () => { await ev((p) => document.querySelector(p)?.focus({ preventScroll: true }), PAGE); return stands((l) => l.page && !l.list && l.rail?.[2] <= 0 && !l.card, 'the page as it was'); };
    const asItWas = await putBack();
    await key('Tab');
    const reached = await byKey();
    await key('Enter');
    const carded = await stands((l) => l.rail?.[0] === 0 && !!l.card, "the list and the open bot's card");
    await key('Escape');
    const uncarded = await stands((l) => !l.card, 'the card to go');
    await key('Escape');
    const unlisted = await stands((l) => !l.list && l.rail?.[2] <= 0, 'the list to go');
    // 8 right of its tile and centred on it, or 8 from the window's top if that is nearer.
    const besideTile = ({ card, at: tile }) => !!card && !!tile && Math.abs(card[0] - tile[2] - 8) <= 0.5 && Math.abs(card[1] - Math.max(8, (tile[1] + tile[3] - card[3] + card[1]) / 2)) <= 1 && card[2] <= 382.5;
    check("at 390 Bots on the page, reached with Tab and opened with Enter: the open bot has the focus and its card stands beside its tile; the first Escape takes the card and leaves the list, the second closes the list, and the focus is on Bots, the page still there (control: no card and no list before)",
      !asItWas.list && !asItWas.card && reached.bots && reached.ring && carded.page && carded.list && carded.tile && !!carded.of && !!carded.focus?.startsWith(carded.of) && besideTile(carded) && uncarded.page && uncarded.list && uncarded.tile && !uncarded.card && unlisted.page && !unlisted.list && !unlisted.card && unlisted.bots, { asItWas, reached, carded, uncarded, unlisted });
    // The focus is on the page again, and the list gone, before the next step.
    await putBack();
    // Tab on past the list's last button: the focus lands on the page, so the list closes and nothing focused is under it.
    // The list slides for 300 ms and covers Bots until it is gone, so a press waits for that.
    const openList = async () => {
      await until(() => ev(() => (document.querySelector('aside.rail')?.getBoundingClientRect().right ?? 1) <= 0), 3000, 'the list to be gone').catch(() => {});
      await press(`${PAGE} .rail-toggle`);
      await until(() => ev(() => { const r = document.querySelector('aside.rail')?.getBoundingClientRect(); return !!r && r.left === 0 && !!document.activeElement?.closest('aside.rail'); }), 3000, 'the list of bots').catch(() => {});
      return where();
    };
    const where = () => ev((p) => { const f = document.activeElement, r = f?.getBoundingClientRect(); return { page: !!document.querySelector(p), list: document.querySelector('.app').hasAttribute('data-rail-open'), sheet: !document.querySelector('aside.details').inert, convo: !document.querySelector('main.convo').inert, inList: !!f?.closest('aside.rail'), onPage: !!f?.closest(p), onBots: !!f?.matches('.convo-head .rail-toggle'), seen: !!r && r.width > 0 && !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button, a') && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('button, a') === f }; }, PAGE);
    const listed = await openList();
    let tabbedOut = listed;
    for (let i = 0; i < 8 && tabbedOut.inList; i++) { await key('Tab'); tabbedOut = await where(); }
    await wait(400);
    tabbedOut = await where();
    check('at 390 Tab out of the list of bots onto the page behind it closes the list, and what has the focus is in sight (control: the list was open with the focus in it)', listed.page && listed.list && listed.inList && tabbedOut.page && tabbedOut.onPage && !tabbedOut.list && tabbedOut.seen, { listed, tabbedOut });
    // The bot that is open, picked in the list: its conversation, with neither the page nor the panel's sheet over it.
    const relisted = await openList();
    await press('aside.rail .rail-tile[aria-current="page"]');
    await wait(400);
    const landed = await where();
    check("at 390 a press on the open bot in the list ends in its conversation: no page, no list, no panel over it, the focus on Bots in sight (control: the page was open, with the list over it)", relisted.page && relisted.list && !landed.page && !landed.list && !landed.sheet && landed.convo && landed.onBots && landed.seen, { relisted, landed });
    await press('button[aria-label="View conversation details"]');
    await until(async () => (await at(ev, 'aside.details'))?.[2] === 390, 3000, 'the sheet again').catch(() => {});
    await wait(350);
    const phoneAgain = await openPage();
    await press(`${PAGE} button[aria-label="Close"]`);
    const phoneShut = await settle((l) => !l.page);
    check('at 390 X brings back the panel sheet it was opened from, the focus on the gear', phoneAgain.page && !phoneShut.page && phoneShut.details === false && phoneShut.gear, phoneShut);

    // The window made narrower with the page open: the panel goes, and the gear with it. The open bot picked with
    // Command+K then ends on the name pill, not on nothing.
    await size(1042, 760);
    await open(`${base}/gate/oracle-turn-1040`);
    const wideOpen = await openPage();
    await size(700, 760);
    const narrowed = await settle((l) => l.panel === 'closed');
    await combo('k', 'KeyK', 75, 4);
    await until(() => ev(() => document.activeElement?.classList.contains('switcher-field')), 3000, 'Go to bot').catch(() => {});
    await page.send('Input.insertText', { text: 'Oracle' });
    await until(() => ev(() => document.querySelector('.switcher-row[aria-selected="true"]')?.textContent === 'Oracle'), 3000, 'the open bot in Go to bot').catch(() => {});
    await key('Enter');
    const onPill = await settle((l) => !l.page);
    check('at 700 with the panel gone, the open bot picked with Command+K closes the page and the focus is on its name pill (control: the page was open over a closed panel)', wideOpen.page && narrowed.page && narrowed.panel === 'closed' && !onPill.page && !onPill.dialog && onPill.focus === 'button View conversation details', { narrowed, onPill });

    // Control: with the page closed, Escape closes the panel as before, and a letter reaches Prompt.
    await size(1042, 760);
    await open(`${base}/gate/oracle-turn-1040`);
    await key('Escape');
    const panelShut = await settle((l) => l.panel === 'closed');
    check('control: with no page open Escape closes the panel, as before', panelShut.panel === 'closed', panelShut);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
}
