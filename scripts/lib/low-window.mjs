// In a low window everything is reached with the mouse alone: the right panel (Activity, Library), a bot's own page, the
// bot list and the windows over them. Grok Bot 1.3.0 scrolls all under the panel's head in one box, 720,60 320 x 700, its
// tabs sticky in it (fixtures/states/oracle-new-bot-dialog.json, -edit-avatar). Ours cut the panel at the window's foot:
// only the keyboard's focus could move it.
// A control counts as reached when it can stand under the pointer with only the boxes a wheel scrolls moved (overflow auto
// or scroll); what a box that merely hides its rest was moved to is taken back first.
// The panel besides: the wheel takes it to its end, its head and Close stay, its tabs stop under the head, the line at its
// edge goes to the window's foot. A tab opens at its top, under the tabs, also from the middle of the other. By keyboard, down
// with Tab and up again with Shift+Tab, no ring is cut and nothing stands on one: not the head, the tabs nor their fade
// (control: without the panel's scroll-padding the way up has rings under the tabs). Control: at 760 the scene's panel fits and does not move.
import { BLUE, keyboard, wrong } from './keyboard-ring.mjs';
import { createHash } from 'node:crypto';

const TXT = Buffer.from('low window\n'), LIGHT_BLUE = 'rgb(10, 112, 232)';

