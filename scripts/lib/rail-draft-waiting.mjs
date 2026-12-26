// A bot holding only a waiting picture is marked on the rail too (chat/waiting-kept.ts sets the
// barkbot.waiting.<id> flag that chat/drafts.ts useHasWords reads): a PNG dropped on Ada's box with
// no words, then a pick of Bea: Ada's tile label ends in ", Draft". Before this only typed words
// marked a tile, and a bot left holding a screenshot looked clean.
// Then the picture removed on Ada and Bea picked again: no Draft. Control: Bea, with nothing waiting,
// never reads Draft. Read on the live page with two bots, `first` (Ada) and `second` (Bea).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function railDraftWaiting({ check, precondition, ev, open, base, until, wait, click, stub, first, second }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
    chips: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading]), .convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    tiles: [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => ({ label: t.getAttribute('aria-label'), mark: !!t.querySelector('.rail-draft') })),
  }));
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const tile = (s, n) => s.tiles.find((t) => t.label.split(', ')[0] === n) ?? null;
  const pick = async (name, id) => {
    const at = await tileOf(name);
    if (at) await click(...at);
    await until(async () => { const s = await state(); return s.bot === id && s.header === name; }, 10000, `${name}'s page`).catch(() => {});
    await wait(500);
    return state();
  };
  const isDraft = (t) => !!t && t.label.endsWith(', Draft');

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name && !!(await tileOf(second.name)), 15000, `${first.name}'s page`).catch(() => {});
  await wait(500);
  const start = await state();
  precondition(`the live page is on ${first.name}, with ${second.name}'s tile, Prompt empty, nothing waiting and no tile reading Draft`,
    start.bot === first.id && start.prompt === '' && start.chips.length === 0 && !!tile(start, second.name) && start.tiles.every((t) => !isDraft(t) && !t.mark), start);

  const s0 = stub.sent.length;
  await ev((b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dot.png', { type: 'image/png' }));
    document.querySelector('.convo > .composer-wrap .composer').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, PNG);
  await until(async () => (await state()).chips.length === 1, 5000, 'the waiting picture').catch(() => {});
  await wait(500);
  const dropped = await state();
  const away = await pick(second.name, second.id);
  const a = tile(away, first.name);
  const b = tile(away, second.name);
  check(`a PNG dropped on ${first.name}'s box with no words, then a pick of ${second.name}: ${first.name}'s tile label ends in ", Draft" with the mark; ${second.name}'s, with nothing waiting, does not`,
    JSON.stringify(dropped.chips) === '["dot.png"]' && dropped.prompt === '' && away.header === second.name && isDraft(a) && a.mark && !isDraft(b) && !b.mark && stub.sent.length === s0, { dropped: dropped.chips, a, b });

  // The picture removed on Ada, then Bea again: no Draft.
  const back = await pick(first.name, first.id);
  await until(async () => (await state()).chips.length === 1, 5000, 'the picture back in the box').catch(() => {});
  await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove dot.png"]')?.click());
  await until(async () => (await state()).chips.length === 0, 5000, 'the picture gone').catch(() => {});
  await wait(500);
  const cleared = await state();
  const after = await pick(second.name, second.id);
  const a2 = tile(after, first.name);
  const b2 = tile(after, second.name);
  check(`the picture removed on ${first.name}, then ${second.name} picked again: ${first.name}'s tile reads "${first.name}" with no mark, and ${second.name}'s never read Draft; nothing was sent`,
    back.header === first.name && cleared.chips.length === 0 && after.header === second.name && a2?.label === first.name && !a2.mark && !isDraft(b2) && !b2.mark && stub.sent.length === s0, { back: back.chips, cleared: cleared.chips, a2, b2 });
}
