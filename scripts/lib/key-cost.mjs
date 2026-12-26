// What one letter in the message box costs, counted and not timed, so a slow machine changes nothing:
// - the box's words are read once (innerText goes through the whole draft and asks for the layout). Before, three times.
// - no other bot's kept words are read from the browser's storage. Before, each bot's tile in the rail read its own again.
// And that the counts mean something: the words are kept, and the first and the last letter still reach the rail's reads.
// `seat(n)` puts n bots in the rail, the first of them open with a conversation, and answers their ids.
// scripts/lib/feel-times.mjs times the same and more; it is no gate.
const BOTS = 12, LETTERS = 10;

export async function keyCost({ check, precondition, ev, open, base, until, wait, page, seat }) {
  const ids = seat(BOTS);
  await open(`${base}/?bot=${ids[0]}`);
  const shown = () => ev(() => ({ tiles: document.querySelectorAll('.rail-list .rail-tile').length, rows: document.querySelectorAll('.transcript .bubble').length, box: !!document.querySelector('.convo .prompt') }));
  await until(async () => { const s = await shown(); return s.tiles >= BOTS - 1 && s.rows > 0 && s.box; }, 20000, 'the bots and the conversation').catch(() => {});
  const there = await shown();
  precondition(`${BOTS} bots stand in the rail and the open one has its conversation`, there.tiles >= BOTS - 1 && there.rows > 0 && there.box, there);

  await ev(() => {
    const count = (window.__cost = { on: false, read: 0, keys: [], wrote: [] });
    const text = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText');
    Object.defineProperty(HTMLElement.prototype, 'innerText', { ...text, get() { if (count.on && this.matches('.convo .prompt')) count.read++; return text.get.call(this); } });
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (k) { if (count.on && this === localStorage) count.keys.push(String(k)); return get.call(this, k); };
    Storage.prototype.setItem = function (k, v) { if (count.on && this === localStorage) count.wrote.push(String(k)); return set.call(this, k, v); };
    window.__uncost = () => { Object.defineProperty(HTMLElement.prototype, 'innerText', text); Storage.prototype.getItem = get; Storage.prototype.setItem = set; };
  });
  const during = async (go) => {
    await ev(() => Object.assign(window.__cost, { on: true, read: 0, keys: [], wrote: [] }));
    await go();
    await wait(300);
    return ev(() => { const c = window.__cost; c.on = false; return { read: c.read, keys: c.keys, wrote: c.wrote }; });
  };
  const others = (c) => c.keys.filter((k) => ids.slice(1).some((id) => k === `barkbot.draft.${id}`)).length;
  try {
    await ev(() => document.querySelector('.convo .prompt').focus());
    const first = await during(() => page.send('Input.insertText', { text: 'a' }));
    check('control: the first letter tells the rail that this bot has words, and the count sees its tiles look', others(first) >= BOTS - 2 && first.read >= 1, { others: others(first), read: first.read });
    const more = await during(async () => { for (let i = 0; i < LETTERS; i++) { await page.send('Input.insertText', { text: 'b' }); await wait(60); } });
    const kept = await ev((id) => localStorage.getItem(`barkbot.draft.${id}`), ids[0]);
    console.log(`  · info (not gated): ${LETTERS} letters made ${more.wrote.length} writes to storage and ${more.keys.length} reads`);
    precondition(`${LETTERS} more letters are in the box and kept in this browser`, kept === `a${'b'.repeat(LETTERS)}`, { kept });
    check(`${LETTERS} letters: the message box's words are read once for each, not three times`, more.read >= LETTERS && more.read < 2 * LETTERS, { read: more.read });
    check(`${LETTERS} letters with ${BOTS} bots: no bot's tile reads the storage again for each`, others(more) < LETTERS, { others: others(more) });
  } finally {
    await ev(() => window.__uncost?.());
  }
}
