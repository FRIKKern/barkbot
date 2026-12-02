// The details panel's open or closed choice holds across bot picks for the page's life (Shell.tsx
// keptPanel): a pick remounts the Shell, and it used to spring the panel open again each time.
// Read on the live page with two bots, `first` (Ada) and `second` (Bea), by name and id.
// Control: a reload starts from the scene's value, the panel open.
export async function panelKept({ check, precondition, ev, open, reload, base, until, wait, key, click, first, second }) {
  const look = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    expanded: document.querySelector('button[aria-label="View conversation details"]')?.getAttribute('aria-expanded') ?? null,
    panel: document.querySelector('.app')?.getAttribute('data-panel') ?? null,
  }));
  const isOpen = (l) => l.expanded === 'true' && l.panel === 'open';
  const isShut = (l) => l.expanded === 'false' && l.panel === 'closed';
  const settle = async (want, what) => { await until(async () => want(await look()), 10000, what).catch(() => {}); await wait(300); return look(); };
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (bot) => { const at = await tileOf(bot.name); if (at) await click(...at); return settle((l) => l.bot === bot.id && l.header === bot.name, `${bot.name}'s page`); };
  const pill = () => ev(() => document.querySelector('button[aria-label="View conversation details"]')?.click());

  await open(`${base}/?bot=${first.id}`);
  const start = await settle((l) => l.header === first.name && isOpen(l), `${first.name}'s page`);
  precondition(`${first.name}'s live page is up with the details panel open`, start.header === first.name && isOpen(start), start);

  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Escape');
  const shut = await settle(isShut, 'the panel to close');
  const onSecond = await pick(second);
  check(`on ${first.name}'s page Escape closes the panel; picking ${second.name} shows her page with the panel closed and the pill not expanded`,
    isShut(shut) && onSecond.header === second.name && onSecond.bot === second.id && isShut(onSecond), { shut, onSecond });

  await pill();
  const opened = await settle(isOpen, 'the panel to open');
  const onFirst = await pick(first);
  check(`opening it on ${second.name}'s page and picking ${first.name} shows the panel open`,
    isOpen(opened) && onFirst.header === first.name && onFirst.bot === first.id && isOpen(onFirst), { opened, onFirst });

  await pill();
  const closed = await settle(isShut, 'the panel to close');
  await reload();
  const fresh = await settle((l) => l.header === first.name && isOpen(l), 'the reloaded page');
  check('control: closed and then reloaded, the page starts with the panel open',
    isShut(closed) && fresh.header === first.name && isOpen(fresh), { closed, fresh });
}