export async function lowWindow({ check, precondition, ev, open, base, until, wait, windowFocus, stub, page, click, session }) {
  const { tab, settled, stop } = keyboard({ ev, page, wait });
  const size = async (width, height) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await until(() => ev((w, h) => innerWidth === w && innerHeight === h, width, height), 5000, 'the size').catch(() => {}); await wait(250); };
  const press = async (sel, text) => { const at = await ev((s, t) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility({ visibilityProperty: true }) && (!t || x.textContent.trim().startsWith(t))); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, text); if (at) await click(...at); await wait(350); return !!at; };
  // The controls in a place and the foot of each of its parts, and those the mouse cannot bring into sight.
  const reach = (sel) => ev(async (sel) => {
    const place = [...document.querySelectorAll(sel)].find((e) => e.checkVisibility({ visibilityProperty: true })), out = []; let n = 0;
    if (!place) return { place: false, n, out };
    const scrolls = (e) => /auto|scroll/.test(getComputedStyle(e).overflowY);
    const back = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (p !== document.documentElement && p !== document.body && p.scrollTop && !scrolls(p)) p.scrollTop = 0; };
    const parts = [...place.querySelectorAll('button, a[href], input, textarea, [tabindex="0"], [role=menuitem], [role=option], .section, .library-items > li, .bot-page-card, .bot-page-empty')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.disabled && !e.closest('[inert]') && e.getClientRects().length && getComputedStyle(e).clipPath === 'none');
    for (const e of parts) {
      const part = e.matches('.section'); n++;
      e.scrollIntoView({ block: part ? 'end' : 'nearest', behavior: 'instant' }); back(e);
      await new Promise((r) => requestAnimationFrame(r));
      const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = part ? b.bottom - 3 : b.y + b.height / 2, hit = document.elementFromPoint(x, y);
      if (!hit || !(e.contains(hit) || hit.contains(e))) out.push(`${(e.getAttribute('aria-label') || e.textContent.trim() || e.className).slice(0, 30)} at ${Math.round(y)}`);
    }
    place.querySelectorAll('*').forEach((e) => { if (e.scrollTop && scrolls(e)) e.scrollTop = 0; });
    return { place: true, n, out };
  }, sel);
  const panel = () => ev(() => {
    const d = document.querySelector('aside.details'), body = d.querySelector('.details-body'), top = (s) => { const e = d.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top * 10) / 10 : null; }, line = d.querySelector('.details-edge')?.getBoundingClientRect();
    return { tab: d.querySelector('[role=tab][aria-selected=true]')?.textContent.trim().replace(/\W.*$/, ''), row: Math.round(d.querySelector('.tabs-row').getBoundingClientRect().height * 10) / 10, at: Math.round(body.scrollTop), room: body.scrollHeight - body.clientHeight, page: scrollY, close: top('button[aria-label="Close"]'), tabs: top('.tabs-row'), edge: line ? Math.round(line.bottom) : null, window: innerHeight };
  });
  const wheel = async (dy) => { const at = await ev(() => { const r = document.querySelector('.details-body').getBoundingClientRect(); return [r.x + r.width / 2, (r.y + innerHeight) / 2]; }); for (let i = 0; i < 6; i++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at[0], y: at[1], deltaX: 0, deltaY: dy }); await wait(60); } await wait(300); };
  const theme = (t) => ev((t) => (t === 'light' ? document.documentElement.setAttribute('data-theme', t) : document.documentElement.removeAttribute('data-theme')), t);
  const id = createHash('sha256').update(TXT).digest('hex');
  stub.pictures.set(`${session}/${id}`, { data: TXT.toString('base64'), media_type: 'text/plain' });
  // Eight turns, each with a file: Activity's Turns and the Library's list are longer than any of these windows.
  stub.rows = Array.from({ length: 16 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Message ${i + 1}`, inserted_at: `2026-11-15T09:${String(i * 3).padStart(2, '0')}:00Z`, ...(i % 2 === 0 && { attachments: [{ id, media_type: 'text/plain', byte_size: TXT.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: `file ${i / 2 + 1}.txt` }] }) }));
  const SHAPES = [[1040, 760], [1040, 500], [1040, 400], [1040, 300], [390, 760], [390, 400]];
  const live = async (w, h) => { await size(w, 760); await open(`${base}/`); await windowFocus(true); await until(() => ev(() => document.querySelectorAll('.bubble').length >= 16), 30000, 'the messages').catch(() => {}); if (w < 792) await press('button[aria-label="View conversation details"]'); await size(w, h); };
  try {
    for (const [w, h] of SHAPES) {
      const phone = w < 600;
      await live(w, h);
      const seen = {}, moved = {};
      for (const t of ['Activity', 'Library']) {
        await press('aside.details [role=tab]', t);
        seen[t] = await reach('aside.details');
        await wheel(-600); const before = await panel(); await wheel(600); const after = await panel(); await wheel(-600);
        moved[t] = { before, after };
      }
      precondition(`${w} x ${h}: the panel is open with its cards and files`, seen.Activity.n > 8 && seen.Library.n > 8, seen);
      check(`${w} x ${h}: everything in the panel is reached with the mouse, on Activity and on Library`, Object.values(seen).every((s) => s.out.length === 0), seen);
      check(`${w} x ${h}: the wheel takes Activity to its end; Close stays, the tabs stop under the head, the page stays and the edge's line goes to the window's foot`,
        [moved.Activity, moved.Library].every(({ before, after }) => before.row === 40 && after.row === 40 && before.at === 0 && Math.abs(after.at - after.room) <= 1 && after.close === before.close && after.tabs >= 60 && after.tabs <= before.tabs && after.page === 0 && (phone || after.edge === h)) && moved.Activity.after.tab === 'Activity' && moved.Library.after.tab === 'Library' && moved.Activity.after.at > 0 && (h >= 560 || moved.Library.after.at > 0), moved);
    }

    // From the middle of one tab to the other: each begins at its top, right under the tabs, which stay put.
    await live(1040, 400);
    const turns = [];
    for (const t of ['Library', 'Activity', 'Library']) {
      await wheel(600);
      const was = await panel(); await press('aside.details [role=tab]', t);
      turns.push({ to: t, was: was.at, stood: was.tabs, ...(await panel()), first: await ev(() => Math.round(document.querySelector('aside.details .tabpanel').getBoundingClientRect().top)), focus: await ev(() => document.activeElement?.getAttribute('role') === 'tab' && document.activeElement.getAttribute('aria-selected') === 'true') });
    }
    check('from the end of one tab the other opens at its top, right under the tabs, which stay where they were pressed and keep the focus', turns.every((p) => p.tab === p.to && p.was > 0 && p.first === p.tabs + 40 && p.tabs === p.stood && p.focus), turns);

    // By keyboard, low: down through the panel and up again. What stands on the ring is asked of the page, the fade too.
    const covered = () => ev(() => {
      const e = document.activeElement, host = e.closest('.slider-thumb, .tile') ?? e, o = getComputedStyle(host), out = parseFloat(o.outlineOffset) + parseFloat(o.outlineWidth) / 2, r = host.getBoundingClientRect(), row = document.querySelector('.tabs-row'), fade = document.querySelector('.tabs-fade');
      if (e.closest('.details-head, .tabs-row')) return null;
      const stuck = row.getBoundingClientRect().top <= 61; // at rest the fade lies over the first title, as captured
      if (stuck) fade.style.pointerEvents = 'auto';
      const points = [[r.left + r.width / 2, r.top - out], [r.left + r.width / 2, r.bottom + out], [r.left - out, r.top + r.height / 2], [r.right + out, r.top + r.height / 2], [r.left + 8, r.top - out], [r.right - 8, r.top - out]];
      const on = points.map(([x, y]) => document.elementFromPoint(x, y)).map((h) => (!h ? 'outside the window' : h.closest('.details-head, .tabs-row') ? h.closest('.tabs-fade') ? 'the fade' : h.closest('.tabs-row') ? 'the tabs' : 'the head' : null)).filter(Boolean);
      fade.style.pointerEvents = '';
      return on.length ? `${(e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 30)} at ${Math.round(r.top)}: ${on[0]}` : null;
    });
    const walk = async (back) => {
      const stops = [], under = []; let far = 0;
      for (let i = 0; i < 30; i++) {
        await tab(back); await settled();
        if (!(await ev(() => !!document.activeElement?.closest('.details-body')))) { if (stops.length) break; continue; }
        const s = await stop(); if (s) stops.push(s);
        const c = await covered(); if (c) under.push(c);
        far = Math.max(far, (await panel()).at);
      }
      return { stops, under, far };
    };
    const ends = async () => { await wheel(600); await ev(() => [...document.querySelectorAll('.details-body button, .details-body a, .details-body input')].at(-1).focus({ preventScroll: true })); };
    for (const [t, colour] of [['dark', BLUE], ['light', LIGHT_BLUE]]) {
      await live(1040, 400); await theme(t);
      await ev(() => document.querySelector('aside.details button[aria-label="Close"]').focus({ preventScroll: true }));
      const down = await walk(false); await ends(); const up = await walk(true);
      const bad = [down, up].flatMap((w) => wrong(w.stops, colour)), under = [...down.under, ...up.under];
      check(`${t}: Tab down through the panel in a window 400 high and Shift+Tab up again: every ring is whole, and nothing stands on one`, down.stops.length > 8 && up.stops.length > 8 && down.far > 0 && up.far > 0 && bad.length === 0 && under.length === 0, { down: down.stops.map((s) => s.name), up: up.stops.map((s) => s.name), under, bad });
    }
    await theme('dark');
    await ev(() => { const s = document.createElement('style'); s.id = '__no_padding'; s.textContent = '.details-body { scroll-padding: 0 0 4px !important; }'; document.head.append(s); });
    let bare;
    try { await ends(); bare = await walk(true); } finally { await ev(() => document.getElementById('__no_padding')?.remove()); }
    check("control: without the panel's scroll-padding the same way up has rings under the tabs", bare.stops.length > 8 && bare.under.length > 0, { under: bare.under, stops: bare.stops.map((s) => s.name) });

    // Out of the Voice window by keyboard: the panel scrolls to its last control, the Voice row goes out of sight and the
    // window closes. The focus stays where the person put it.
    await live(1040, 400);
    const voice = 'button[data-picker="voice-picker"]';
    await ev((s) => document.querySelector(s).focus(), voice); await wait(200);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await until(() => ev(() => !!document.querySelector('.voice-picker')?.contains(document.activeElement)), 5000, 'the focus in the Voice window').catch(() => {});
    const where = () => ev((s) => { const a = document.activeElement, r = a.getBoundingClientRect(), v = document.querySelector(s).getBoundingClientRect(), tabs = document.querySelector('.tabs-row').getBoundingClientRect().bottom; return { on: (a.getAttribute('aria-label') || a.textContent.trim()).slice(0, 30), window: !!document.querySelector('.voice-picker'), inWindow: !!a.closest('.voice-picker'), inPanel: !!a.closest('.details-body'), row: a.matches(s), seen: r.top >= tabs - 1 && r.bottom <= innerHeight + 1, rowGone: v.bottom <= tabs || v.top >= innerHeight }; }, voice);
    const opened = await where(), path = [];
    for (let i = 0; i < 35 && (await where()).inWindow; i++) { await tab(true); path.push((await where()).on); }
    await wait(600);
    const stood = await where();
    check('Voice opened by Enter in a window 400 high, Shift+Tab past Speed: its row goes out of sight and it closes, and the focus stays on the control the person came to, in view', opened.inWindow && path.length > 0 && stood.on === path.at(-1) && stood.inPanel && !stood.row && stood.seen && stood.rowGone && !stood.window, { opened, path, stood });

    // The bot's own page and what opens over the app.
    const places = [
      ["the bot's page", '.bot-page', () => press('aside.details button[aria-label="Bot settings"]')],
      ['the bot list and its foot', '.rail', async () => true],
      ['New Bot', '.overlay [role=dialog]', () => press('button[aria-label="New Bot"]')],
      ['Voice', '.voice-dialog', () => press('button[data-picker="voice-picker"]')],
      ["Voice's Language list", '.overlay [role=listbox]', async () => (await press('button[data-picker="voice-picker"]')) && press('.voice-dialog [role=combobox][aria-label="Language"]')],
      ['the avatar editor', '.overlay [role=dialog]', () => press('button[aria-label="Edit Bot avatar"]')],
      ['the account menu', '.overlay [role=menu]', () => press('button[aria-label^="Open account menu"]')],
      ["Support's menu", '.support-menu', async () => (await press('button[aria-label^="Open account menu"]')) && press('.overlay [role=menuitem]', 'Support')],
      ['Composer actions', '.overlay [role=menu]', () => press('button[aria-label="Composer actions"]')],
      ['Connect apps', '.overlay [role=dialog]', () => press('button[aria-label="Connect apps"]')],
      ['Settings', '.overlay [role=dialog]', async () => (await press('button[aria-label^="Open account menu"]')) && press('.overlay [role=menuitem]', 'Settings')],
    ];
    for (const [w, h] of [[1040, 400], [1040, 300]]) {
      const got = {};
      for (const [name, sel, way] of places) { await live(w, h); const came = await way(); got[name] = { came, ...(await reach(sel)) }; }
      const red = Object.entries(got).flatMap(([k, g]) => (!g.came ? [`${k}: not opened`] : !g.place ? [`${k}: not there`] : !g.n ? [`${k}: no control found in it`] : g.out.map((o) => `${k}: ${o}`)));
      check(`${w} x ${h}: everything in the bot's page, the bot list, New Bot, Voice, the avatar editor, the menus, Connect apps and Settings is reached with the mouse`, Object.keys(got).length === places.length && red.length === 0, { red, tried: Object.fromEntries(Object.entries(got).map(([k, g]) => [k, g.n])) });
    }

    // Control: an ordinary window, the captured panel.
    await size(1040, 760); await open(`${base}/gate/oracle-turn-1040`); await wait(300);
    const start = await panel(); await wheel(600); const still = await panel();
    check('control: at 1040 x 760 the captured panel fits, and the wheel moves nothing in it', start.room === 0 && JSON.stringify(still) === JSON.stringify(start), { start, still });
  } finally {
    await theme('dark');
    await ev(() => document.activeElement?.blur?.());
    await page.send('Emulation.clearDeviceMetricsOverride');
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 520, y: 380 });
    stub.rows = [];
  }
}
