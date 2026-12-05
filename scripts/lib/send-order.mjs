// Your message sits above the bot's reply even when Barkpark's answer to the send (202) comes after
// the reply's events: its bubble takes its place before the send is answered, and shows once it is
// taken (the oracle's own bubble comes with the 202, Gate B). Before, it was appended on the 202,
// under a reply that had already landed. Control: the 202 before the reply gives the same order.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside sendAgain).
const textItem = { native: { params: { item: { type: 'text' } } } };

export async function sendOrder({ check, precondition, ev, say, until, wait, stub, page, key }) {
  const idle = () => until(() => ev(() => !document.querySelector('.working')), 3000, 'the line to go').catch(() => {});
  // Where the bubble holding `mine` sits against the reply holding `theirs`: 'above', 'below', or what is missing.
  const order = (mine, theirs) => ev(([m, t]) => {
    const find = (role, w) => [...document.querySelectorAll(`.bubble[data-role="${role}"]`)].find((b) => b.textContent.includes(w));
    const u = find('user', m), a = find('assistant', t);
    if (!u || !a) return u ? 'no reply' : a ? 'no own bubble' : 'neither';
    return u.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING ? 'above' : 'below';
  }, [mine, theirs]);
  const shownOwn = (w) => ev((x) => [...document.querySelectorAll('.bubble[data-role="user"]')].filter((b) => b.textContent.includes(x)).length, w);
  const reply = async (words) => {
    say('turn_started'); say('item_started', textItem);
    say('text_delta', { native: { delta: words } });
    say('item_completed', textItem); say('turn_completed');
    await until(() => ev((w) => [...document.querySelectorAll('.bubble[data-role="assistant"]')].some((b) => b.textContent.includes(w)), words), 5000, 'the reply').catch(() => {});
  };
  // One round: `words` go with the stand-in holding the 202; `early` answers it before the reply streams.
  const round = async (words, answer, early) => {
    await idle();
    const h0 = stub.heldSends.length, s0 = stub.sent.length;
    stub.holdTake = true;
    await ev(() => document.querySelector('.prompt').focus());
    await page.send('Input.insertText', { text: words }); await key('Enter');
    await until(() => stub.heldSends.length > h0, 10000, 'the send held').catch(() => {});
    stub.holdTake = false;
    const taken = stub.sent.slice(s0).some((m) => m.content === words);
    precondition(`the stand-in took ${words} and holds its answer`, taken && stub.heldSends.length > h0, { taken, held: stub.heldSends.length - h0 });
    const release = async () => {
      stub.heldSends.splice(h0).forEach((go) => go());
      await until(async () => (await shownOwn(words)) > 0, 5000, 'the own bubble').catch(() => {});
    };
    let before = null;
    if (early) await release();
    await reply(answer);
    if (!early) { before = await shownOwn(words); await release(); }
    await wait(300);
    const r = { order: await order(words, answer), shown: await shownOwn(words), before };
    await idle();
    return r;
  };

  const late = await round('send order test', 'the reply to send order test', false);
  check("with the stand-in holding the send's answer, send order test, then a reply streams and completes, then the 202: your bubble shows once, above the reply in the DOM (not shown before the 202, as the oracle's comes with it)", late.order === 'above' && late.shown === 1 && late.before === 0, late);
  const early = await round('send order control', 'the reply to send order control', true);
  check('control: the 202 released before the reply gives the same order, your bubble once and above the reply', early.order === 'above' && early.shown === 1, early);
}
