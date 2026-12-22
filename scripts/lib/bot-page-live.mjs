// The bot's own page (the panel's gear, bot-page.mjs) leaves what is under it as it was: on the live page, scrolled
// to 400 with half a message in Prompt, X and Escape both bring back the same bot, scroll place, words and panel,
// the focus on the gear. From the page, a press on another bot in the rail opens that bot, with no page over it.
// Control: a letter typed on the page does not reach Prompt; the same letter with the page closed does.
// Two bots, `first` (Ada, `session`) and `second` (Bea).
const GEAR = 'aside.details button[aria-label="Bot settings"]';
const PAGE = '.bot-page';

const at = (ev, sel) => ev((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height] : null; }, sel);
const mid = (b) => [b[0] + b[2] / 2, b[1] + b[3] / 2];

export async function botPageLive({ check, precondition, ev, open, base, until, wait, click, key, page, stub, first, second }) {
  const keptA = stub.rowsBy.get(first.session);
  stub.rowsBy.set(first.session, Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Row ${i + 1}: words enough to wrap the column at least once, so thirty of them overflow the transcript by far.` })));
  const HALF = 'half a thought about gears';
  const read = () => ev((g, p) => ({
    bot: new URLSearchParams(location.search).get('bot'),
    header: document.querySelector('.convo-head [role=heading]')?.textContent.trim() ?? null,
    page: !!document.querySelector(p),
    named: document.querySelector(`${p} h1`)?.textContent.trim() ?? null,
    top: Math.round(document.querySelector('.transcript')?.scrollTop ?? -1),
    room: (() => { const t = document.querySelector('.transcript'); return t ? t.scrollHeight - t.clientHeight : 0; })(),
    rows: document.querySelectorAll('.transcript .bubble').length,
    prompt: document.querySelector('.prompt')?.innerText.trim() ?? null,
    gear: document.activeElement === document.querySelector(g),
    panel: document.querySelector('.app')?.dataset.panel ?? null,
  }), GEAR, PAGE);
  const press = async (sel) => { const b = await at(ev, sel); if (b) await click(...mid(b)); };
  const settle = async (want) => { await until(async () => want(await read()), 5000, 'the page').catch(() => {}); await wait(300); return read(); };
  const tileOf = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const letter = async () => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, text: 'z' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90 });
    await wait(150);
  };
  const same = (a, b) => a.bot === b.bot && a.header === b.header && Math.abs(a.top - b.top) <= 1 && a.prompt === b.prompt && a.panel === b.panel;

  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => { const s = await read(); return s.header === first.name && s.rows >= 30 && !!(await tileOf(second.name)); }, 15000, `${first.name}'s rows`).catch(() => {});
    await wait(500);
    await ev(() => document.querySelector('.prompt')?.focus());
    await page.send('Input.insertText', { text: HALF });
    await ev(() => { const t = document.querySelector('.transcript'); t.scrollTop = 400; t.dispatchEvent(new Event('scroll')); });
    await wait(500);
    const before = await read();
    precondition(`${first.name}'s page is scrolled to 400, away from both ends, with half a message in Prompt`, before.header === first.name && Math.abs(before.top - 400) <= 1 && before.room > 500 && before.prompt === HALF && before.panel === 'open' && !before.page, before);

    await press(GEAR);
    const opened = await settle((s) => s.page);
    await press(`${PAGE} button[aria-label="Close"]`);
    const shut = await settle((s) => !s.page);
    check(`the gear opens ${first.name}'s page, and X brings back the same bot, scroll place (400), half a message and panel, the focus on the gear`, opened.page && opened.named === first.name && !shut.page && same(before, shut) && shut.gear, { before, opened, shut });

    await key('Enter');
    const again = await settle((s) => s.page);
    await letter();
    const typed = await read();
    await key('Escape');
    const escaped = await settle((s) => !s.page);
    check('so does Escape, when Enter on the gear opened it, and a letter typed on the page did not reach Prompt', again.page && typed.page && typed.prompt === HALF && !escaped.page && same(before, escaped) && escaped.gear, { before, typed, escaped });

    // Another bot picked in the rail from the page: that bot's conversation, no page over it; then back.
    await press(GEAR);
    const third = await settle((s) => s.page);
    const to = await tileOf(second.name);
    if (to) await click(...to);
    const other = await settle((s) => s.bot === second.id && s.header === second.name);
    check(`with ${first.name}'s page open, a press on ${second.name} in the rail opens ${second.name}, with no page over it`, third.page && other.bot === second.id && other.header === second.name && !other.page, { third, other });
    const back = await tileOf(first.name);
    if (back) await click(...back);
    const home = await settle((s) => s.bot === first.id && s.header === first.name && s.rows >= 30);
    check(`and ${first.name} has the half message still, with no page`, third.page && other.bot === second.id && home.header === first.name && home.prompt === HALF && !home.page, { third, other, home });
    await ev((g) => document.querySelector(g)?.focus(), GEAR);
    await letter();
    const reached = await read();
    check('control: with no page open the same letter goes to Prompt', reached.prompt === `${HALF}z`, reached);
  } finally {
    // No half message left behind for the rules after this one.
    await ev((id) => { try { localStorage.removeItem(`barkbot.draft.${id}`); } catch { /* none kept */ } }, first.id).catch(() => {});
    stub.rowsBy.set(first.session, keptA);
  }
}
