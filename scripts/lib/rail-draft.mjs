// A bot with unsent words in its Prompt says so on its rail tile (Rail.tsx useDraft, chat/drafts):
// words typed in one bot's Prompt, then a pick of another, and the first bot's tile shows a small
// pencil and its name ends ", Draft". The open bot's tile never does. Before this the words waited
// silently, and only opening each bot found which one held a half-written message.
// Control: the same words sent, then away again: the first bot's tile has no mark.
// Read on the live page with two bots, `first` (Ada) and `second` (Bea), each with its conversation.
export async function railDraft({ check, precondition, ev, open, base, until, wait, page, key, click, stub, first, second }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
  }));
  // Every bot tile: its label and whether it shows the pencil.
  const tiles = () => ev(() => [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].map((t) => ({ label: t.getAttribute('aria-label'), mark: !!t.querySelector('.rail-draft') })));
  const tileFor = async (n) => (await tiles()).find((t) => t.label.split(', ')[0] === n) ?? null;
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (name, id) => {
    const at = await tileOf(name);
    if (at) await click(...at);
    await until(async () => { const s = await state(); return s.bot === id && s.header === name; }, 10000, `${name}'s page`).catch(() => {});
    await wait(500);
    return state();
  };
  const type = async (text) => { await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text }); await wait(200); };
  const drafted = (t) => !!t && t.mark && t.label.endsWith(', Draft');
  const plain = (t) => !!t && !t.mark && !t.label.split(', ').includes('Draft');
  const WORDS = 'a note for later about plums';

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name && !!(await tileOf(second.name)), 15000, `${first.name}'s page`).catch(() => {});
  await wait(500);
  const start = await state();
  const before = await tiles();
  precondition(`the live page is on ${first.name}, Prompt is empty, and no tile shows a Draft`, start.bot === first.id && start.prompt === '' && before.length >= 2 && before.every(plain), { start, before });

  const s0 = stub.sent.length;
  await type(WORDS);
  const typed = await state();
  const own = await tileFor(first.name);
  const away = await pick(second.name, second.id);
  await until(async () => drafted(await tileFor(first.name)), 5000, `${first.name}'s Draft mark`).catch(() => {});
  const ada = await tileFor(first.name);
  const bea = await tileFor(second.name);
  check(`words typed in ${first.name}'s Prompt, then a pick of ${second.name}: ${first.name}'s tile reads "${first.name}, Draft" and shows the pencil, ${second.name}'s own tile does not (control: ${first.name}'s tile showed none while open)`,
    typed.prompt === WORDS && plain(own) && away.header === second.name && ada?.label === `${first.name}, Draft` && ada.mark && plain(bea) && stub.sent.length === s0, { typed, own, away, ada, bea });

  // Control: back on Ada, the words sent, then Bea again: Ada's tile has no mark.
  const back = await pick(first.name, first.id);
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0).map((m) => m.content);
  const again = await pick(second.name, second.id);
  const after = await tileFor(first.name);
  check(`control: back on ${first.name} and sent, then ${second.name} again: ${first.name}'s tile has no pencil and no Draft`,
    back.prompt === WORDS && JSON.stringify(went) === JSON.stringify([WORDS]) && again.header === second.name && plain(after), { back, went, again, after });
}
