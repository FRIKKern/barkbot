// A bot with unsent words in its Prompt is marked on the rail (Rail.tsx Tile, chat/drafts.ts): words
// typed in Ada's Prompt, then a pick of Bea: Ada's tile reads "Ada, Draft" and shows the pencil mark;
// Bea's own tile, open, has neither. Before this the words waited silently and Ada's tile read "Ada".
// Control: back on Ada and sent, then Bea again: Ada's tile reads "Ada" and has no mark.
// Read on the live page with two bots, `first` (Ada) and `second` (Bea), each with its conversation.
export async function railDraft({ check, precondition, ev, open, base, until, wait, page, key, click, stub, first, second }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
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
  const WORDS = 'a note for later about plums';

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name && !!(await tileOf(second.name)), 15000, `${first.name}'s page`).catch(() => {});
  await wait(500);
  const start = await state();
  precondition(`the live page is on ${first.name}, with ${second.name}'s tile, Prompt empty and no tile marked`, start.bot === first.id && start.prompt === '' && !!tile(start, second.name) && start.tiles.every((t) => !t.mark && !t.label.endsWith(', Draft')), start);

  const s0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt')?.focus());
  await page.send('Input.insertText', { text: WORDS });
  await wait(300);
  const typed = await state();
  const away = await pick(second.name, second.id);
  const a = tile(away, first.name);
  const b = tile(away, second.name);
  check(`words typed in ${first.name}'s Prompt, then a pick of ${second.name}: ${first.name}'s tile reads "${first.name}, Draft" and shows the mark, ${second.name}'s own tile does not (and ${first.name}'s had none while open)`,
    typed.prompt === WORDS && !tile(typed, first.name)?.mark && away.header === second.name && a?.label === `${first.name}, Draft` && a.mark && b?.label === second.name && !b.mark && stub.sent.length === s0, { typed: tile(typed, first.name), a, b });

  // Control: back on Ada, sent, then Bea again: no mark.
  await pick(first.name, first.id);
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0).map((m) => m.content);
  const after = await pick(second.name, second.id);
  const a2 = tile(after, first.name);
  check(`control: back on ${first.name} and sent, then ${second.name} again: ${first.name}'s tile reads "${first.name}" with no mark`,
    JSON.stringify(went) === JSON.stringify([WORDS]) && after.header === second.name && a2?.label === first.name && !a2.mark, { went, a2 });
}
