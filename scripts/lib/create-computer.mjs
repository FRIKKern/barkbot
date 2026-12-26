// Create new Bot shows the line about the computer the bot will run on (the one Barkpark lists) only while the page's
// check finds it unreachable; Create still makes the bot. While it answers no line is seen and there is no hole: the window
// is 440 x 524, as Grok Bot 1.11.1's, and a screen reader has the words "Runs on <name>".
// The computer may go and come back while the window is open. The window stands in the page's middle, so with a line more
// its foot would go down by half of it and come up again: a press on its way to Create would land beside it, or on the
// dark page, which closes the window. So Cancel and Create stay where they are, both ways, and a press aimed at Create
// before the line came still makes the bot. The line and both buttons are also in reach in a narrow and in a low window.
export async function createComputer({ check, precondition, ev, page, click, stub, host, ids, until, wait, key, openDialog, typeName, dialog }) {
  const look = () => ev(() => {
    const d = document.querySelector('.dialog.new-bot'), line = d?.querySelector('.new-bot-form > span[aria-live]:last-child');
    if (!d) return null;
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((n) => Math.round(n * 10) / 10); };
    return { says: line?.textContent ?? null, seen: !!line && line.offsetHeight > 1, hidden: !!line && getComputedStyle(line).clipPath.startsWith('inset(50%'), size: [d.offsetWidth, d.offsetHeight], at: box(d), buttons: [...d.querySelectorAll('.dialog-foot > .pill')].map(box), window: [innerWidth, innerHeight] };
  });
  const card = () => ev(() => document.querySelector('.computer-state')?.textContent ?? null);
  const size = async (width, height) => { await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false }); await until(() => ev((w, h) => innerWidth === w && innerHeight === h, width, height), 5000, 'the size').catch(() => {}); await wait(200); };
  const answers = async (on) => { stub.hosts = host(on); await until(async () => (await look())?.seen === !on, 15000, on ? 'the line to go' : 'the line to come').catch(() => {}); await wait(100); return look(); };
  // Whether a person can meet a thing with the pointer: its middle, once it is scrolled to.
  const met = () => ev(() => {
    const d = document.querySelector('.dialog.new-bot'), at = (e) => { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (e === hit || e.contains(hit)); }, r = d.getBoundingClientRect();
    const line = d.querySelector('.new-bot-form > span[aria-live]:last-child'); line.scrollIntoView({ block: 'nearest' });
    return { window: [innerWidth, innerHeight], line: at(line), buttons: [...d.querySelectorAll('.dialog-foot > .pill')].map(at), inside: r.left >= 15.5 && r.top >= 15.5 && r.right <= innerWidth - 15.5 && r.bottom <= innerHeight - 15.5 };
  });
  const NAME = host(true)[0].name, GONE = `Runs on ${NAME}, unreachable now: messages wait until it is back`;
  const put = (a, b) => a.buttons.length === 2 && b.buttons.length === 2 && a.buttons.flat().every((n, i) => Math.abs(n - b.buttons.flat()[i]) <= 0.5);
  try {
    await size(1040, 760);
    stub.hosts = host(true);
    await until(async () => (await card()) !== 'Unreachable', 10000, 'the computer to read reachable').catch(() => {});
    await openDialog(); await wait(200);
    const on = await look();
    precondition('the New Bot dialog is open on the live page, its computer reachable', !!on && (await card()) !== 'Unreachable', on);
    check('with the computer online Create new Bot shows no line and no hole for one: the window is 440 x 524', on.seen === false && Math.abs(on.size[0] - 440) <= 0.5 && Math.abs(on.size[1] - 524) <= 0.5, on);
    check(`a screen reader still has the words Runs on ${NAME}, and nothing about unreachable`, on.says === `Runs on ${NAME}` && on.hidden, on);

    // The computer goes: the page's check (every 5 s) finds it, and the open dialog says so.
    const off = await answers(false);
    check(`the computer goes while the window is open: the line reads ${GONE}`, off.seen && off.says === GONE && off.size[1] > on.size[1] + 20, { off, on });
    check('as the line comes Cancel and Create stay where they were, and the window grows upwards', put(on, off) && off.at[1] < on.at[1] - 20, { off, on });
    const narrow = [];
    for (const [w, h] of [[390, 844], [720, 600], [1040, 420]]) { await size(w, h); narrow.push(await met()); }
    check('with the line, in a phone\'s window, a narrow and a low one: the window stays 16 inside the page, and the line, Cancel and Create are in reach', narrow.every((m) => m.inside && m.line && m.buttons.every(Boolean)), narrow);
    await size(1040, 760);
    await key('Escape'); await until(async () => !(await dialog()), 3000, 'the dialog to close').catch(() => {});

    // Opened while it is gone: the line is there at once, in a window in the middle; then the computer answers.
    await openDialog(); await wait(200);
    const late = await look();
    check('opened while the computer is unreachable, the line is there and the window stands in the middle', late.seen && late.says === GONE && Math.abs(late.at[1] + late.at[3] - late.window[1]) <= 1, late);
    const back = await answers(true);
    check('the computer answers again while the window is open: the line goes, the window is 524, and Cancel and Create stay where they were', !back.seen && back.says === `Runs on ${NAME}` && Math.abs(back.size[1] - 524) <= 0.5 && put(late, back), { late, back });

    // A press aimed at Create before the line comes. Create makes the bot while the computer is unreachable.
    const n = ids().length;
    await typeName('Moss');
    const aim = (await look()).buttons[1];
    const gone = await answers(false);
    await click((aim[0] + aim[2]) / 2, aim[1] + 3); // high on the button: with the foot moved down by half the line this place is over it
    await until(async () => !(await dialog()), 10000, 'Create to make Moss').catch(() => {}); await wait(300);
    const made = { seen: gone.seen, open: await dialog(), listed: ids().length - n, moss: [...stub.prefs].filter(([k, v]) => k.startsWith('barkbot.bot.') && v?.name === 'Moss').length };
    check('a press aimed at Create before the line came still makes the bot, with the computer unreachable, and closes the dialog', made.seen && !made.open && made.listed === 1 && made.moss === 1, made);
    if (made.open) { await key('Escape'); await wait(200); }
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    stub.hosts = host(true);
  }
  await until(async () => (await card()) !== 'Unreachable', 15000, 'the computer to come back').catch(() => {});
}
