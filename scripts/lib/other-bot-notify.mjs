// A bot that is not open ending its turn in the background raises its own desktop notification
// (routes/index.tsx's turn-end preview read; chat/notify.ts). Before, only the open bot's replies
// notified, so a long task left on another bot ended silently. `first` is open; a stub Notification
// (granted) and a stub document.hasFocus go in after the page loads. `second` gains a stored reply,
// then the fleet stream says working, then idle. Control first: the window focused, a new reply,
// no notification. Then the window without focus: one, titled with `second`'s name over the reply's
// words; a click on it opens `second`. Its preview reads (any ?since= that asks for rows) are counted at the stand-in.
// The very same words said again are a new reply, and tell once more: before, only other words did. A turn that ends with your own
// message as the last one there tells nothing: before, your words came as the bot's. Its answer, stored a moment later, tells.
// Opened in the middle of a turn, `second`'s page does not hear its answer live: that is told too, once. Before, nobody told it.
export async function otherBotNotify({ check, precondition, ev, open, base, until, wait, live, flip, stub, first, second }) {
  const stubs = (focused) => ev((f) => {
    window.__notes = [];
    window.__focused = f;
    document.hasFocus = () => window.__focused;
    class Note {
      constructor(title, o = {}) {
        this.rec = { title, body: o.body ?? null, tag: o.tag ?? null };
        window.__notes.push(this.rec);
        (window.__noteObjs ??= []).push(this);
      }
      close() {}
    }
    Note.permission = 'granted';
    Note.requestPermission = () => Promise.resolve('granted');
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Note });
  }, focused);
  const notes = () => ev(() => window.__notes ?? null);
  const kept = stub.rowsBy.get(second.session);
  const reads = () => stub.rowReads.filter((r) => r.id === second.session).length;
  const store = (role, words) => {
    const rows = stub.rowsBy.get(second.session);
    stub.rowsBy.set(second.session, [...rows, { ...rows.at(-1), seq: Math.max(...rows.map((r) => r.seq)) + 1, role, source_markdown: words }]);
  };
  const endTurn = async (words, role = 'assistant') => {
    store(role, words);
    const r0 = reads();
    flip(second.session, 'working');
    await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
    flip(second.session, 'idle');
    await until(async () => reads() > r0, 5000, `${second.name}'s line read again`).catch(() => {});
    await wait(500);
    return reads() - r0;
  };

  await open(`${base}/?bot=${first.id}`);
  await until(async () => (await live()).header === first.name, 15000, `${first.name}'s page`).catch(() => {});
  await wait(1500);
  precondition(`${first.name}'s page is open and ${second.name} has a conversation`, (await live()).header === first.name && Array.isArray(kept) && kept.length > 0, { header: (await live()).header });

  // Control: the window has focus; a new reply from the other bot shows no notification.
  await stubs(true);
  const seenReads = await endTurn('Seen while you were here.');
  const seen = { reads: seenReads, notes: await notes() };
  check(`control: with ${first.name} open and the window focused, ${second.name} working then idle with a new stored reply shows no notification`,
    seen.reads === 1 && Array.isArray(seen.notes) && seen.notes.length === 0, seen);

  // Another device can get NO_TURN while Bea is still at work. Only a confirmed
  // idle should read her new answer. Neither a second unknown nor a second idle repeats it.
  const beforeMute = await ev(() => localStorage.getItem('barkbot.mutedBots'));
  const mute = (value) => ev((value) => {
    const key = 'barkbot.mutedBots';
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    window.dispatchEvent(new StorageEvent('storage', { key }));
  }, value);
  try {
    for (const muted of [false, true]) {
      await mute(JSON.stringify(muted ? [second.id] : []));
      await stubs(false);
      const start = reads(), words = muted ? 'A quiet answer.' : 'Confirmed after a pause.';
      const label = (state = '') => second.name + state + (muted ? ', Alerts off' : '');
      flip(second.session, 'working');
      await until(async () => (await live()).tiles.includes(label(', Working')), 5000, 'Bea working before unknown');
      flip(second.session, 'unknown');
      await until(async () => (await live()).tiles.includes(label(', Unread activity')), 5000, 'Bea no longer shown working');
      flip(second.session, 'unknown');
      await wait(200);
      const pending = { reads: reads() - start, notes: await notes() };
      store('assistant', words);
      flip(second.session, 'idle');
      flip(second.session, 'idle');
      await until(() => reads() > start, 5000, 'the confirmed end read').catch(() => {});
      await wait(500);
      const done = { reads: reads() - start, notes: await notes() };
      check(`unknown leaves Bea's answer pending, then idle reads once and ${muted ? 'respects mute' : 'alerts once'}`,
        !pending.reads && !pending.notes.length && done.reads === 1 && (muted ? !done.notes.length :
          done.notes.length === 1 && done.notes[0].title === second.name && done.notes[0].body === words), { pending, done });
      await ev(() => { window.__focused = true; window.dispatchEvent(new Event('focus')); });
      await until(async () => (await live()).tiles.includes(label()), 5000, 'Bea clear again');
    }
  } finally {
    await mute(beforeMute);
    stub.rowsBy.set(second.session, kept);
    flip(second.session, 'idle');
  }

  // The window without focus (BarkBot behind another app): one, the other bot's name over its reply.
  await stubs(false);
  const awayReads = await endTurn('The **long** task is done.\nMore below.');
  const away = { reads: awayReads, header: (await live()).header, notes: await notes() };
  check(`with ${first.name} open and the window without focus, ${second.name} working then idle with a stored reply shows one notification titled ${second.name} over that reply's words`,
    away.reads === 1 && away.header === first.name && away.notes?.length === 1 && away.notes[0].title === second.name && away.notes[0].body === 'The long task is done. More below.', away);

  // The same words again: a new message all the same.
  await endTurn('The **long** task is done.\nMore below.');
  const same = await notes();
  check(`${second.name} says the very same words in a new reply: a second notification over them`,
    same?.length === 2 && same[1].title === second.name && same[1].body === same[0].body && same[1].tag === same[0].tag, { same });

  // Your own message is the last one there as the turn ends: nothing is told, till the answer is stored.
  const ownReads = await endTurn('Book the room, please.', 'user');
  const own = { reads: ownReads, notes: await notes() };
  store('assistant', 'The room is booked.');
  await until(async () => (await notes()).length > own.notes.length, 5000, `${second.name}'s answer, stored late, to be told`).catch(() => {});
  const late = (await notes()).slice(own.notes.length);
  check(`${second.name}'s turn ends with your own message the last one stored: it is not told as hers (it was read)`,
    own.reads >= 1 && own.notes.length === same.length && ![...own.notes, ...late].some((n) => /Book the room/.test(n.body ?? '')), own);
  check(`her answer, stored a moment after the turn's end, is told once`, late.length === 1 && late[0].title === second.name && late[0].body === 'The room is booked.', { late });

  // A click on it opens the other bot. She is at work on her next answer by then: her page opens in the middle of that turn.
  flip(second.session, 'working');
  await until(async () => (await live()).tiles.includes(`${second.name}, Working`), 5000, `${second.name}'s Working`).catch(() => {});
  await ev(() => { const n = window.__noteObjs?.at(-1); n?.onclick?.(); });
  await until(async () => (await live()).header === second.name, 10000, `${second.name}'s page`).catch(() => {});
  const picked = { header: (await live()).header, bot: await ev(() => new URLSearchParams(location.search).get('bot')) };
  check(`a click on ${second.name}'s notification opens ${second.name}`, picked.header === second.name && picked.bot === second.id, picked);

  // The rest of that turn is heard, not its start, so its answer comes as a stored row: told all the same, once.
  const hers = () => stub.streams.filter((s) => s.sid === second.session);
  const say = (kind, more = {}) => hers().forEach((s) => s.write(`event: runtime\ndata: ${JSON.stringify({ kind, ...more })}\n\n`));
  const bubbles = () => ev(() => [...document.querySelectorAll('.bubble[data-role="assistant"]')].map((b) => b.textContent));
  const has = (words) => until(async () => (await bubbles()).some((b) => b.includes(words)), 8000, `"${words}" on ${second.name}'s page`).then(() => true, () => false);
  await until(() => hers().length > 0, 5000, `${second.name}'s stream`).catch(() => {});
  await has('The room is booked.');
  await stubs(false);
  say('text_delta', { native: { delta: 'of a long answer.' } });
  await wait(100);
  store('assistant', 'The end of a long answer.');
  say('turn_completed');
  flip(second.session, 'idle');
  const landed = await has('The end of a long answer.');
  await until(async () => (await notes()).length > 0, 3000, 'the answer to be told').catch(() => {});
  await wait(500);
  const tail = { header: (await live()).header, landed, notes: await notes() };
  check(`${second.name} opened in the middle of her turn, the window without focus: her answer is on the page and is told once`,
    tail.header === second.name && landed && tail.notes.length === 1 && tail.notes[0].title === second.name && tail.notes[0].body === 'The end of a long answer.', tail);

  // Control: her next turn is heard from its start, and told as it is heard: the read at its end does not tell it again.
  await stubs(false);
  const r1 = reads();
  flip(second.session, 'working');
  await wait(300);
  say('turn_started'); say('text_delta', { native: { delta: 'Heard as it came.' } }); say('item_completed', { native: { params: { item: { type: 'text' } } } });
  const heard = await has('Heard as it came.');
  store('assistant', 'Heard as it came.');
  say('turn_completed');
  flip(second.session, 'idle');
  await until(async () => reads() > r1, 5000, `${second.name}'s line read again`).catch(() => {});
  await wait(500);
  const whole = { heard, reads: reads() - r1, notes: await notes() };
  check(`control: her next answer, heard from its start, is told once, and not again when her line is read at the turn's end`,
    heard && whole.reads >= 1 && whole.notes.length === 1 && whole.notes[0].body === 'Heard as it came.', whole);
  stub.rowsBy.set(second.session, kept);
}
