// What one state looks like, read inside the page: every visible element's box and look.
// The same function reads the oracle (capture.mjs) and ours (gate.mjs), so both sides are
// measured by one instrument. Conversation text is kept as a length; UI labels as text (O2).
// It runs in the page: no imports, no closures.
// `whole`: a selector; what is inside it is read also outside the window (Gate A's lists, decision 0014).
// Gate A passes its control selector. The oracle sweep keeps the same element indices as markPicked.
export function collect(whole, gateControls) {
  if (!document.body) throw new Error('cannot collect a page without a body');
  const KEYS = ['background-color', 'background-image', 'color', 'opacity', 'border-top-width', 'border-top-color', 'border-radius',
    'font-size', 'font-weight', 'line-height', 'letter-spacing', 'box-shadow', 'text-transform'];
  const DEF = { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', opacity: '1', 'border-top-width': '0px', 'border-radius': '0px', 'box-shadow': 'none', 'text-transform': 'none', 'letter-spacing': 'normal' };
  const els = [];
  const all = document.body.querySelectorAll('*');
  const index = new Map();
  // An element's opacity as drawn: its own times every ancestor's (CSS opacity multiplies down the
  // tree). Kept as `alpha` when under 1; a capture without it is at 1 (lib/box-cases.mjs).
  const alphas = new Map();
  const alphaOf = (el) => {
    if (!el) return 1;
    if (!alphas.has(el)) alphas.set(el, Number(getComputedStyle(el).opacity) * alphaOf(el.parentElement));
    return alphas.get(el);
  };
  const hidden = (el) => {
    if (alphaOf(el) === 0) return true;
    for (let p = el; p; p = p.parentElement) if (getComputedStyle(p).visibility === 'hidden') return true;
    return false;
  };
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if ((r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) && !(whole && el.closest(whole))) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    // The inert chat's transparent composer must not take the viewer's control names.
    if (gateControls && el.matches(gateControls) && !el.closest('[role=article]') && el.closest('[inert]') && hidden(el)) continue;
    const style = {};
    for (const k of KEYS) { const v = cs.getPropertyValue(k); if (v && v !== DEF[k]) style[k] = v.length > 160 ? v.slice(0, 160) : v; }
    if (style['border-top-width'] === undefined) delete style['border-top-color'];
    const inBubble = !!el.closest('[role=article][data-role]');
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    const ctl = el.matches('button,[role=button],[role=tab],[role=combobox],h1,h2,h3,h4,label,time,[role=heading]');
    const sectionTitle = !inBubble && own && own.length <= 40 && !own.includes('\n');
    const e = {
      i: els.length, tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || undefined,
      label: el.getAttribute('aria-label')?.slice(0, 80) || undefined, dataRole: el.getAttribute('data-role') || undefined,
      // What a press opens (aria-haspopup): 1.2.3's Voice picker is a button that opens a dialog, named by its row.
      popup: el.getAttribute('aria-haspopup') || undefined,
      box: [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10),
      parent: undefined, style,
      text: (sectionTitle || (ctl && !inBubble && own.length <= 40)) && own ? own : undefined,
      textLength: own && !(sectionTitle || (ctl && !inBubble)) ? own.length : undefined,
    };
    if (el.tagName.toLowerCase() === 'svg') e.icon = true;
    // Placeholder words of ours, standing in for text the oracle's capture keeps only as a length
    // (lib/controls.mjs textOf). The attribute is BarkBot's own; the oracle's page has none.
    if (el.hasAttribute('data-barkbot-placeholder')) e.placeholder = true;
    // A positioned overlay (sticky, fixed or absolute) can have content pass under it, which is no
    // ancestor of it (lib/box-cases.mjs).
    if (cs.position === 'sticky' || cs.position === 'fixed' || cs.position === 'absolute') e.position = cs.position;
    // A scroller (overflow auto or scroll on an axis: 'x', 'y' or 'xy'): content can move under a
    // positioned box that does not scroll with it (task-203972e3d5c7cd05; no rule reads it yet).
    const sx = cs.overflowX === 'auto' || cs.overflowX === 'scroll', sy = cs.overflowY === 'auto' || cs.overflowY === 'scroll';
    if (sx || sy) e.scroll = (sx ? 'x' : '') + (sy ? 'y' : '');
    const alpha = alphaOf(el);
    if (alpha < 1) e.alpha = Math.round(alpha * 10000) / 10000;
    index.set(el, e.i);
    let p = el.parentElement;
    while (p && !index.has(p)) p = p.parentElement;
    if (p) e.parent = index.get(p);
    els.push(e);
  }
  // The page's own background (body, else html), which no element above carries: what a box with
  // no painted ancestor is laid over (lib/box-cases.mjs). Captures from before it have none.
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const page = bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' ? bodyBg : getComputedStyle(document.documentElement).backgroundColor;
  return { viewport: [innerWidth, innerHeight, devicePixelRatio], page, elements: els };
}
