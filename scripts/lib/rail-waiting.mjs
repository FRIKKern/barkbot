// A bot that is not open halting to ask (its fleet state blocked) says so on its rail tile, ', Waiting
// for you', with a mark on its face, and raises one desktop alert while BarkBot is away
// (routes/index.tsx's waiting list; Rail.tsx; chat/notify.ts notifyWaiting). Before, only the open
// bot's ask was seen, so a bot in the background could wait unseen for hours. `first` is open; a
// stub Notification (granted) and a stub document.hasFocus (false) go in after the page loads.
// `second`'s fleet goes blocked, then idle. Control: `first` blocked on its own page adds nothing to
// its tile and no alert (its ask shows on its page). Run on the picking-a-bot stand-in (behaviour.mjs).
export async function railWaiting({ check, precondition, ev, open, base, until, wait, live, flip, first, second }) {
  const tile = (n) => ev((n) => {
    const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n);
    return t ? { label: t.getAttribute('aria-label'), mark: !!t.querySelector('.rail-waiting') } : null;
  }, n);
  const notes = () => ev(() => window.__notes ?? null);

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(800);
  await ev(() => {
    window.__notes = [];
    document.hasFocus = () => false;
    class Note {
      constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null, tag: o.tag ?? null }); }
      close() {}
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });
  const start = { header: (await live()).header, second: await tile(second.name), notes: await notes() };
  precondition(`${first.name}'s page is open, ${second.name}'s tile is plain and no alert is shown`, start.header === first.name && start.second?.label === second.name && !start.second.mark && start.notes?.length === 0, start);

  flip(second.session, 'blocked');
  await until(async () => (await tile(second.name))?.label === `${second.name}, Waiting for you`, 5000, `${second.name}'s Waiting for you`).catch(() => {});
  await wait(300);
  const blocked = { header: (await live()).header, second: await tile(second.name), notes: await notes() };
  check(`${second.name}'s fleet flips to blocked while ${first.name} is open: her tile reads '${second.name}, Waiting for you' with its mark, and with no window focus one alert '${second.name} is waiting for you' shows`,
    blocked.header === first.name && blocked.second?.label === `${second.name}, Waiting for you` && blocked.second.mark && blocked.notes?.length === 1 && blocked.notes[0].title === `${second.name} is waiting for you`, blocked);

  flip(second.session, 'idle');
  await until(async () => (await tile(second.name))?.label === second.name, 5000, `${second.name}'s plain tile`).catch(() => {});
  await wait(300);
  const idle = { second: await tile(second.name), notes: await notes() };
  check(`${second.name} idle again: the label and the mark are gone, and no second alert shows`, idle.second?.label === second.name && !idle.second.mark && idle.notes?.length === 1, idle);

  // Control: the open bot blocked on its own page adds nothing to its tile and raises no rail alert.
  flip(first.session, 'blocked');
  await wait(800);
  const own = { first: await tile(first.name), notes: await notes() };
  flip(first.session, 'idle');
  await wait(300);
  check(`control: ${first.name} blocked on her own page adds nothing to her tile and no alert`, own.first?.label === first.name && !own.first.mark && own.notes?.length === 1, own);
}
