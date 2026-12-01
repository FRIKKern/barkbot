// Connect apps' category row is one Tab stop, the pressed category; Right and Left move to the next
// and previous category and press it, Home and End go to All and the last one. A key that is not one
// of those changes no category (control). The page is the oracle scene /gate/oracle-connect-apps.
export async function connectCats({ check, precondition, ev, open, base, until, key, windowFocus }) {
  const look = () => ev(() => {
    const view = document.querySelector('.connect-apps');
    const cats = [...(view?.querySelectorAll('.ca-cats button[aria-pressed]') ?? [])];
    return {
      pressed: cats.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim()),
      stops: cats.filter((b) => b.tabIndex >= 0).map((b) => b.textContent.trim()),
      focused: document.activeElement?.closest?.('.ca-cats') ? document.activeElement.textContent.trim() : null,
      apps: [...(view?.querySelectorAll('.ca-sections .ca-app .ca-name > span:first-child') ?? [])].map((n) => n.textContent.trim()),
    };
  });
  const settle = (ok, what) => until(async () => ok(await look()), 3000, what).catch(() => {});
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const mac = ['Messages', 'Notes', 'Reminders', 'Calendar', 'Location', 'Contacts'];

  await open(`${base}/gate/oracle-connect-apps`); await windowFocus(true);
  await settle((l) => l.apps.length > 0, 'the Connect apps scene');
  await ev(() => [...document.querySelectorAll('.connect-apps .ca-cats button')].find((b) => b.textContent.trim() === 'All')?.focus());
  const start = await look();
  precondition('the focus is on All, pressed', same(start.pressed, ['All']) && start.focused === 'All', start);
  check('the category row is one Tab stop: only the pressed category, All', same(start.stops, ['All']), start);

  await key('ArrowDown');
  const down = await look();
  check('control: Down changes no category and keeps the focus on All', same(down.pressed, ['All']) && down.focused === 'All' && same(down.apps, start.apps), down);

  await key('ArrowRight');
  await settle((l) => same(l.pressed, ['Mac']), 'Mac pressed');
  const right = await look();
  check('Right presses and focuses Mac, only This Mac\'s apps show, and Mac is the one Tab stop', right.focused === 'Mac' && same(right.apps, mac) && same(right.stops, ['Mac']), right);

  await key('End');
  await settle((l) => same(l.pressed, ['Developer tools']), 'Developer tools pressed');
  const end = await look();
  check('End presses and focuses Developer tools', end.focused === 'Developer tools' && same(end.pressed, ['Developer tools']), end);

  await key('ArrowLeft');
  await settle((l) => same(l.pressed, ['Design & media']), 'Design & media pressed');
  const left = await look();
  check('Left presses and focuses the category before, Design & media', left.focused === 'Design & media', left);

  await key('Home');
  await settle((l) => same(l.pressed, ['All']), 'All pressed');
  const home = await look();
  check('Home presses and focuses All, and every app shows again', home.focused === 'All' && same(home.apps, start.apps), home);
}
