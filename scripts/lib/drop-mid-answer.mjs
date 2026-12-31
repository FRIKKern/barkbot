// The conversation's stream is cut while the bot answers, and the bot finishes before it is back (useConversation.ts).
// Before, the working line went at once, and the status said the bot had replied while only its first message was
// there; and that message then stood there twice, alone and in the whole answer (stored-row.ts unheard). Now the line
// stays until the answer is on the page, each part of it once, and the next turn is heard live.
// With a real EventSource, both ways back: its own reconnect (the rows after the last it heard), and five tries
// refused, then Listen again (a new stream: every older row again, then the answer). While the stream has given up
// there is no line, and nothing says the bot replied.
// Control: the first message is there before the drop and through it.
// Uses stub.rows, stub.streams (destroyed for the drop), stub.slow (the next connect waits), stub.refuseStreams and
// flip (the bot's state).
const FIRST = 'Let me look.', REST = 'Three files, all tidy.', NEXT = 'And the next one.';
const OLDER = Array.from({ length: 24 }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'assistant' : 'user', source_markdown: `earlier ${i + 1}` }));

export async function dropMidAnswer({ check, precondition, ev, open, base, say, flip, until, wait, stub }) {
  const item = (more) => ({ native: { params: { item: more } } });
  const message = (words) => { say('item_started', item({ type: 'text' })); say('text_delta', { native: { delta: words } }); say('item_completed', item({ type: 'text' })); };
  const look = () => ev(() => {
    const line = document.querySelector('.working');
    return { replies: [...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].map((x) => x.textContent).filter((x) => !x.startsWith('earlier')), line: line && !line.classList.contains('leaving') ? line.querySelector('.work-label')?.textContent ?? '' : null, status: document.querySelector('.sr-status')?.textContent ?? null, error: document.querySelector('.chat-error')?.textContent ?? null, early: window.__early ?? null };
  });
  const older = stub.refuseStreams;
  for (const way of ['its own reconnect', 'five tries, then Listen again']) {
    stub.rows = [...OLDER, { seq: 25, role: 'user', source_markdown: 'tidy the folder' }];
    await open(`${base}/`);
    await until(() => stub.streams.length > 0, 30000, 'the page to open its stream').catch(() => {});
    await until(async () => (await ev(() => document.querySelectorAll('.bubble').length)) === 25, 8000, 'the stored messages').catch(() => {});
    const sid = stub.opened.at(-1), was = stub.stateBy.get(sid);
    try {
      flip(sid, 'working');
      say('turn_started'); message(FIRST);
      say('item_started', item({ type: 'tool_use', name: 'Bash', input: { command: 'ls', description: 'Listing the folder' } }));
      await until(async () => (await look()).line === 'Listing the folder', 5000, 'the working line').catch(() => {});
      const before = await look();
      precondition('the bot is answering: its first message is there and the working line names a tool', before.line === 'Listing the folder' && before.replies.join('|') === FIRST, before);
      // From here every "replied" the status says is noted, with whether the answer was on the page as it said so.
      await ev((rest) => {
        window.__early = [];
        const status = document.querySelector('.sr-status');
        const note = () => { if (/ replied$/.test(status.textContent)) window.__early.push([...document.querySelectorAll('.bubble-text')].some((b) => b.textContent.includes(rest))); };
        new MutationObserver(note).observe(status, { childList: true, characterData: true, subtree: true });
      }, REST);
      const again = way !== 'its own reconnect';
      if (again) stub.refuseStreams = 99; else stub.slow.add(sid);
      stub.streams.forEach((r) => r.destroy());
      await until(() => stub.streams.length === 0, 3000, 'the stream to close').catch(() => {});
      await wait(300);
      stub.rows.push({ seq: 26, role: 'assistant', source_markdown: `${FIRST}\n\n${REST}` });
      flip(sid, 'idle');
      await wait(1500);
      const down = await look();
      check(`${way}: the stream is cut while the bot answers, and the bot finishes: the working line stays, and nothing says it replied`, down.line !== null && / is working$/.test(down.status ?? '') && down.replies.join('|') === FIRST && down.early.length === 0, { before, down });
      if (again) {
        await until(async () => /stopped listening/.test((await look()).error ?? ''), 45000, 'the stopped-listening line').catch(() => {});
        await wait(600);
        const gone = await look();
        check('the stream gives up: the working line goes, and still nothing says the bot replied', gone.line === null && gone.status === '' && gone.early.length === 0, gone);
        stub.refuseStreams = 0;
        await ev(() => document.querySelector('.chat-listen')?.click());
      } else stub.slow.delete(sid);
      await until(async () => { const l = await look(); return l.line === null && l.replies.join(' ').includes(REST); }, 15000, 'the answer').catch(() => {});
      await wait(500);
      const after = await look();
      check(`${way}: the answer is there once, each part in its order, the line is gone, and "replied" was never said before it`, after.replies.join('|') === `${FIRST}|${REST}` && after.line === null && / replied$/.test(after.status ?? '') && after.early.length > 0 && after.early.every(Boolean), { down, after });
      // The next turn, heard live: its message lands before the turn ends.
      // The bot's state and its words come on two streams, and the line waits for the state. So both are waited for, and the
      // page times how long the words stood there without the line. No line was up before (`after`), so a line is this turn's.
      await ev((next) => {
        const seen = window.__nextTurn = { words: null, both: null };
        const note = () => {
          if ([...document.querySelectorAll('.bubble[data-role="assistant"] .bubble-text')].at(-1)?.textContent !== next) return;
          seen.words ??= performance.now();
          if (document.querySelector('.working:not(.leaving)')) seen.both ??= performance.now();
        };
        new MutationObserver(note).observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      }, NEXT);
      flip(sid, 'working');
      say('turn_started'); message(NEXT);
      const seen = () => ev(() => window.__nextTurn);
      await until(async () => (await seen()).both !== null, 5000, 'the next message and its line, live').catch(() => {});
      const { words, both } = await seen();
      console.log(`  ${way}: ${words === null ? 'the next words never came' : both === null ? 'the words came, and no working line within 5 s' : `the working line came ${Math.round(both - words)} ms after the words`}`);
      const live = await look();
      check(`${way}: the next turn is heard live`, live.replies.at(-1) === NEXT && live.line !== null, live);
      stub.rows.push({ seq: 27, role: 'assistant', source_markdown: NEXT });
      say('turn_completed');
    } finally {
      stub.slow.delete(sid);
      stub.refuseStreams = older;
      flip(sid, 'idle');
      if (was === undefined) stub.stateBy.delete(sid); else stub.stateBy.set(sid, was);
    }
  }
}
