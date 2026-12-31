// Your message sits above the bot's reply even when Barkpark's answer to the send (202) comes after
// the reply's events. Before, your bubble landed only on the 202: a reply heard first landed, and
// your message was put under it. Now it is in place, marked sending, before the send is answered.
// Uses stub.holdTake (Barkpark takes the message, its 202 waits in stub.heldSends) and say().
// Then a stored row claims the bubble before the send's answer is lost (stub.holdDrop) or unsure (stub.holdSend, 503).
export async function sendOrder({ check, precondition, ev, open, base, page, key, say, until, wait, stub }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const order = () => ev(() => [...document.querySelectorAll('.bubble')].map((b) => ({ who: b.dataset.role, text: b.querySelector('.bubble-text')?.textContent.trim() ?? '', sending: b.hasAttribute('data-sending') })));
  const send = async (t) => { await ev(() => document.querySelector('.prompt')?.focus()); await page.send('Input.insertText', { text: t }); await key('Enter'); };
  // One turn: the send is held; with `late`, its 202 is let go only after the reply has landed.
  const turn = async (asked, reply, late) => {
    const h0 = stub.heldSends.length, s0 = stub.sent.length;
    stub.holdTake = true;
    await send(asked);
    await until(() => stub.heldSends.length > h0, 8000, 'the send on its way').catch(() => {});
    stub.holdTake = false;
    const release = () => stub.heldSends.splice(h0).forEach((answer) => answer());
    if (!late) { release(); await wait(600); }
    say('turn_started'); say('item_started', textItem); say('text_delta', { native: { delta: reply } }); say('item_completed', textItem); say('turn_completed');
    await until(async () => (await order()).some((b) => b.who === 'assistant' && b.text === reply), 5000, 'the reply').catch(() => {});
    const before = await order();
    if (late) release();
    // The answer goes through the page's server first, and a busy machine takes its time: waited for, not guessed.
    // One that never ends is still marked sending below. Enter while one goes sends nothing, so the next turn needs it gone too.
    await until(async () => (await order()).every((b) => !b.sending), 8000, 'the send to end').catch(() => {});
    await wait(800);
    const after = await order();
    const at = (who, text) => after.findIndex((b) => b.who === who && b.text === text);
    return { took: stub.sent.slice(s0).map((m) => m.content), before, after, mine: at('user', asked), theirs: at('assistant', reply), shown: after.filter((b) => b.who === 'user' && b.text === asked).length };
  };
  stub.rows = [];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
  await wait(500);
  const late = await turn('send order test', 'The reply came first.', true);
  precondition('the stand-in took the message and the reply landed while its 202 was still held', JSON.stringify(late.took) === '["send order test"]' && late.before.some((b) => b.who === 'assistant' && b.text === 'The reply came first.'), late);
  check('the 202 let go after the reply: your bubble comes before the reply, shown once, and marked sending only until the 202', late.mine >= 0 && late.theirs > late.mine && late.shown === 1 && late.before.find((b) => b.who === 'user' && b.text === 'send order test')?.sending === true && late.after[late.mine]?.sending === false, late);
  const early = await turn('send order control', 'The reply came after.', false);
  check('control: the 202 let go before the reply gives the same order, shown once', early.mine >= 0 && early.theirs > early.mine && early.shown === 1 && early.after[early.mine]?.sending === false, early);
  // Barkpark stored the message (its row claims your bubble), then the send's answer is lost, or comes
  // back unsure: the message is in the conversation, so it shows, no longer marked sending.
  const row = (r) => stub.streams.forEach((res) => res.write(`id: ${r.seq}\nevent: message\ndata: ${JSON.stringify(r)}\n\n`));
  const stored = async (asked, seq, hold) => {
    const h0 = stub.heldSends.length, s0 = stub.sent.length;
    // A send whose answer was lost gives its words back to the box: cleared, so they do not join the next.
    await ev(() => { const p = document.querySelector('.prompt'); p?.replaceChildren(); p?.dispatchEvent(new InputEvent('input', { bubbles: true })); });
    stub[hold] = true;
    await send(asked);
    await until(() => stub.heldSends.length > h0, 8000, 'the send on its way').catch(() => {});
    stub[hold] = false;
    row({ seq, role: 'user', source_markdown: asked, inserted_at: new Date().toISOString() });
    await wait(600);
    stub.heldSends.splice(h0).forEach((answer) => answer());
    await wait(1200);
    const after = await order();
    return { took: stub.sent.slice(s0).map((m) => m.content), after, mine: after.filter((b) => b.who === 'user' && b.text === asked) };
  };
  const lost = await stored('stored then lost', 9001, 'holdDrop');
  precondition('the stand-in took the message whose answer was lost', JSON.stringify(lost.took) === '["stored then lost"]', lost);
  check('its stored row came, then the send answer was lost: your message shows once, not marked sending', lost.mine.length === 1 && lost.mine[0].sending === false, lost);
  const unsure = await stored('stored then unsure', 9002, 'holdSend');
  check('its stored row came, then the send answered unsure (503): your message shows once, not marked sending', unsure.mine.length === 1 && unsure.mine[0].sending === false, unsure);
  const taken = await stored('stored then taken', 9003, 'holdTake');
  check('control: its stored row came, then the send answered 202: your message shows once, not marked sending', taken.mine.length === 1 && taken.mine[0].sending === false, taken);
}
