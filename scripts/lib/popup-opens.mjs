// A control that says it opens something (aria-haspopup) must open it: once clicked, an element
// with the role it names shows (true and "menu" name a menu), one that was not there before the
// click (task-b4c296c9fce46e06: Support and More said menu and opened nothing, so a screen reader
// announced a menu that never came).
// Where it looks (task-f53de46036d37cdf): the live page (the oracle scene /gate/oracle-turn-1040,
// the real Shell) and every layer the overlay registry can show, each opened as a person opens it
// (scripts/lib/overlay-routes.mjs reads the ways in from the registry). A layer that has no way in,
// or whose trigger is not on the page, fails: it is never skipped. A layer whose way in is a key
// (Keyboard shortcuts: Command+/) gets the key pressed as macOS sends it (shortcut-sheet.mjs), and a
// control: the same key with no modifier, typed in Prompt, opens nothing.
// What counts as opened: a new element with the named role that is visible and belongs to the
// control: the control's aria-controls names it (or a box around it), or it sits within NEAR px of
// the control. Each wait is for the thing itself (the layer shown, the element shown), not a timer.
import { overlayRoutes } from './overlay-routes.mjs';

const NEAR = 32; // px between the control's box and the popup's: a popup opens at its control
const SHOWN_MS = 5000; // a layer or popup that is not up in this long is not coming
const CODES = { '/': ['Slash', 191], '?': ['Slash', 191], ',': ['Comma', 188] }; // a key's place, for CDP

