import { pageFocus } from './page-focus.mjs';

// A bot stopped on a question (the fleet stream says blocked) marks its tile with .rail-waiting, never an
// unread dot, so scrolled out of the rail's list nothing at the edge said so. Now a waiting tile past the
// list's foot raises a Waiting below pill (components/railEdges.tsx), which outranks Unread; a press
// scrolls that tile fully into the list's box and the pill goes. Pressed with Enter, held down, the focus is then on that
// tile, and the bot open stays open; before, the focus was on the page's body. The same when the pill goes by itself, as the bot
// waits no longer: the focus is on the open bot's tile, with no card, and Down goes on. Control: the same last bot idle raises
// no pill. Run on the picking-a-bot stand-in (behaviour.mjs): fourteen tiles (Main Bot, `first`, eleven
// stand-in bots, `last`) at 1040x720, `first` open; the crowd and the pinned list are put back after.
export async function railWaitingEdge({ check, precondition, ev, open, base, until, wait, live, flip, page, stub, rec, host, crowd, first, last }) {
  const look = (name = last.name) => ev((name) => {
    const list = document.querySelector('.rail-list'), l = list?.getBoundingClientRect();
    const tile = [...document.querySelectorAll('.rail-list .rail-tile')].find((t) => t.getAttribute('aria-label').split(', ')[0] === name);
    const r = tile?.getBoundingClientRect();
    const mark = tile?.querySelector('.rail-waiting, .unread')?.getBoundingClientRect();
    const edge = document.querySelector('.rail-edge')?.getBoundingClientRect();
    return { w: innerWidth, focus: document.hasFocus(), mark: mark && { top: mark.top, bottom: mark.bottom },
      edge: edge && { top: edge.top, bottom: edge.bottom }, h: innerHeight, tiles: document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile').length, label: tile?.getAttribute('aria-label') ?? null,
      list: l ? { top: l.top, bottom: l.bottom } : null, tile: r ? { top: r.top, bottom: r.bottom } : null, pills: [...document.querySelectorAll('.rail-edge')].map((p) => p.textContent),
      bot: new URLSearchParams(location.search).get('bot'), onPill: !!document.activeElement?.matches('.rail-edge:focus-visible'), onTile: !!tile && document.activeElement === tile, nowhere: document.activeElement === document.body };
  }, name);
  const inside = (s) => !!s.tile && !!s.list && s.tile.top >= s.list.top - 0.5 && s.tile.bottom <= s.list.bottom + 0.5;
  const kept = stub.prefs.get('barkbot.bots');
  // Number the scrolling tiles from 1 (Ada). Give the three bots that will reply their own sessions.
  const focus = pageFocus(page);
  const sessions = stub.sessions;
  const [two, five, ten] = [2, 5, 10].map((n) => `00000000-0000-4000-8000-000000000c${String(n).padStart(2, '0')}`);
  const replies = new Map([[2, two], [5, five], [10, ten]]);
  const sample = sessions.find((s) => s.id === last.session);
  stub.sessions = [...sessions, ...[...replies.values()].map((id) => ({ ...sample, id }))];
  crowd.forEach((id, i) => stub.prefs.set(`barkbot.bot.${id}`, rec(`Bot ${i + 2}`, host, replies.get(i + 2) ?? null)));
  stub.prefs.set('barkbot.bots', { ids: [first.id, ...crowd, last.id, ...kept.ids.filter((x) => x !== first.id && x !== last.id)] });
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 720, deviceScaleFactor: 0, mobile: false });
    flip(last.session, 'idle');
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const l = await live(); return l.header === first.name && l.tiles.some((t) => t.startsWith(last.name)); }, 15000, `${first.name}'s page with ${last.name}'s tile`).catch(() => {});
    await wait(300);
    const quiet = await look();
    precondition(`fourteen tiles at 1040x720, ${last.name} last, below the list's foot`, quiet.h === 720 && quiet.tiles === 14 && !inside(quiet) && quiet.tile.top >= quiet.list.bottom, quiet);
    check(`control: with 14 bots and ${last.name}, the last, idle, no pill`, quiet.label === last.name && quiet.pills.length === 0, quiet);

    flip(last.session, 'blocked');
    await until(async () => /Waiting for you/.test((await look()).label ?? ''), 5000, `${last.name}'s Waiting for you`).catch(() => {});
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill').catch(() => {});
    const raised = await look();
    check(`with 14 bots at 1040x720, ${last.name} (the last bot) flipped to blocked raises Waiting below, and only that`,
      /Waiting for you/.test(raised.label ?? '') && !inside(raised) && JSON.stringify(raised.pills) === '["Waiting below"]', raised);
    await ev(() => document.querySelector('.rail-edge')?.click());
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    await wait(200);
    const pressed = await look();
    check(`a press on Waiting below brings ${last.name}'s tile fully inside the list's box, still waiting, and the pill goes`,
      inside(pressed) && /Waiting for you/.test(pressed.label ?? '') && pressed.pills.length === 0, { raised, pressed });

    // The same with the keyboard: the list back at its top, the focus on the pill, Enter held down for two repeats.
    await ev(() => { document.activeElement?.blur?.(); document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill again').catch(() => {});
    await ev(() => document.querySelector('.rail-edge')?.focus());
    const on = await look();
    precondition(`Waiting below is back with the keyboard's focus on it, ${last.name}'s tile out of sight`, on.pills.join() === 'Waiting below' && on.onPill && !inside(on) && on.bot === first.id, on);
    const enter = (type, more) => page.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...more });
    await enter('keyDown', { text: '\r' });
    await until(async () => (await look()).pills.length === 0, 3000, 'the pill to go').catch(() => {});
    for (let i = 0; i < 2; i++) await enter('keyDown', { text: '\r', autoRepeat: true });
    await enter('keyUp');
    await wait(400); // a bot opened by a repeat has its address by now
    const keyed = await look();
    check(`control: Enter held down on Waiting below brings ${last.name}'s tile inside the list's box and puts the focus on it; ${first.name} stays open`,
      keyed.pills.length === 0 && inside(keyed) && Math.abs(keyed.tile.bottom - keyed.list.bottom) <= 0.5 && keyed.onTile && !keyed.nowhere && keyed.bot === first.id, { on, keyed });

    // The keyboard on the pill once more, and nothing pressed: the bot goes on by itself, and the pill goes.
    const at = () => ev(() => { const a = document.activeElement; return { name: a?.matches('.rail-list .rail-tile') ? a.getAttribute('aria-label').split(', ')[0] : null, open: a?.getAttribute('aria-current') === 'page', card: !!document.querySelector('.preview'), nowhere: a === document.body, top: document.querySelector('.rail-list').scrollTop }; });
    await ev(() => { document.activeElement?.blur?.(); document.querySelector('.rail-list').scrollTop = 0; });
    await until(async () => (await look()).pills.length > 0, 3000, 'the pill once more').catch(() => {});
    await ev(() => document.querySelector('.rail-edge')?.focus());
    const stands = await look();
    flip(last.session, 'idle');
    await until(async () => (await look()).pills.length === 0, 5000, 'the pill to go by itself').catch(() => {});
    await wait(100);
    const alone = { ...(await look()), at: await at() };
    precondition(`Waiting below had the keyboard's focus, and went as ${last.name} waits no longer, her tile still out of sight`,
      stands.pills.join() === 'Waiting below' && stands.onPill && alone.pills.length === 0 && alone.label === last.name && !inside(alone), { stands, alone });
    check(`Waiting below gone by itself, the focus is on the open bot's tile, ${first.name}'s, with no card over the page and the list where it was`,
      alone.at.name === first.name && alone.at.open && !alone.at.card && !alone.at.nowhere && alone.at.top === 0 && alone.bot === first.id, alone);
    for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
    await wait(100);
    const next = await at();
    check('Down then goes on to the next bot in the list', next.name === 'Bot 2' && !next.open, next);

    // Put the last bot on screen. Only two marked tiles, three steps apart, are above.
    const end = (down) => ev((down) => {
      const list = document.querySelector('.rail-list');
      list.scrollTop = down ? 0 : list.scrollHeight;
    }, down);
    const click = () => ev(() => document.querySelector('.rail-edge')?.click());
    const pair = async (down, label, remains, near, far) => {
      const marked = (s, pill) => s.mark && s.mark.bottom > s.mark.top &&
        s.label.endsWith(pill.startsWith('Waiting') ? ', Waiting for you' : ', Unread activity');
      await until(async () => {
        const a = await look(near);
        return a.pills.join() === label && marked(a, label) && marked(await look(far), remains);
      }, 5000, label);
      const a = await look(near), b = await look(far), start = await look();
      const beyond = (s) => down ? s.tile.top >= s.list.bottom : s.tile.bottom <= s.list.top;
      precondition(`14 bots at 1040x720, ${near} and ${far} beyond the same edge, ${label}`,
        a.w === 1040 && a.h === 720 && a.tiles === 14 && (down ? !a.focus : inside(start)) &&
        marked(a, label) && marked(b, remains) && beyond(a) && beyond(b) && a.pills.join() === label, { a, b, start });
      const keyed = remains === 'Waiting above';
      const press = async () => {
        if (!keyed) return click();
        await enter('keyDown', { text: '\r' });
        await enter('keyUp');
      };
      if (keyed) await ev(() => document.querySelector('.rail-edge')?.focus());
      await press();
      await until(async () => (await look(near)).pills.join() === remains, 3000, remains).catch(() => {});
      const found = await look(near), other = await look(far);
      check(`${label} brings all of ${near} into view and leaves its mark clear of ${remains}`,
        inside(found) && marked(found, label) && found.pills.join() === remains && (!keyed || found.onPill) &&
        !inside(other) && marked(other, remains) && found.edge.bottom > found.edge.top &&
        (down ? found.mark.bottom <= found.edge.top : found.mark.top >= found.edge.bottom), { found, other });
      await press();
      await until(async () => !(await look(far)).pills.length, 3000, 'no pill left').catch(() => {});
      const final = await look(far);
      check(`the next press on ${remains} reaches ${far} and the button goes`,
        inside(final) && marked(final, remains) && !final.pills.length && (!keyed || final.onTile) && final.bot === first.id, final);
    };
    await end(false);
    flip(two, 'blocked');
    flip(five, 'blocked');
    await pair(false, 'Waiting above', 'Waiting above', 'Bot 5', 'Bot 2');

    // A reply while away leaves a dot. A DOM click keeps the window away, as in rail-unread-edge.
    await focus(false);
    const reply = async (session, name) => {
      flip(session, 'working');
      await until(async () => (await look(name)).label === name + ', Working', 5000, name + ' working');
      flip(session, 'idle');
      await until(async () => (await look(name)).label === name + ', Unread activity', 5000, name + ' unread');
    };
    await reply(two, 'Bot 2');
    await end(false);
    await pair(false, 'Waiting above', 'Unread above', 'Bot 5', 'Bot 2');
    flip(five, 'idle');
    await focus(true);
    await until(async () => !(await look('Bot 2')).mark && !(await look('Bot 5')).mark, 5000, 'both marks gone');
    await end(true);
    await focus(false);
    await reply(ten, 'Bot 10');
    await reply(last.session, last.name);
    await pair(true, 'Unread below', 'Unread below', 'Bot 10', last.name);
    await focus(true);

    // Less room than one tile. As before, bring its top to the top of the list.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 667, height: 240, deviceScaleFactor: 0, mobile: false });
    await until(async () => (await look()).h === 240 && !(await look()).mark, 5000, 'short rail without dots');
    await wait(200);
    await end(false);
    flip(two, 'blocked');
    flip(five, 'blocked');
    await until(async () => (await look('Bot 5')).mark && (await look('Bot 2')).mark && (await look()).pills.join() === 'Waiting above', 5000, 'two waits above');
    const short = await look('Bot 5');
    precondition('667x240, less room than a tile, Bot 5 above', short.w === 667 && short.h === 240 &&
      short.list.bottom - short.list.top < short.tile.bottom - short.tile.top && short.tile.bottom <= short.list.top, short);
    await click();
    const close = await look('Bot 5');
    check('control: in the short list Bot 5 still lands at the top', Math.abs(close.tile.top - close.list.top) <= 0.5, close);

    // The mark fits, but a few pixels of the tile do not. Enter again must reach the next wait.
    await page.send('Emulation.setDeviceMetricsOverride', { width: 667, height: 314, deviceScaleFactor: 0, mobile: false });
    await until(async () => (await look()).h === 314, 5000, 'the short window');
    await end(true);
    await until(async () => (await look()).pills.join() === 'Waiting below', 3000, 'two waits below');
    const shortStart = await look('Bot 2');
    precondition('the list fits the mark but not a whole tile, with Bot 2 below it',
      shortStart.list.bottom - shortStart.list.top > 43 && shortStart.list.bottom - shortStart.list.top < 53 && shortStart.tile.top >= shortStart.list.bottom, shortStart);
    await ev(() => document.querySelector('.rail-edge').focus());
    await enter('keyDown', { text: '\r' }); await enter('keyUp');
    const firstWait = await look('Bot 2');
    check('the first Enter shows Bot 2 and keeps Waiting below for Bot 5',
      Math.abs(firstWait.tile.top - firstWait.list.top) <= 0.5 && firstWait.onPill && firstWait.pills.join() === 'Waiting below', firstWait);
    await enter('keyDown', { text: '\r' }); await enter('keyUp');
    await until(async () => (await look()).pills.join() === 'Waiting above', 3000, 'only the earlier wait above').catch(() => {});
    const nextWait = await look('Bot 5');
    check('the second Enter reaches Bot 5, hands it focus and leaves only Waiting above',
      Math.abs(nextWait.tile.top - nextWait.list.top) <= 0.5 && nextWait.onTile && nextWait.pills.join() === 'Waiting above' &&
      nextWait.bot === first.id, { firstWait, nextWait });

    // Moving four pixels here leaves Bot 5 partly visible both ways. No other tile enters the list.
    await ev(() => { document.querySelector('.rail-list').scrollTop -= 4; });
    await until(async () => (await look()).pills.includes('Waiting below'), 3000, 'Bot 5 just below its landing place');
    await ev(() => { document.querySelector('.rail-list').scrollTop += 4; });
    await until(async () => (await look()).pills.join() === 'Waiting above', 3000, 'only the earlier wait after scrolling back');
  } finally {
    await focus(true);
    stub.sessions = sessions;
    for (const id of replies.values()) stub.stateBy.delete(id);
    flip(last.session, 'idle');
    await page.send('Emulation.clearDeviceMetricsOverride');
    crowd.forEach((id) => stub.prefs.delete(`barkbot.bot.${id}`));
    stub.prefs.set('barkbot.bots', kept);
  }
}
