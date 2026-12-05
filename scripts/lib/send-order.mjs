// Your message sits above the bot's reply even when Barkpark's answer to the send (202) comes after
// the reply's events. Before, your bubble landed only on the 202: a reply heard first landed, and
// your message was put under it. Now it is in place, marked sending, before the send is answered.
// Uses stub.holdTake (Barkpark takes the message, its 202 waits in stub.heldSends) and say().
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
}