export async function popupOpens({ check, precondition, ev, open, base, click, key, wait, until, page }) {
  const t0 = Date.now();
  const { routes, unrouted } = await overlayRoutes();
  precondition('the overlay registry (app/src/components/overlays/index.tsx) lists layers', routes.length + unrouted.length > 0, { routes, unrouted });
  check('every layer in the overlay registry has a way in from the live page (a trigger, a picker, a data-picker button, a row that goes to it, a page tab, or a key)', unrouted.length === 0, { unrouted });

  let loads = 0, loadMs = 0;
  const fresh = async () => {
    const t = Date.now();
    loads++;
    await open(`${base}/gate/oracle-turn-1040`);
    // !! inside the page: a DOM node cannot come back by value, so returning one throws every poll.
    await until(() => ev(() => !!document.querySelector('button[aria-label^="Open account menu"]')), 15000, 'the oracle scene').catch(() => {});
    loadMs += Date.now() - t;
  };
  // The centre of the first visible element matching sel whose name is key (null: any), scrolled into view.
  const centre = (sel, key) => ev(([s, k]) => {
    const name = (e) => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40);
    const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const e = [...document.querySelectorAll(s)].find((x) => shown(x) && (k === null || name(x) === k || name(x).startsWith(`${k}, `)));
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [sel, key]);
  // .overlay is display: contents (no box of its own): it is up when something in it shows.
  const layerUp = (name) => ev((n) => [...document.querySelectorAll(`.overlay[data-overlay="${n}"] > *`)].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })), name);
  const tabCurrent = (sel, key) => ev(([s, k]) => [...document.querySelectorAll(s)].some((e) => e.textContent.trim() === k && e.getAttribute('aria-current') === 'page'), [sel, key]);
  // A key as macOS sends it: Command held, the key down with no text; with no Command, typed (text).
  const send = (type, k, modifiers) => page.send('Input.dispatchKeyEvent', { type, modifiers, ...k });
  const press = async (s) => {
    const [code, vk] = CODES[s.key] ?? ['', 0];
    const k = { key: s.key, code, windowsVirtualKeyCode: vk };
    const mods = (s.meta ? 4 : 0) | (s.shift ? 8 : 0);
    if (s.meta) {
      await send('rawKeyDown', { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 }, 4);
      await send('rawKeyDown', k, mods);
    } else await send('keyDown', { ...k, text: s.key }, mods);
    await send('keyUp', k, mods);
    if (s.meta) await send('keyUp', { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 }, 0);
    await wait(60);
  };
  // One step of a route: press, then wait for what it opens. 'ok', 'missing' (not on the page) or 'not shown'.
  const step = async (s) => {
    if (s.press === 'key') {
      // From the page, not a text field, when the handler asks for that (a ? typed in Prompt stays there).
      if (s.outsideText) await ev(() => document.activeElement?.blur());
      await press(s);
    } else {
      const at = await centre(s.press, s.name);
      if (!at) return 'missing';
      await click(...at);
    }
    const done = s.current ? () => tabCurrent(s.press, s.name) : () => layerUp(s.opens);
    return (await until(done, SHOWN_MS, s.opens ?? s.name).then(() => true, () => false)) ? 'ok' : 'not shown';
  };
  // Back to the bare page: Escape closes the open layer (overlays/index.tsx); a fresh load only
  // when it does not (a page load is the slow part of this rule: one per layer took 4 min).
  const anyUp = () => ev(() => [...document.querySelectorAll('.overlay > *')].some((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
  let loaded = false;
  const bare = async () => {
    // Twice at most: the first Escape on the Language list leaves the Voice window it is in.
    for (let i = 0; i < 2 && loaded && await anyUp(); i++) { await key('Escape'); await until(async () => !(await anyUp()), i ? 2000 : 400, 'the layer to close').catch(() => {}); }
    if (!loaded || await anyUp()) { await fresh(); loaded = true; }
  };
  const reach = async (r) => {
    await bare();
    for (const s of r?.steps ?? []) {
      const why = await step(s);
      if (why !== 'ok') return { ok: false, at: `${s.press}${s.name ? ` "${s.name}"` : ''}`, why };
    }
    return { ok: true };
  };
  const scope = (r) => (r ? `.overlay[data-overlay="${r.layer}"] ` : '');
  // The visible aria-haspopup controls in a layer (or on the page outside every layer, for null).
  const found = (r) => ev(([sc, page]) => {
    const name = (e) => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40);
    return [...document.querySelectorAll(`${sc}[aria-haspopup]:not([aria-haspopup=false])`)]
      .filter((e) => (page ? !e.closest('.overlay') : true) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .map((e) => ({ name: name(e), popup: e.getAttribute('aria-haspopup') }));
  }, [scope(r), !r]);

  // Control for each key way in: the same key, no modifier, typed while Prompt has the focus, opens
  // nothing and goes into Prompt (a rule that pressed nothing, or any key, would pass without it).
  const prompt = () => ev(() => document.querySelector('.prompt')?.innerText ?? null);
  const emptyPrompt = () => ev(() => { const p = document.querySelector('.prompt'); p?.replaceChildren(); p?.dispatchEvent(new InputEvent('input', { bubbles: true })); });
  for (const r of routes) {
    const s = r.steps[0];
    if (s.press !== 'key') continue;
    await bare();
    await emptyPrompt();
    const focused = await ev(() => { const p = document.querySelector('.prompt'); p?.focus(); return !!p && document.activeElement === p; });
    await press({ key: s.key });
    await wait(300);
    const got = { focused, opened: await layerUp(s.opens), prompt: await prompt() };
    check(`control: ${s.key} with no modifier, typed in Prompt, opens no ${r.overlay} and goes into Prompt`, focused && !got.opened && got.prompt?.trim() === s.key, got);
    await emptyPrompt();
  }

  const seen = [];
  for (const r of [null, ...routes]) {
    const got = await reach(r);
    if (r) check(`${r.overlay} opens from the live page as a person opens it (${r.steps.map((s) => s.name ?? s.press).join(' > ')})`, got.ok, { overlay: r.overlay, ...got });
    if (!got.ok) continue;
    for (const c of await found(r)) if (!seen.some((s) => s.r === r && s.name === c.name)) seen.push({ r, ...c });
  }
  precondition('the live page and its layers hold at least one aria-haspopup control', seen.length > 0, seen.map((s) => s.name));

  for (const c of seen) {
    const role = c.popup === 'true' ? 'menu' : c.popup;
    const where = c.r ? ` (in ${c.r.overlay})` : '';
    const got = await reach(c.r);
    if (!got.ok) { check(`${c.name}${where}: its layer opens again`, false, got); continue; }
    // Mark the control, and what has the role before the click, so a menu the control sits in does not count.
    await ev(([sc, page, k, r]) => {
      const name = (e) => e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40);
      document.querySelectorAll('[data-before-click], [data-popup-control]').forEach((e) => { e.removeAttribute('data-before-click'); e.removeAttribute('data-popup-control'); });
      document.querySelectorAll(`[role=${r}]`).forEach((e) => e.setAttribute('data-before-click', ''));
      [...document.querySelectorAll(`${sc}[aria-haspopup]`)].find((e) => (page ? !e.closest('.overlay') : true) && (name(e) === k || name(e).startsWith(`${k}, `)))?.setAttribute('data-popup-control', '');
    }, [scope(c.r), !c.r, c.name, role]);
    // In a layer that shows the control's own popup already (language-picker is the Voice window with its list
    // open), a press closes it. So start from closed: press once, see it gone, and only then ask the question.
    const expanded = () => ev(() => document.querySelector('[data-popup-control]')?.getAttribute('aria-expanded') === 'true');
    let shut = null;
    if (await expanded()) {
      const first = await centre('[data-popup-control]', null);
      if (first) await click(...first);
      shut = await until(async () => !(await expanded()), SHOWN_MS, `${c.name}'s open popup to close`).then(() => true, () => false);
      await ev((r) => {
        document.querySelectorAll('[data-before-click]').forEach((e) => e.removeAttribute('data-before-click'));
        document.querySelectorAll(`[role=${r}]`).forEach((e) => e.setAttribute('data-before-click', ''));
      }, role);
    }
    const at = await centre('[data-popup-control]', null);
    if (at) await click(...at);
    // New, visible, and the control's: named by its aria-controls, or within NEAR px of it.
    const owned = () => ev(([r, near]) => {
      const ctl = document.querySelector('[data-popup-control]');
      if (!ctl) return [];
      const ids = (ctl.getAttribute('aria-controls') ?? '').split(/\s+/).filter(Boolean);
      const a = ctl.getBoundingClientRect();
      return [...document.querySelectorAll(`[role=${r}]:not([data-before-click])`)]
        .filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map((e) => {
          const b = e.getBoundingClientRect();
          const gap = Math.round(Math.hypot(Math.max(0, a.left - b.right, b.left - a.right), Math.max(0, a.top - b.bottom, b.top - a.bottom)));
          const named = ids.some((id) => e.id === id || !!e.closest(`[id="${CSS.escape(id)}"]`));
          return { gap, named, mine: named || gap <= near };
        });
    }, [role, NEAR]);
    let shown = [];
    if (at) await until(async () => (shown = await owned()).some((x) => x.mine), SHOWN_MS, `a role=${role} from ${c.name}`).catch(() => {});
    check(`${c.name}${where} says aria-haspopup="${c.popup}"; once clicked, a new visible role=${role} shows that is its own (aria-controls, or within ${NEAR} px; control: none before the click)`, !!at && shut !== false && shown.some((x) => x.mine), { name: c.name, layer: c.r?.overlay ?? 'page', pressed: !!at, ...(shut !== null && { openAtFirst: true, closedByAPress: shut }), shown });
  }
  console.log(`  · ${routes.length} layers from the registry, ${seen.length} aria-haspopup control(s), ${((Date.now() - t0) / 1000).toFixed(1)} s (${loads} page loads, ${(loadMs / 1000).toFixed(1)} s of them)`);
}
