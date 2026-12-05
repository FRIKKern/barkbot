// The New line and replies read live (app/src/chat/seen.ts, Transcript.tsx). A reply heard live has
// no seq until a replay gives it one, so the seen seq stayed where it was when the bot was opened and,
// coming back, the New line went over a reply already read. Now such a reply is kept as seen by time.
// Open A, send, hear the reply live and store its rows, go to B and back: no line. Control: a reply
// stored while on B gets the line directly above it, and the one read live on A none.
// Run in the picking section of behaviour.mjs (two bots, each with its own stored rows in stub.rowsBy).
export async function newLineReadLive({ check, precondition, ev, open, base, click, key, page, say, until, wait, live, stub, first, second }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const kept = stub.rowsBy.get(first.session);
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .column > *')].map((e) =>
    e.classList.contains('new-line') ? 'new' : e.querySelector('.bubble') ? `${e.querySelector('.bubble').dataset.role} ${e.querySelector('.bubble-text')?.innerText.trim().split('\n')[0]}` : null).filter(Boolean));
  const tileAt = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (n, text) => {
    const at = await tileAt(n); if (at) await click(...at);
    await until(async () => (await live()).header === n && (await rows()).some((r) => r.includes(text)), 10000, `${n}'s conversation`).catch(() => {});
    await wait(500);
    return rows();
  };
  // A's rows grow as Barkpark stores them: at the turn's end, not sent to the streams already open.
  const store = (...more) => { const list = stub.rowsBy.get(first.session); stub.rowsBy.set(first.session, [...list, ...more.map(([role, text], i) => ({ seq: list.length + 1 + i, role, source_markdown: text, inserted_at: new Date().toISOString() }))]); };
  // One turn on A: the message, the reply heard live from its start, then both rows stored.
  const turn = async (asked, reply) => {
    await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: asked }); await key('Enter');
    await until(() => stub.sent.some((m) => m.content === asked), 8000, 'the send').catch(() => {});
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: reply } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await rows()).includes(`assistant ${reply}`), 5000, 'the reply heard live').catch(() => {});
    store(['user', asked], ['assistant', reply]);
    await wait(300);
    return rows();
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && (await rows()).length >= 2, 15000, `${first.name}'s rows`).catch(() => {});
    await wait(500);
    let r = await turn('are the apples ripe', 'Ripe and red.');
    precondition(`on ${first.name} the reply was heard live under the message, and both rows are stored`, r.indexOf('assistant Ripe and red.') > r.indexOf('user are the apples ripe') && r.indexOf('user are the apples ripe') >= 0 && !r.includes('new'), { r });
    await pick(second.name, second.text);
    r = await pick(first.name, 'Ripe and red.');
    check(`a reply read live on ${first.name}, stored, then ${second.name} and back: no New line`, r.includes('assistant Ripe and red.') && !r.includes('new'), { r });
    await turn('and the pears', 'Pears are soft.');
    await pick(second.name, second.text);
    store(['assistant', 'The plums came in.']);
    await wait(300);
    r = await pick(first.name, 'The plums came in.');
    const at = r.indexOf('new');
    check(`control: a reply stored while on ${second.name} has the New line directly above it, the one read live none`, r.filter((x) => x === 'new').length === 1 && r[at + 1] === 'assistant The plums came in.' && r[at - 1] === 'assistant Pears are soft.', { r });
  } finally {
    stub.rowsBy.set(first.session, kept);
  }
}
