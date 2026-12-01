// The browser tab's icon is BarkBot's own face (an image/svg+xml data URL, app/src/chat/tab-icon.ts),
// not the empty 'data:,', and gains a dot while another bot has a reply not yet read: the same count
// the tab title shows (tab-title.mjs). Two bots: the second's fleet goes working then idle while the
// first is open and the window has no focus; the icon is the dotted one. Opening the second (a DOM
// click, so the window still has no focus) gives the plain icon again. Control: before the flip, the
// icon is the plain one. Run on the picking-a-bot stand-in (behaviour.mjs); leaves focus on.
export async function tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const icon = () => ev(() => {
    const links = [...document.querySelectorAll('link[rel="icon"]')];
    const href = links.at(-1)?.getAttribute('href') ?? '';
    const comma = href.indexOf(',');
    const body = comma < 0 ? '' : decodeURIComponent(href.slice(comma + 1));
    return { count: links.length, svg: href.startsWith('data:image/svg+xml,') && body.includes('<svg'), dot: body.includes('<circle'), href: href.slice(0, 40) };
  });
  const plain = (i) => i.svg && !i.dot;
  const dotted = (i) => i.svg && i.dot;
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => plain(await icon()), 5000, 'the plain icon').catch(() => {});
  const before = await icon();
  precondition(`${first.name}'s page is open and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())), { header: (await live()).header });
  check(`control: ${first.name} open, nothing unread: the tab icon is an image/svg+xml data URL with no dot (not 'data:,')`, plain(before), before);
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => dotted(await icon()), 5000, 'the dotted icon').catch(() => {});
  const after = await icon();
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the tab icon gains its dot`, dotted(after), after);
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && plain(await icon()), 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, ...(await icon()) };
  check(`opening ${second.name} gives the plain tab icon again: the bot read no longer marks it`, opened.header === second.name && plain(opened), opened);
  await windowFocus(true);
}
