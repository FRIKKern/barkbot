// A bot whose Prompt holds unsent words is marked on the rail (Rail.tsx Tile, chat/drafts.ts): words
// typed in Ada's Prompt, then a pick of Bea: Ada's tile reads "Ada, Draft" and shows the pencil, and
// Bea's own tile (open) does not. Before this the words waited with nothing on Ada's tile.
// Control: back on Ada and sent, then Bea again: Ada's tile has no mark and no Draft in its name.
export async function railDraft({ check, precondition, ev, open, base, until, wait, page, key, click, stub, first, second }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
  }));
  const tiles = '.rail-main .rail-tile, .rail-list .rail-tile';
  const tileOf = (n) => ev(({ n, tiles }) => { const t = [...document.querySelectorAll(tiles)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, { n, tiles });
  const markOf = (n) => ev(({ n, tiles }) => { const t = [...document.querySelectorAll(tiles)].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); return t ? { label: t.getAttribute('aria-label'), mark: !!t.querySelector('.rail-draft') } : null; }, { n, tiles });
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
  const before = await markOf(first.name);
  precondition(`the live page is on ${first.name}, with ${second.name}'s tile, Prompt is empty and ${first.name}'s tile has no mark`,
    start.bot === first.id && start.prompt === '' && !!(await tileOf(second.name)) && before && !before.mark && !before.label.split(', ').includes('Draft'), { start, before });

  const s0 = stub.sent.length;
  await ev(() => document.querySelector('.prompt')?.focus());
  await page.send('Input.insertText', { text: WORDS });
  await wait(200);
  const away = await pick(second.name, second.id);
  const firstTile = await markOf(first.name), secondTile = await markOf(second.name);
  check(`words typed in ${first.name}'s Prompt, then a pick of ${second.name}: ${first.name}'s tile reads "${first.name}, …, Draft" and shows the mark; ${second.name}'s own tile does not`,
    away.header === second.name && firstTile?.mark === true && firstTile.label.split(', ')[0] === first.name && firstTile.label.endsWith(', Draft')
      && secondTile?.mark === false && !secondTile.label.split(', ').includes('Draft'), { away, firstTile, secondTile });

  // Control: back on Ada and sent, then Bea again: no mark on Ada's tile.
  const back = await pick(first.name, first.id);
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0).map((m) => m.content);
  await pick(second.name, second.id);
  const after = await markOf(first.name);
  check(`control: back on ${first.name} and sent, then ${second.name} again: ${first.name}'s tile has no mark and no Draft in its name`,
    back.prompt === WORDS && JSON.stringify(went) === JSON.stringify([WORDS]) && after?.mark === false && !after.label.split(', ').includes('Draft'), { back, went, after });
}
