// A conversation stream that drops in the middle of a reply and opens again: what the bot said while
// it was down is lost, so the reply heard live has a hole in it. Before, that holed text landed as the
// reply, it never matched the stored row, and the next open added the whole row as a second bubble.
// Now the reopen drops the partial text and the stored row, asked for at the turn's end, lands it whole.
// Uses stub.rows, stub.streams (destroyed for a drop; a runtime event said while none is open is lost)
// and stub.opened.
export async function reconnectMidReply({ check, ev, open, base, say, until, wait, stub }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const replies = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].map((x) => x.textContent));
  // A drop: every conversation stream is cut, `lost` is said while none is open, and the page opens one again.
  // The extra stream that asks for the rows at a tail's end closes itself within 4 s: waited out first.
  const drop = async (lost) => {
    await until(() => stub.streams.length === 1, 6000, 'one stream open').catch(() => {});
    const o = stub.opened.length;
    stub.streams.forEach((r) => r.destroy());
    await until(() => stub.streams.length === 0, 3000, 'the streams to close').catch(() => {});
    if (lost) say('text_delta', { native: { delta: lost } });
    await until(() => stub.opened.length > o && stub.streams.length > 0, 10000, 'the stream to open again').catch(() => {});
    await wait(400);
  };
  const WHOLE = 'A fox woke up. It was hungry. It met a hen. They shared a pear. The end.';
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'tell me a story' }];
  await open(`${base}/`);
  await until(() => stub.streams.length > 0, 30000, 'the fresh page to open its stream').catch(() => {});
  await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 1, 8000, 'the stored message').catch(() => {});
  say('turn_started'); say('item_started', textItem);
  say('text_delta', { native: { delta: 'A fox woke up.' } }); say('text_delta', { native: { delta: ' It was hungry.' } });
  await wait(300);
  await drop(' It met a hen.');
  say('text_delta', { native: { delta: ' They shared a pear.' } }); say('text_delta', { native: { delta: ' The end.' } });
  say('item_completed', textItem);
  // As Barkpark: the row is stored at the turn's end and not sent to the streams already open.
  stub.rows.push({ seq: 2, role: 'assistant', source_markdown: WHOLE });
  say('turn_completed');
  await until(async () => (await replies()).length > 0, 6000, 'the reply').catch(() => {});
  await wait(800);
  const landed = await replies();
  await drop();
  await wait(800);
  const again = await replies();
  check('a stream that drops after turn_started and two text_deltas, opens again, then hears two more and turn_completed shows one bubble holding the whole stored reply, and still one after another drop', landed.length === 1 && landed[0] === WHOLE && again.length === 1 && again[0] === WHOLE, { landed, again });
  // Control: the same turn with no drop lands live as one bubble, and the stored row claims it.
  const next = 'Once more: a fox, a hen and a pear.';
  say('turn_started'); say('item_started', textItem);
  say('text_delta', { native: { delta: 'Once more:' } }); say('text_delta', { native: { delta: ' a fox,' } }); say('text_delta', { native: { delta: ' a hen' } }); say('text_delta', { native: { delta: ' and a pear.' } });
  say('item_completed', textItem);
  stub.rows.push({ seq: 3, role: 'assistant', source_markdown: next });
  say('turn_completed');
  await until(async () => (await replies()).length > 1, 5000, 'the next reply').catch(() => {});
  await drop();
  await wait(800);
  const control = await replies();
  check('control: the same turn with no drop lands as one bubble, and a drop after it adds none', control.length === 2 && control[0] === WHOLE && control[1] === next, { control });
}
