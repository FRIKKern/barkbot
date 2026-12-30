// A second device's question is read separately at turn_started. Let the live reply beat that read.
export async function findStay({ check, precondition, ev, open, base, until, stub, page, key, say }) {
  const item = { native: { params: { item: { type: 'text' } } } };
  const read = () => ev(() => {
    const log = document.querySelector('.transcript'), view = log.getBoundingClientRect();
    const rows = [...log.querySelectorAll('.bubble-text')], reply = rows.at(-1);
    const question = log.querySelector('[data-key="seq-33"] .bubble-text');
    const reg = window.Highlight && CSS.highlights;
    const all = reg ? [...(reg.get('find') ?? [])] : [...log.querySelectorAll('.find-mark')];
    const ring = reg ? [...(reg.get('find-current') ?? [])] : [...log.querySelectorAll('.find-current')];
    const on = (row, hit) => !!row?.contains(hit instanceof Range ? hit.startContainer : hit);
    const oak = (hit) => (hit instanceof Range ? hit.toString() : hit.textContent) === 'oak';
    const r = ring[0]?.getBoundingClientRect();
    return {
      rows: rows.length, reply: reply?.textContent, id: reply?.closest('[data-key]')?.dataset.key,
      question: question?.textContent, above: !!question && rows.at(-2) === question,
      count: document.querySelector('.find-count')?.textContent, field: document.activeElement?.matches('.find-field'),
      focus: document.activeElement?.dataset.key, bar: !!document.querySelector('.find-bar'),
      hits: all.length, inReply: all.some((h) => on(reply, h) && oak(h)), inQuestion: all.some((h) => on(question, h) && oak(h)),
      current: ring.length === 1 && oak(ring[0]) && (on(reply, ring[0]) ? 'reply' : on(question, ring[0]) ? 'question' : null),
      rings: ring.length, visible: !!r && r.height > 0 && r.top >= view.top + 96 && r.bottom <= view.bottom,
      y: reply?.getBoundingClientRect().top, scroll: log.scrollTop, gap: log.scrollHeight - log.clientHeight - log.scrollTop,
      moves: window.__findStay.moves, wrapped: !!log.querySelector('mark.find-current'),
    };
  });
  const find = async () => {
    await ev(() => window.dispatchEvent(new Event('barkbot:find')));
    await until(async () => (await read()).field, 10000, 'focus in Find');
  };
  const rows = stub.rows, fleet = stub.fleet;
  for (const wrapped of [false, true]) {
    const mode = wrapped ? 'marks' : 'highlights', prior = new Set(stub.streams);
    let held, started = false;
    try {
      stub.fleet = null;
      stub.rows = Array.from({ length: 32 }, (_, i) => ({
        seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `Earlier message ${i + 1} about the weather.`,
      }));
      await open(`${base}/`);
      const fresh = () => stub.streams.find((s) => !prior.has(s));
      await until(async () => fresh() && await ev(() => document.querySelectorAll('.transcript .bubble-text').length === 32),
        30000, 'a new stream and sixteen answered turns');
      await ev((wrap) => {
        if (!window.Highlight || !CSS.highlights) throw Error('Both marking paths require a highlight registry here');
        const state = window.__findStay = { highlight: window.Highlight, moves: 0 };
        state.move = () => state.moves++;
        window.addEventListener('barkbot:match', state.move);
        if (wrap) window.Highlight = undefined;
        document.querySelector('.transcript').focus({ preventScroll: true });
      }, wrapped);
      const empty = await read();
      precondition('no reply, question or old search', !empty.bar && !empty.hits && !empty.rings && !empty.question &&
        empty.reply === 'Earlier message 32 about the weather.', empty);
      await find();
      const sid = fresh().sid;
      precondition('the conversation can read history', !!sid && !stub.slow.has(sid), { sid });
      stub.slow.add(sid);
      held = sid;
      stub.rows = [...stub.rows, { seq: 33, role: 'user', source_markdown: 'Which oak?' }];
      started = true;
      say('turn_started'); say('item_started', item);
      say('text_delta', { native: { delta: 'Red oak.' } }); say('item_completed', item);
      await until(async () => (await read()).reply === 'Red oak.', 10000, 'the live reply');
      const blank = await read();
      precondition('Find is empty and focused over the reply', blank.field && blank.count === '' && !blank.hits && !blank.rings && !blank.moves, blank);
      await page.send('Input.insertText', { text: 'oak' });
      await until(async () => (await read()).count === '1 of 1', 10000, 'the first count');
      const first = await read();
      precondition(`${mode}: oak ringed in the live reply alone, in sight at the end`,
        first.rows === 33 && first.id && !first.question && first.count === '1 of 1' && first.hits === 1 && first.inReply &&
        first.current === 'reply' && first.wrapped === wrapped && first.visible && first.scroll > 0 && Math.abs(first.gap) <= 1 && first.moves === 1, first);
      stub.slow.delete(held);
      held = undefined;
      await until(async () => {
        const s = await read();
        return s.above && s.question === 'Which oak?' && s.hits === 2 && s.count?.endsWith(' of 2');
      }, 15000, 'the late question above the reply and both hits counted');
      const both = await read();
      check(`${mode}: the same oak is now 2 of 2, with no second trip to it`,
        both.count === '2 of 2' && both.rows === 34 && both.id === first.id && both.current === 'reply' && both.inQuestion &&
        both.inReply && both.wrapped === wrapped && both.visible && both.moves === first.moves && Math.abs(both.y - first.y) <= 1, { first, both });
      precondition('Find still has focus', both.field, both);
      await key('Escape');
      await until(async () => { const s = await read(); return !s.bar && !s.hits && !s.rings; }, 10000, 'Find and both marks gone');
      const closed = await read();
      check(`${mode}: Escape focuses the reply where it stood`, closed.focus === first.id && Math.abs(closed.y - first.y) <= 1, closed);

      // Reopening resets to the question. Remove just its hit and require a fresh mark on the reply.
      await find();
      await until(async () => { const s = await read(); return s.count === '1 of 2' && s.current === 'question'; }, 10000, 'the first oak on reopening');
      await ev(() => {
        const q = document.querySelector('[data-key="seq-33"] .bubble-text'), copy = q.cloneNode(false);
        copy.textContent = 'Which tree?';
        window.__findStay.restore = () => copy.replaceWith(q);
        q.replaceWith(copy);
      });
      await until(async () => (await read()).count === '1 of 1', 10000, 'one remaining match');
      const left = await read();
      check(`${mode}: the selected word is gone, Find falls back to the remaining reply`,
        left.question === 'Which tree?' && left.hits === 1 && left.current === 'reply' && left.id === first.id && left.inReply, left);
    } finally {
      if (held) stub.slow.delete(held);
      stub.rows = rows;
      stub.fleet = fleet;
      if (started) say('turn_completed');
      await ev(() => {
        const state = window.__findStay;
        if (!state) return;
        state.restore?.();
        window.removeEventListener('barkbot:match', state.move);
        document.querySelector('.find-close')?.click();
        window.Highlight = state.highlight;
        delete window.__findStay;
      });
    }
  }
}
