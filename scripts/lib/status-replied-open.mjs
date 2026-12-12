// The conversation's live status (Transcript's .sr-status, app/src/chat/status-line.ts) says
// "<bot> replied" for a reply that lands while the conversation is open, not for one already stored
// when it opens. Before, opening a bot whose conversation ended in a reply (a pick, a reload) made a
// screen reader hear "<bot> replied" as soon as the stored rows replayed. The oracle's resting
// captures (oracle-turn-1040, -main-1280) end in the bot's row with the status empty.
// Open Ada (stored rows end in her reply): empty. Control: send, hear the reply live: Ada is working,
// then Ada replied, once. Bea, then Ada again (that reply now stored): empty on both.
// Run in the picking section of behaviour.mjs (two bots, each with its own stored rows in stub.rowsBy).
export async function statusRepliedOpen({ check, precondition, ev, open, base, click, key, page, say, until, wait, live, stub, first, second }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const kept = stub.rowsBy.get(first.session);
  const status = () => ev(() => {
    const s = document.querySelector('.transcript .sr-status');
    return { there: !!s, role: s?.getAttribute('role') ?? null, live: s?.getAttribute('aria-live') ?? null, text: s?.textContent ?? null, heard: window.__statusHeard ?? null };
  });
  const rows = () => ev(() => [...document.querySelectorAll('.transcript .bubble-text')].map((e) => e.innerText.trim().split('\n')[0]));
  // Every text the status takes from now on, in order (a polite region says each change once).
  const listen = () => ev(() => {
    const s = document.querySelector('.transcript .sr-status');
    window.__statusHeard = [];
    if (!s) return;
    window.__statusObserver?.disconnect();
    window.__statusObserver = new MutationObserver(() => { const t = s.textContent; if (t && t !== window.__statusHeard.at(-1)) window.__statusHeard.push(t); });
    window.__statusObserver.observe(s, { subtree: true, childList: true, characterData: true });
  });
  const tileAt = (n) => ev((n) => { const t = [...document.querySelectorAll('.rail-main .rail-tile, .rail-list .rail-tile')].find((x) => x.getAttribute('aria-label').split(', ')[0] === n); const r = t?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, n);
  const pick = async (n, text) => {
    const at = await tileAt(n); if (at) await click(...at);
    await until(async () => (await live()).header === n && (await rows()).some((r) => r.includes(text)), 10000, `${n}'s conversation`).catch(() => {});
    await wait(500);
    return status();
  };
  try {
    await open(`${base}/?bot=${first.id}`);
    await until(async () => (await live()).header === first.name && (await rows()).length >= 2, 15000, `${first.name}'s rows`).catch(() => {});
    await wait(500);
    const r = await rows();
    precondition(`${first.name}'s stored rows replayed, the last her reply`, r.at(-1) === 'Here are the apples.', { r });
    let s = await status();
    check(`${first.name} opened on a stored reply: the polite role=status is there and says nothing (it read "${first.name} replied")`,
      s.there && s.role === 'status' && s.live === 'polite' && s.text === '', s);

    // Control: a reply heard live says Working, then replied, once each.
    await listen();
    const asked = 'is the status quiet', reply = 'Quiet until now.';
    await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: asked }); await key('Enter');
    await until(() => stub.sent.some((m) => m.content === asked), 8000, 'the send').catch(() => {});
    say('turn_started');
    await until(async () => (await status()).text === `${first.name} is working`, 5000, 'Working said').catch(() => {});
    say('item_started', textItem); say('text_delta', { native: { delta: reply } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await status()).text === `${first.name} replied`, 5000, 'the live reply said').catch(() => {});
    await wait(300);
    s = await status();
    check(`control: a reply heard live is said: ${first.name} is working, then ${first.name} replied, once each`,
      s.text === `${first.name} replied` && JSON.stringify(s.heard) === JSON.stringify([`${first.name} is working`, `${first.name} replied`]), s);

    // Barkpark stores the turn; Bea and back: neither stored reply is said.
    const list = stub.rowsBy.get(first.session);
    stub.rowsBy.set(first.session, [...list, { seq: list.length + 1, role: 'user', source_markdown: asked, inserted_at: new Date().toISOString() }, { seq: list.length + 2, role: 'assistant', source_markdown: reply, inserted_at: new Date().toISOString() }]);
    await wait(300);
    s = await pick(second.name, second.text);
    check(`${second.name} picked, her stored reply replayed: the status says nothing`, s.there && s.text === '', s);
    s = await pick(first.name, reply);
    check(`${first.name} picked again, the reply read live now stored: the status says nothing`, s.there && s.text === '', s);
  } catch (e) {
    check('the status-replied-open checks ran to their end', false, String(e));
  } finally {
    stub.rowsBy.set(first.session, kept);
    await ev(() => { window.__statusObserver?.disconnect(); delete window.__statusObserver; delete window.__statusHeard; }).catch(() => {});
  }
}
