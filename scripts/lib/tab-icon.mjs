// The browser tab's icon is BarkBot's own (app/src/chat/tab-icon.ts), an SVG data URL, where it was
// an empty 'data:,' before, and it carries a dot while other bots have a reply not yet read (the
// count the tab title shows, tab-title.mjs). Two bots: the second's fleet goes working then idle
// while the first is open and the window has no focus: the dotted icon. Opening the second (a DOM
// click, so the window still has no focus) puts the plain icon back. Control: before the flip, the
// icon is the plain one. Run on the picking-a-bot stand-in (behaviour.mjs); leaves focus on.
export async function tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const icon = () => ev(() => {
    const links = [...document.querySelectorAll('link[rel~="icon"]')];
    return { links: links.length, href: links[0]?.getAttribute('href') ?? null, title: document.title };
  });
  const svg = (i) => i.links === 1 && typeof i.href === 'string' && i.href.startsWith('data:image/svg+xml,');
  const dotted = (i) => svg(i) && decodeURIComponent(i.href).includes('<circle');
  const plain = (i) => svg(i) && !dotted(i);
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => { const i = await icon(); return plain(i) && i.title === `${first.name} · BarkBot`; }, 5000, 'the plain icon').catch(() => {});
  const before = await icon();
  precondition(`${first.name}'s page is open and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())), { header: (await live()).header });
  check(`on ${first.name}'s page with nothing unread (title '${first.name} · BarkBot') the tab icon is one image/svg+xml data URL, not data:, and has no dot`, plain(before) && before.title === `${first.name} · BarkBot`, before);
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => dotted(await icon()), 5000, 'the dotted icon').catch(() => {});
  const marked = await icon();
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the tab icon is the dotted one, beside the title's (1)`, dotted(marked) && marked.title === `(1) ${first.name} · BarkBot`, marked);
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && plain(await icon()), 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, ...(await icon()) };
  check(`opening ${second.name} gives the plain tab icon again: the bot read no longer marks it`, opened.header === second.name && plain(opened), opened);
  await windowFocus(true);
}
