// The transcript can be pinned to its end and still jump 49 px twice. Watch the last message as the working
// line comes, then the answer as it goes. Use the turn's foot for position (the bubble slides in by 12),
// the bubble itself for clearance. The last stored message is the question so no send can start a second turn.
const question = 'How does the garden grow?';
const parts = ['First.', 'Second.', 'Last.'].map((start) => start + ' A long answer fills the window and goes on below it.'.repeat(20));
const text = { native: { params: { item: { type: 'text' } } } };

export async function stillFrames({ check, precondition, ev, open, base, until, stub, say, flip, session }) {
  const rows = stub.rowsBy.get(session), state = stub.stateBy.get(session), fleet = stub.fleet;
  const old = new Set([...stub.streams, ...stub.fleets]);
  const history = Array.from({ length: 30 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Earlier message ${i + 1}.` }));
  history.push({ seq: history.length + 1, role: 'user', source_markdown: question });
  const drawn = (n, working) => until(() => ev((n, working) => {
    const f = window.__turnFrames.seen.at(-1);
    return f?.n === n && f.right && f.working === working && (!working || n > 0 || f.shown);
  }, n, working), 15000, `${n} parts with the working line ${working ? 'there' : 'absent'}`);
  try {
    stub.rowsBy.set(session, history); stub.fleet = 'idle'; stub.stateBy.set(session, 'idle');
    await open(`${base}/`);
    await until(() => stub.streams.some((s) => s.sid === session && !old.has(s)) && stub.fleets.some((s) => !old.has(s)), 15000, 'both fresh streams');
    await until(() => ev((q) => [...document.querySelectorAll('.transcript .bubble-text')].at(-1)?.textContent === q, question), 15000, 'the stored question');
    await ev(async (count, words) => {
      await document.fonts.ready;
      const seen = [], ch = new MessageChannel();
      let id;
      // Read after each frame. A missing conversation or box must fail even if it comes back.
      ch.port1.onmessage = () => {
        const log = document.querySelector('.convo > .transcript'), box = document.querySelector('.convo > .composer-wrap .composer')?.getBoundingClientRect();
        if (!log || !box?.height) return void seen.push({ right: false });
        const rows = [...log.querySelectorAll('.turn')].slice(count - 1), line = log.querySelector('.working'), at = line?.getBoundingClientRect();
        const n = rows.length - 1, feet = rows.map((r) => r.getBoundingClientRect().bottom);
        const right = n >= 0 && n < words.length && rows.every((r, i) => r.querySelector('.bubble-text')?.textContent === words[i]);
        const clear = !line || (at.height > 0 && at.top >= rows.at(-1)?.querySelector('.bubble')?.getBoundingClientRect().bottom && at.bottom <= box.top);
        const shown = !!line && getComputedStyle(line).opacity === '1' && line.querySelector('.work-label')?.textContent === 'Looking';
        seen.push({ n, right, working: !!line, shown, clear, feet, box: box.top, gap: log.scrollHeight - log.clientHeight - log.scrollTop });
      };
      const frame = () => { ch.port2.postMessage(0); id = requestAnimationFrame(frame); };
      window.__turnFrames = { seen, stop() { cancelAnimationFrame(id); ch.port1.close(); ch.port2.close(); } };
      frame();
    }, history.length, [question, ...parts]);
    await drawn(0, false);
    const before = await ev(() => window.__turnFrames.seen.at(-1));
    precondition('the question stands at the end of a scrolling conversation', before.feet[0] > 0 && Math.abs(before.gap) < 1 && await ev(() => document.querySelector('.transcript').scrollTop > 0), before);
    flip(session, 'working'); say('turn_started'); say('status', { native: { label: 'Looking' } });
    await drawn(0, true);
    for (const [i, delta] of parts.entries()) {
      say('item_started', text); say('text_delta', { native: { delta } }); say('item_completed', text);
      await drawn(i + 1, true);
    }
    say('turn_completed'); flip(session, 'idle');
    await drawn(parts.length, false);
    const seen = await ev(() => window.__turnFrames.seen), after = seen.at(-1);
    const starts = seen.filter((f, i) => f.working && !seen[i - 1]?.working);
    const landed = parts.map((_, i) => seen.find((f) => f.working && f.n === i + 1));
    precondition('work began before the answer, three parts landed and the line went', starts[0]?.n === 0 && landed.every(Boolean) && after.n === parts.length && !after.working && after.feet[0] < 0, { starts, landed, after });
    const shifted = seen.find((f) => f.n === 0 && Math.abs(f.feet[0] - before.feet[0]) > 1);
    const bad = seen.find((f, i) => !f.right || !f.clear || f.box !== before.box || Math.abs(f.gap) >= 1 || (i && f.n < seen[i - 1].n));
    check('work comes once without moving the question and stays clear of the words and box on every frame', starts.length === 1 && !shifted && !bad, { before, starts, shifted, bad });
    // Every earlier row can only go up as new parts land. The final one cannot move either way, even for one frame.
    const low = [], last = landed.at(-1).feet.at(-1);
    const moved = seen.find((f) => !f.right || f.feet.some((y, i) => {
      low[i] = Math.min(low[i] ?? y, y);
      return y > low[i] + 1 || (i === parts.length && Math.abs(y - last) > 1);
    }));
    check('the answer grows upwards and stays where it landed when work ends', !moved, { landed, moved, after });
  } finally {
    stub.fleet = fleet;
    if (rows === undefined) stub.rowsBy.delete(session); else stub.rowsBy.set(session, rows);
    if (state === undefined) stub.stateBy.delete(session); else stub.stateBy.set(session, state);
    await ev(() => { window.__turnFrames?.stop(); delete window.__turnFrames; });
  }
}
