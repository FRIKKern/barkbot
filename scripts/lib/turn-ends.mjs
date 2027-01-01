// A turn Barkpark ends as turn_interrupted (a Stop from another client or the API) or turn_failed:
// the working line goes as it does after turn_completed, the text so far lands as a bubble, and a
// failed turn shows its error line until the next turn_started.
export async function turnEnds({ check, ev, say, until, wait, line, replies }) {
  const textItem = { native: { params: { item: { type: 'text' } } } };
  const errLine = () => ev(() => document.querySelector('.chat-error')?.textContent ?? null);
  const goneIn = async (ms) => { const t0 = Date.now(); const ok = await until(async () => (await line()) === null, ms, 'the line to go').then(() => true, () => false); return ok ? Date.now() - t0 : null; };
  // One turn: starts, writes `words`, then ends with `kind`. Answers how long the line took to go.
  const turn = async (words, kind, data) => {
    await goneIn(3000);
    const n = (await replies()).length;
    say('turn_started'); say('item_started', textItem);
    await until(async () => (await line()) !== null, 3000, 'the working line').catch(() => {});
    if (words) say('text_delta', { native: { delta: words } });
    await wait(300);
    const shown = (await line()) !== null;
    say(kind, data);
    const ms = await goneIn(1000);
    await until(async () => (await replies()).length > n, 2000, 'the text to land').catch(() => {});
    const r = await replies();
    return { shown, ms, landed: r.length > n ? r[r.length - 1] : null };
  };
  const done = await turn('', 'turn_completed');
  check('control: a turn_completed takes the working line away within 1 s', done.shown && done.ms !== null, done);
  const cut = await turn('stopped part way', 'turn_interrupted');
  check('a turn_interrupted takes the working line away within 1 s and lands the text before it', cut.shown && cut.ms !== null && cut.landed === 'stopped part way', cut);
  const failed = { ...(await turn('half a reply', 'turn_failed', { error: 'The model gave up on purpose' })), line: await errLine() };
  check('a turn_failed takes the working line away within 1 s, lands the text before it and shows its error line', failed.shown && failed.ms !== null && failed.landed === 'half a reply' && /gave up on purpose/.test(failed.line ?? ''), failed);
  const status = await ev(() => document.querySelector('.transcript .sr-status')?.textContent);
  check('a failed fragment is announced as stopped', failed.landed === 'half a reply' && status?.endsWith(' stopped'), { status, failed });
  say('turn_started');
  await until(async () => (await errLine()) === null, 3000, 'the error line to go').catch(() => {});
  const after = await errLine();
  say('turn_completed');
  check('the next turn_started clears a turn_failed\'s error line', after === null, { after });
}
