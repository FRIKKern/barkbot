// BarkBot's tab icon (app/src/chat/tab-icon.ts): on a bot's page the icon link holds an SVG data
// URL, not the empty 'data:,'. Two bots: the second's fleet goes working then idle while the first
// is open and the window has no focus, and the icon gains its dot (the tab title's count). Opening
// the second (a DOM click, so the window still has no focus) puts the plain icon back. Control:
// before the flip, the icon is the plain one. Run on the picking-a-bot stand-in (behaviour.mjs) after
// tabTitle; leaves focus on.
export async function tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const icon = () => ev(() => { const l = document.querySelectorAll('link[rel="icon"]'); return { n: l.length, href: l[0]?.getAttribute('href') ?? null }; });
  const svg = (h) => typeof h === 'string' && h.startsWith('data:image/svg+xml,') && decodeURIComponent(h).includes('<svg');
  const dotted = (h) => svg(h) && decodeURIComponent(h).includes('<circle');
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => (await ev(() => document.title)) === `${first.name} · BarkBot`, 5000, 'the plain title').catch(() => {});
  const before = await icon();
  precondition(`${first.name}'s page is open with nothing unread and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())) && (await ev(() => document.title)) === `${first.name} · BarkBot`, { header: (await live()).header });
  check(`on ${first.name}'s page the tab icon is one image/svg+xml data URL, not 'data:,', and has no dot`, before.n === 1 && before.href !== 'data:,' && svg(before.href) && !dotted(before.href), before);
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => dotted((await icon()).href), 5000, 'the dotted icon').catch(() => {});
  const unread = { ...(await icon()), title: await ev(() => document.title) };
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the tab icon is the dotted one, beside '(1) ${first.name} · BarkBot'`, unread.n === 1 && dotted(unread.href) && unread.title === `(1) ${first.name} · BarkBot`, unread);
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && !dotted((await icon()).href), 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, ...(await icon()) };
  check(`opening ${second.name} gives the plain tab icon again: the reply read takes the dot away`, opened.header === second.name && opened.n === 1 && svg(opened.href) && !dotted(opened.href) && opened.href === before.href, opened);
  await windowFocus(true);
}
