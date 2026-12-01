// The tab icon is BarkBot's own face (an image/svg+xml data URL, not the empty 'data:,'), and gains
// a dot while another bot has a reply not yet read: the count the tab title shows (index.tsx,
// chat/tab-icon.ts). The second bot's fleet goes working then idle while the first is open and the
// window has no focus; opening the second (a DOM click, focus still off) puts the plain icon back.
// Run on the picking-a-bot stand-in, after tabTitle (behaviour.mjs); leaves focus on.
export async function tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const icon = () => ev(() => {
    const href = document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? '';
    let svg = '';
    try { svg = decodeURIComponent(href.slice(href.indexOf(',') + 1)); } catch {}
    return { href, svg: href.startsWith('data:image/svg+xml,') && svg.includes('<svg'), dot: svg.includes('<circle') };
  });
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => !(await icon()).dot, 5000, 'the plain icon').catch(() => {});
  const plain = await icon();
  precondition(`${first.name}'s page is open and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())), { header: (await live()).header });
  check(`${first.name} open, nothing unread: the tab icon is an image/svg+xml data URL with no dot, not 'data:,'`, plain.svg && !plain.dot && plain.href !== 'data:,', plain);
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => (await icon()).dot, 5000, 'the dotted icon').catch(() => {});
  const dotted = await icon();
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the tab icon has its dot`, dotted.svg && dotted.dot && dotted.href !== plain.href, { dotted, title: await ev(() => document.title) });
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && !(await icon()).dot, 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, ...(await icon()) };
  check(`opening ${second.name} gives the plain icon again`, opened.header === second.name && opened.svg && !opened.dot && opened.href === plain.href, opened);
  await windowFocus(true);
}
