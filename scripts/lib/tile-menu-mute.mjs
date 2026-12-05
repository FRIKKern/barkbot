// A bot's desktop alerts from its tile menu (app/src/components/TileMenu.tsx, chat/mute.ts, Rail.tsx).
// Muting lived only in the Activity tab's switch, and the rail never showed which bots were muted.
// Now the menu has Turn off desktop alerts (Turn on desktop alerts while they are off), and a muted
// bot's tile shows a mark (.rail-muted) and ends its label ', Alerts off'. Read on the live page with
// `first` open and `second` on the rail, both { name, id }. Control: `first`'s tile stays unmarked,
// and Turn on takes the mark and the label away. barkbot.mutedBots is cleared before and after.
const TILES = '.rail-main .rail-tile, .rail-list .rail-tile';
const KEY = 'barkbot.mutedBots';

export async function tileMenuMute({ check, precondition, ev, open, base, until, wait, page, key, first, second }) {
  const look = () => ev(([sel, k]) => {
    const tile = (n) => [...document.querySelectorAll(sel)].find((t) => t.getAttribute('aria-label').split(', ')[0] === n);
    const of = (n) => { const t = tile(n); return t ? { label: t.getAttribute('aria-label'), mark: !!t.querySelector('.rail-muted') } : null; };
    const menu = document.querySelector('[role=menu]');
    const f = document.activeElement;
    return {
      header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
      menus: document.querySelectorAll('[role=menu]').length,
      rows: menu ? [...menu.querySelectorAll('[role=menuitem]')].map((r) => r.textContent.trim()) : [],
      on: f?.getAttribute('role') === 'menuitem' ? f.textContent.trim() : null,
      kept: localStorage.getItem(k),
      ...Object.fromEntries(['a', 'b'].map((k, i) => [k, of(i ? window.__second : window.__first)])),
    };
  }, [TILES, KEY]);
  const tileAt = (n) => ev(([sel, n]) => {
    const t = [...document.querySelectorAll(sel)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    if (!t) return null;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, [TILES, n]);
  const right = async (at) => {
    if (!at) return;
    const m = { x: at[0], y: at[1], button: 'right', clickCount: 1 };
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...m });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...m });
  };
  const load = async () => {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await ev(() => document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null)) === first.name && !!(await tileAt(second.name)), 15000, `${first.name}'s page`).catch(() => {});
    await ev(([a, b]) => { window.__first = a; window.__second = b; }, [first.name, second.name]);
    await wait(300);
  };
  // Right-click the second bot's tile, Down three times from Open to the alerts row, read it, Enter.
  const pick = async () => {
    await right(await tileAt(second.name));
    await until(async () => (await look()).menus === 1, 3000, 'the tile menu').catch(() => {});
    for (let n = 0; n < 3; n++) await key('ArrowDown');
    await wait(100);
    const at = await look();
    await key('Enter');
    await wait(300);
    return at;
  };
  const ids = (l) => { try { return JSON.parse(l.kept ?? '[]'); } catch { return null; } };

  await open(`${base}/?bot=${first.id}`);
  await ev((k) => localStorage.removeItem(k), KEY);
  try {
    await load();
    const start = await look();
    precondition(`${first.name}'s page is open with ${second.name}'s tile, no bot muted and no mark`,
      start.header === first.name && !!start.a && !!start.b && !start.a.mark && !start.b.mark && !start.b.label.endsWith(', Alerts off') && start.menus === 0, start);

    // Turn off desktop alerts.
    const at = await pick();
    const muted = await look();
    check(`${second.name}'s tile menu has Turn off desktop alerts (Down three from Open), and Enter keeps ${second.name}'s id in ${KEY}, ends the tile's label ', Alerts off' and shows its mark; control: ${first.name}'s tile has no mark`,
      at.on === 'Turn off desktop alerts' && at.rows.includes('Turn off desktop alerts') && muted.menus === 0 && !!ids(muted)?.includes(second.id) && !ids(muted)?.includes(first.id)
        && muted.b?.label.startsWith(second.name) && muted.b.label.endsWith(', Alerts off') && muted.b.mark && !muted.a?.mark && !muted.a?.label.endsWith(', Alerts off'), { at, muted });

    // A reload keeps it.
    await load();
    const kept = await look();
    check(`after a reload ${second.name}'s tile still ends ', Alerts off' with its mark, and ${first.name}'s has none`,
      !!ids(kept)?.includes(second.id) && !!kept.b?.label.endsWith(', Alerts off') && kept.b.mark && !kept.a?.mark, kept);

    // Turn on desktop alerts takes it away.
    const back = await pick();
    const on = await look();
    check(`the menu then reads Turn on desktop alerts, and Enter takes ${second.name}'s id out of ${KEY}, the mark and ', Alerts off' away`,
      back.on === 'Turn on desktop alerts' && on.menus === 0 && ids(on) !== null && !ids(on).includes(second.id) && !!on.b && !on.b.mark && !on.b.label.endsWith(', Alerts off'), { back, on });
  } finally {
    await ev((k) => localStorage.removeItem(k), KEY);
  }
}
