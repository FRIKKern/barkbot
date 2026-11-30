// A half-written message waits for you when you switch bots (routes/index.tsx Page's drafts): words
// typed in one bot's Prompt are still there after picking another bot and coming back, and nothing
// was sent. Before this a pick opened a fresh page for that bot and the words were lost.
// Control: after a send, coming back shows an empty box (a sent draft is not kept).
// Read on the live page with two bots, `first` (Ada) and `second` (Bea), each with its conversation.
export async function draftKept({ check, precondition, ev, open, base, until, wait, page, key, click, stub, first, second }) {
  const state = () => ev(() => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
  }));
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (name, id) => {
    const at = await tileOf(name);
    if (at) await click(...at);
    await until(async () => { const s = await state(); return s.bot === id && s.header === name; }, 10000, `${name}'s page`).catch(() => {});
    await wait(500);
    return state();
  };
  const type = async (text) => { await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text }); await wait(200); };
  const HALF = 'half a thought about pears';

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await state()).header === first.name && !!(await tileOf(second.name)), 15000, `${first.name}'s page`).catch(() => {});
  await wait(500);
  const start = await state();
  precondition(`the live page is on ${first.name}, with ${second.name}'s tile, and Prompt is empty`, start.bot === first.id && start.prompt === '' && !!(await tileOf(second.name)), start);

  const s0 = stub.sent.length;
  await type(HALF);
  const typed = await state();
  const away = await pick(second.name, second.id);
  const back = await pick(first.name, first.id);
  const sent = stub.sent.slice(s0).map((m) => m.content);
  check(`type half a message to ${first.name}, pick ${second.name}, pick ${first.name}: the words are back in Prompt and nothing was sent (${second.name}'s box stayed empty)`,
    typed.prompt === HALF && away.header === second.name && away.prompt === '' && back.header === first.name && back.prompt === HALF && sent.length === 0, { typed, away, back, sent });

  // Control: the same words sent, then away and back: the box is empty.
  await ev(() => document.querySelector('.prompt')?.focus());
  await key('Enter');
  await until(() => stub.sent.length > s0, 8000, 'the send').catch(() => {});
  await wait(300);
  const went = stub.sent.slice(s0).map((m) => m.content);
  await pick(second.name, second.id);
  const after = await pick(first.name, first.id);
  check(`control: after a send, picking ${second.name} and coming back to ${first.name} shows an empty box`,
    JSON.stringify(went) === JSON.stringify([HALF]) && after.header === first.name && after.prompt === '', { went, after });
}
