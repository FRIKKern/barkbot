// A bot that is not open and halts to ask (the fleet stream says blocked) says so on its rail tile,
// '<bot>, Waiting for you', with a mark on its face, and raises one desktop alert '<bot> is waiting
// for you' while BarkBot is away (routes/index.tsx's waiting list; Rail.tsx; chat/notify.ts). Before,
// only the open bot's ask was seen, so a bot in the background could wait unseen for hours. `first`
// is open; a stub Notification (granted) and a stub document.hasFocus (false) go in after the load.
// Control: `first` blocked on its own page adds nothing to its tile. Idle takes the label away.
export async function railWaiting({ check, precondition, ev, open, base, until, wait, live, flip, first, second }) {
  const tile = (n) => ev((n) => [...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.getAttribute('aria-label') ?? null, n);
  const mark = (n) => ev((n) => !![...document.querySelectorAll('.rail-tile[aria-label]')].find((t) => t.getAttribute('aria-label').split(', ')[0] === n)?.querySelector('.rail-waiting'), n);
  const notes = () => ev(() => window.__notes ?? null);
  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(1000);
  await ev(() => {
    window.__notes = [];
    document.hasFocus = () => false;
    class Note {
      constructor(title, o = {}) { window.__notes.push({ title, body: o.body ?? null, tag: o.tag ?? null }); (window.__noteObjs ??= []).push(this); }
      close() {}
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  });
  const before = { header: (await live()).header, first: await tile(first.name), second: await tile(second.name) };
  precondition(`${first.name}'s page is open and ${second.name}'s tile reads plain ${second.name}`, before.header === first.name && before.second === second.name, before);

  // Control: the open bot blocked on its own page: its tile gains nothing, and no alert.
  flip(first.session, 'blocked');
  await wait(800);
  const own = { tile: await tile(first.name), mark: await mark(first.name), notes: await notes() };
  check(`control: ${first.name} blocked on her own page adds nothing to her tile and raises no waiting alert`, own.tile === first.name && !own.mark && Array.isArray(own.notes) && own.notes.length === 0, own);
  flip(first.session, 'idle');
  await wait(300);

  // The other bot halts to ask: its tile says Waiting for you, with the mark, and one alert.
  flip(second.session, 'blocked');
  await until(async () => (await tile(second.name)) === `${second.name}, Waiting for you`, 5000, `${second.name}'s Waiting for you`).catch(() => {});
  await wait(300);
  const asking = { tile: await tile(second.name), mark: await mark(second.name), notes: await notes() };
  check(`${second.name}'s fleet flips to blocked while ${first.name} is open: her tile reads '${second.name}, Waiting for you' with a mark, and with no window focus one '${second.name} is waiting for you' alert`,
    asking.tile === `${second.name}, Waiting for you` && asking.mark && asking.notes?.length === 1 && asking.notes[0].title === `${second.name} is waiting for you`, asking);

  // Idle again takes the label and the mark away; no second alert.
  flip(second.session, 'idle');
  await until(async () => (await tile(second.name)) === second.name, 5000, `${second.name}'s plain tile`).catch(() => {});
  const done = { tile: await tile(second.name), mark: await mark(second.name), notes: (await notes())?.length };
  check(`${second.name} idle again: her tile reads '${second.name}' with no mark, and no second alert`, done.tile === second.name && !done.mark && done.notes === 1, done);
}
