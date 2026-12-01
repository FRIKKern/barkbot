// The browser tab shows BarkBot's own icon (an image/svg+xml data URL, not the empty 'data:,'), and
// the icon gains a dot while another bot has a reply not yet read (app/src/chat/tab-icon.ts, set in
// app/src/routes/index.tsx beside the tab title). Two bots: the second's fleet goes working then idle
// while the first is open and the window has no focus; opening the second (a DOM click, so the window
// still has no focus) gives the plain icon again. Control: before the flip, the icon is the plain one.
// Run on the picking-a-bot stand-in (behaviour.mjs); leaves focus on.
export async function tabIcon({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const icon = () => ev(() => [...document.querySelectorAll('link[rel=icon]')].map((l) => l.getAttribute('href')));
  const one = (hrefs) => (hrefs.length === 1 ? hrefs[0] : null);
  const svg = (h) => typeof h === 'string' && h.startsWith('data:image/svg+xml,') && h.includes('<rect');
  const dotted = (h) => svg(h) && h.includes('<circle');
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => (await ev(() => document.title)) === `${first.name} · BarkBot`, 5000, 'the plain title').catch(() => {});
  const before = await icon();
  precondition(`${first.name}'s page is open and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())), { header: (await live()).header });
  check(`control: ${first.name} open, nothing unread: the tab icon is one image/svg+xml data URL, not 'data:,', with no dot`, svg(one(before)) && !dotted(one(before)), { before });
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => dotted(one(await icon())), 5000, 'the dotted icon').catch(() => {});
  const marked = await icon();
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the tab icon is the dotted one`, dotted(one(marked)), { marked });
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && !dotted(one(await icon())), 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, icon: await icon() };
  check(`opening ${second.name} gives the plain icon again, the same as before the flip`, opened.header === second.name && one(opened.icon) === one(before) && svg(one(opened.icon)), opened);
  await windowFocus(true);
}
