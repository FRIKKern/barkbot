// The browser tab's icon is BarkBot's own (an SVG data URL, chat/tab-icon.ts), and gains a dot while
// another bot has a reply not yet read (the count the tab title shows, routes/index.tsx). Two bots:
// the second's fleet goes working then idle while the first is open and the window has no focus; the
// icon turns dotted. Opening the second (a DOM click, so the window still has no focus) puts the plain
// icon back. Control: before the flip, the icon is the plain one. Run on the picking-a-bot stand-in
// (behaviour.mjs) after tab-title.mjs, from a fresh load; leaves focus on.
export async function tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const icon = () => ev(() => {
    const links = [...document.querySelectorAll('link[rel="icon"]')];
    const href = links[0]?.getAttribute('href') ?? '';
    let svg = '';
    try { svg = decodeURIComponent(href.slice(href.indexOf(',') + 1)); } catch {}
    return { count: links.length, href, svg: href.startsWith('data:image/svg+xml,'), dot: svg.includes('<circle') };
  });
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => (await ev(() => document.title)) === `${first.name} · BarkBot`, 5000, 'the plain title').catch(() => {});
  precondition(`${first.name}'s page is open, nothing unread and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())) && (await ev(() => document.title)) === `${first.name} · BarkBot`, { header: (await live()).header });
  const plain = await icon();
  check(`on ${first.name}'s page the tab has one icon, an image/svg+xml data URL (not data:,), with no dot`, plain.count === 1 && plain.svg && !plain.dot, plain);
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => (await icon()).dot, 5000, 'the dotted icon').catch(() => {});
  const dotted = await icon();
  const title = await ev(() => document.title);
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the icon is the dotted one, beside the title's (1)`, dotted.count === 1 && dotted.svg && dotted.dot && dotted.href !== plain.href && title === `(1) ${first.name} · BarkBot`, { dotted, title });
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && !(await icon()).dot, 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, icon: await icon() };
  check(`opening ${second.name} gives the plain icon again: the bot read no longer marks the tab`, opened.header === second.name && opened.icon.href === plain.href && !opened.icon.dot, opened);
  await windowFocus(true);
}
