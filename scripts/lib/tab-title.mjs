// The browser tab names the open bot, and counts the other bots with a reply not yet read (the rail's
// unread dots): '(1) Ada · BarkBot' (app/src/routes/index.tsx). Two bots: the second's fleet goes
// working then idle while the first is open and the window has no focus. Opening the second (a DOM
// click, so the window still has no focus) gives '<second> · BarkBot'. Control: before the flip,
// the title has no count. Run on the picking-a-bot stand-in (behaviour.mjs); leaves focus on.
export async function tabTitle({ check, precondition, ev, open, base, until, wait, windowFocus, flip, live, first, second }) {
  const title = () => ev(() => document.title);
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await windowFocus(false);
  await until(async () => (await title()) === `${first.name} · BarkBot`, 5000, 'the plain title').catch(() => {});
  const before = await title();
  precondition(`${first.name}'s page is open and the window has no focus`, (await live()).header === first.name && !(await ev(() => document.hasFocus())), { header: (await live()).header });
  check(`control: ${first.name} open, nothing unread: the tab reads '${first.name} · BarkBot'`, before === `${first.name} · BarkBot`, { before });
  flip(second.session, 'working'); await wait(500);
  flip(second.session, 'idle');
  await until(async () => (await title()) === `(1) ${first.name} · BarkBot`, 5000, 'the counted title').catch(() => {});
  const counted = await title();
  check(`${second.name}'s fleet goes working then idle while ${first.name} is open: the tab reads '(1) ${first.name} · BarkBot'`, counted === `(1) ${first.name} · BarkBot`, { counted });
  await ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.click(), second.name);
  await until(async () => (await live()).header === second.name && (await title()) === `${second.name} · BarkBot`, 10000, `${second.name}'s page`).catch(() => {});
  await wait(300);
  const opened = { header: (await live()).header, title: await title(), focus: await ev(() => document.hasFocus()) };
  check(`opening ${second.name} gives '${second.name} · BarkBot': the bot read is no longer counted`, opened.header === second.name && opened.title === `${second.name} · BarkBot`, opened);
  await windowFocus(true);
}
