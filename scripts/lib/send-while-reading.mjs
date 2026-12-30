// Send in Composer.tsx waits for a file being read. An edit or a new attachment ends that request, even if the
// person presses Send again before the read ends. Moving to Go to bot leaves the send queued
// and the focus in Bot name. Live page, stand-in Barkpark (behaviour.mjs).
export async function sendWhileReading({ check, precondition, ev, open, base, until, page, key, stub, session, host }) {
  const ID = '00000000-0000-4000-8000-0000000003b7';
  const changed = 'Your message changed, so it was not sent. Send it again.';
  const long = 'x'.repeat(4001);
  const fixture = { hosts: host(true), fleet: null, rows: [], prefs: new Map(), sessions: [session(ID)], opened: [], pictures: new Map(), idem: new Map(), sent: [], uploads: [], keyed: [], to: [] };
  const was = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
  const seen = () => ev(() => {
    const box = document.querySelector('.convo > .composer-wrap'), p = box?.querySelector('.prompt');
    const status = box?.querySelector('.composer-quiet[role=status]'), rect = status?.getBoundingClientRect();
    const card = box?.querySelector('.attach-file[aria-label="note.txt"]');
    const undo = box?.querySelector('.composer-undo button'), send = box?.querySelector('.round-send');
    const dialog = document.querySelector('[role=dialog][aria-label="Go to bot"]');
    const field = dialog?.querySelector('[role=combobox][aria-label="Bot name"]');
    return {
      words: p?.innerText.trim() ?? null, focus: document.activeElement === p,
      dialog: !!dialog, name: field?.value, inName: !!field && document.activeElement === field,
      onPage: document.activeElement === document.body, onSend: !!send && document.activeElement === send,
      canSend: send?.getAttribute('aria-label') === 'Send message' && !send.disabled,
      onTranscript: !!document.activeElement?.matches('.convo .transcript'),
      spare: !!box?.querySelector('.attach-file:not([data-read]) [aria-label="Remove spare.txt"]'),
      undo: !!undo, onUndo: !!undo && document.activeElement === undo, fromUndo: window.__readingNote?.fromUndo,
      bubbles: document.querySelectorAll('.transcript .bubble-user').length,
      delivered: document.querySelectorAll('.transcript .bubble-user:not([data-sending])').length,
      count: box?.querySelectorAll('.attach-pic, .attach-file').length,
      reading: card?.dataset.read === 'reading', ready: !!card && !card.hasAttribute('data-read'),
      pasted: !!box?.querySelector('.attach-file[aria-label="Pasted text.txt"]:not([data-read])'),
      note: box?.querySelector('.composer-refused')?.textContent ?? '',
      busy: send?.getAttribute('aria-busy') === 'true',
      line: status?.textContent ?? null, visible: !!rect?.height && rect.top >= 0 && rect.bottom <= innerHeight && status.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      notices: window.__readingNote?.notices, held: !!window.__readingNote?.release,
    };
  });
  const type = (text) => page.send('Input.insertText', { text });
  const press = () => ev(() => document.querySelector('.convo > .composer-wrap .round-send[aria-label="Send message"]').click());
  const transcript = () => ev(() => document.querySelector('.convo .transcript').focus());
  const release = () => ev(() => window.__readingNote.release());
  const empty = (box) => box.words === '' && box.count === 0 && !box.busy && box.line === '';
  const stayed = (box) => box.words === 'see th' && box.focus && box.count === 1 && !box.busy && box.line === changed && box.visible && box.notices.length === 1 && box.notices[0] === changed;
  const run = async (how) => {
    const edit = how === 'before' || how === 'after', slow = how !== 'fast', fromLog = how === 'transcript';
    const paste = how === 'paste', refused = how === 'refused';
    // A fresh page so the previous turn's end need not race the next Enter.
    const openedAt = stub.opened.length;
    const s = stub.sent.length, u = stub.uploads.length, k = stub.keyed.length;
    const counts = () => ({ uploads: stub.uploads.length - u, requests: stub.keyed.length - k, sent: stub.sent.length - s });
    const none = () => !Object.values(counts()).some(Boolean);
    await open(`${base}/`);
    await until(() => stub.opened.slice(openedAt).includes(ID), 15000, 'the conversation to open');
    await until(async () => empty(await seen()), 15000, 'the empty composer');
    const start = await seen();
    precondition('the conversation is open with an empty Prompt and status', stub.opened.slice(openedAt).includes(ID) && empty(start) &&
      !start.dialog && !start.held && !start.undo && start.bubbles === 0 && none(), start);
    try {
      await ev((hold, spare) => {
        const box = document.querySelector('.convo > .composer-wrap'), prompt = box.querySelector('.prompt');
        const line = box.querySelector('.composer-quiet[role=status]'), real = FileReader.prototype.readAsDataURL;
        const note = window.__readingNote = { notices: [] };
        const back = (e) => { note.fromUndo = !!e.relatedTarget?.matches('.composer-undo button'); };
        if (spare) prompt.addEventListener('focus', back);
        const watch = new MutationObserver(() => { if (line.textContent) note.notices.push(line.textContent); });
        note.restore = () => {
          prompt.removeEventListener('focus', back);
          watch.disconnect(); FileReader.prototype.readAsDataURL = real; delete window.__readingNote;
          note.release?.();
          document.querySelector('.switcher-scrim')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        };
        watch.observe(line, { childList: true, characterData: true, subtree: true });
        if (hold) FileReader.prototype.readAsDataURL = function (f) {
          if (f.name !== 'note.txt') return real.call(this, f);
          note.release = () => { note.release = null; real.call(this, f); };
        };
        const dt = new DataTransfer();
        if (spare) dt.items.add(new File(['extra'], 'spare.txt', { type: 'text/plain' }));
        dt.items.add(new File(['a note\n'], 'note.txt', { type: 'text/plain' }));
        prompt.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        prompt.focus();
      }, slow, how === 'undo');
      if (how === 'undo') {
        await until(async () => { const b = await seen(); return b.spare && b.held && b.reading; }, 8000, 'spare.txt to finish before note.txt');
        const pair = await seen();
        precondition('Remove has a ready spare and no earlier Undo', pair.focus && pair.spare && pair.count === 2 && pair.held && pair.reading &&
          !pair.undo && !pair.busy && pair.bubbles === 0 && none(), pair);
        // Give Undo longer than this run's waits. Its own five-second expiry must not put focus on the page.
        try {
          await ev(() => {
            const timer = window.__readingNote.timer = window.setTimeout;
            window.setTimeout = (f, ms, ...args) => timer(f, ms === 5000 ? 60000 : ms, ...args);
            document.querySelector('.convo > .composer-wrap [aria-label="Remove spare.txt"]').click();
          });
          await until(async () => (await seen()).undo, 8000, 'Undo for spare.txt');
        } finally {
          await ev(() => { window.setTimeout = window.__readingNote.timer; });
        }
      }
      await until(async () => { const b = await seen(); return b.count === 1 && (slow ? b.held && b.reading : b.reading || b.ready); }, 8000, 'one note in Prompt');
      const dropped = await seen();
      precondition('before typing, Prompt is focused and empty', dropped.focus && dropped.words === '' && !dropped.busy && dropped.line === '' &&
        dropped.notices.length === 0 && dropped.bubbles === 0 && none(), dropped);
      const words = edit ? 'see this' : 'here';
      await type(words);
      if (fromLog) {
        await transcript();
        const log = await seen();
        precondition('before mousedown, focus is on the transcript with the note still held', log.onTranscript && log.canSend &&
          log.held && log.reading && !log.busy && log.words === words && log.bubbles === 0 && none(), log);
        const stopped = await ev(() => !document.querySelector('.convo > .composer-wrap .round-send').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })));
        precondition('Send prevents mousedown from taking focus', stopped, { stopped });
      }
      const before = await seen();
      precondition('Prompt holds the words and one note before the first press', (fromLog ? before.onTranscript : before.focus) && before.words === words &&
        before.canSend && !before.busy && before.count === 1 && (slow ? before.held && before.reading : before.reading || before.ready) &&
        before.line === '' && !before.note && before.notices.length === 0 && before.bubbles === 0 && none(), { before, ...counts() });
      if (edit || paste || fromLog) await press(); else await key('Enter');
      if (slow) {
        const pressed = await seen();
        precondition('Send waits for the held note.txt with the words still in Prompt', pressed.held && pressed.reading && pressed.count === 1 &&
          pressed.busy && pressed.words === words && (fromLog ? pressed.onTranscript : pressed.focus) && pressed.line === '' &&
          !pressed.note && pressed.notices.length === 0 && pressed.bubbles === 0 && none(), { pressed, ...counts() });
        if (how === 'switcher') {
          precondition('before ⌘K, Prompt has focus and Go to bot is closed', pressed.focus && !pressed.dialog, pressed);
          const chord = { key: 'k', code: 'KeyK', windowsVirtualKeyCode: 75, modifiers: 4 };
          await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...chord });
          await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...chord });
          await until(async () => (await seen()).inName, 8000, 'Go to bot to focus Bot name');
          const opened = await seen();
          precondition('Bot name is focused and empty before B', opened.inName && opened.name === '' && opened.held && opened.busy && none(), opened);
          await type('B');
        }
        if (how === 'page') await ev(() => document.activeElement.blur());
        if (how === 'button') await ev(() => document.querySelector('.convo > .composer-wrap .round-send').focus());
        if (how === 'moved') await transcript();
        if (how === 'undo') await ev(() => document.querySelector('.convo > .composer-wrap .composer-undo button').focus());
      }
      if (paste || refused) {
        const taken = await ev((text) => {
          const dt = new DataTransfer();
          if (text) dt.setData('text/plain', text);
          else dt.items.add(new File([], 'empty.txt', { type: 'text/plain' }));
          return !document.querySelector('.convo > .composer-wrap .prompt').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
        }, paste ? long : '');
        await until(async () => (await seen()).note === (paste ? 'The pasted text waits as a file' : 'empty.txt is empty'), 8000, 'the result of the paste');
        const during = await seen();
        precondition('the paste was handled while note.txt was still held', taken && during.held && during.reading && during.words === words && none(), { during, ...counts() });
        if (refused) {
          check('a refused paste adds no file and leaves Send waiting', during.count === 1 && during.busy && !during.line && !during.notices.length, during);
        } else {
          const kept = (b) => b.canSend && b.words === words && b.count === 2 && b.pasted && !b.busy && b.visible && b.line === changed && b.notices.length === 1 && b.notices[0] === changed && none();
          check('a long paste stops Send and explains why once before note.txt finishes', kept(during), { during, ...counts() });
          await release();
          await until(async () => (await seen()).ready || !none(), 8000, 'note.txt to finish or an early upload');
          const read = await seen(), both = read.ready && !read.held && kept(read);
          check('both files stay with the words and notice until a fresh Send, without an upload or request', both, { read, ...counts() });
          if (!both) return;
          await press();
        }
      }
      if (edit) {
        await ev(() => getSelection().selectAllChildren(document.querySelector('.convo > .composer-wrap .prompt')));
        await type('see th');
        const during = await seen();
        const cancelled = stayed(during) && during.held && during.reading && during.canSend && during.bubbles === 0 && none();
        check(`confirming ${how} the read ends: editing clears busy and explains once why the message stayed`, cancelled, { during, ...counts() });
        if (!cancelled) return;
        if (how === 'after') {
          const repeat = await ev(() => document.querySelector('.convo > .composer-wrap .round-send').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })));
          check('a repeated Enter on the Send button is stopped before it can click', !repeat, { repeat });
          const still = await seen();
          precondition('the repeated Enter left the edited note waiting without a send', stayed(still) && still.held && still.reading && still.bubbles === 0 && none(), still);
          await release();
          // A premature send can take the card out of the box before a draw with the finished card.
          await until(async () => (await seen()).ready || !none(), 8000, 'the card to finish or an early upload');
          const read = await seen(), kept = stayed(read) && read.ready && !read.held && read.bubbles === 0 && none();
          check('note.txt is ready beside the edit and the same visible status, with no upload or send', kept, { read, ...counts() });
          if (!kept) return;
        }
        await type('e lake'); // no refocus or caret move
        const corrected = await seen();
        precondition('before Send, the correction is in Prompt with the same note', corrected.focus && corrected.words === 'see the lake' && corrected.canSend && !corrected.busy &&
          corrected.count === 1 && corrected.line === changed && corrected.bubbles === 0 && (how === 'before' ? corrected.held && corrected.reading : corrected.ready) && none(), corrected);
        await press();
        if (how === 'before') {
          const again = await seen();
          check('a new press waits for the same read and clears the notice', again.held && again.reading && again.busy && again.words === 'see the lake' && again.line === '' && none(), { again, ...counts() });
        }
      }
      if (slow && how !== 'after' && !paste) {
        const queued = await seen();
        const where = { switcher: queued.inName && queued.name === 'B', page: queued.onPage, button: queued.onSend,
          transcript: queued.onTranscript, moved: queued.onTranscript, undo: queued.onUndo && !queued.fromUndo }[how] ?? queued.focus;
        precondition(`before releasing the ${how} read, focus is in place and no message has gone`, where && queued.held && queued.reading && queued.busy &&
          queued.words === (edit ? 'see the lake' : 'here') && queued.count === 1 && queued.bubbles === 0 && none(), { queued, ...counts() });
        await release();
      }
      await until(async () => stub.sent.length > s && (await seen()).delivered > start.delivered, 15000, 'the stand-in and page to show the new message was taken');
      // The totals across pages also catch another upload, request or send after acceptance.
      const after = await seen(), n = counts(), [message] = stub.sent.slice(s), files = message?.attachments;
      if (paste) {
        const matches = (i, name, text) => files?.[i]?.name === name && files[i].id === stub.uploads[u + i] &&
          stub.pictures.get(`${ID}/${files[i].id}`)?.data === Buffer.from(text).toString('base64');
        check('the fresh Send delivers "here", note.txt and all 4,001 pasted letters once',
          n.sent === 1 && n.requests === 1 && n.uploads === 2 && after.delivered === 1 && after.bubbles === 1 && after.focus && stub.keyed[k].to === ID && message.content === words && files?.length === 2 &&
          matches(0, 'note.txt', 'a note\n') && matches(1, 'Pasted text.txt', long) && empty(after) && !after.note && after.notices.length === 1, { after, ...n, words: message?.content, files });
        return;
      }
      const once = n.sent === 1 && n.requests === 1 && n.uploads === 1 && after.delivered === 1 && after.bubbles === 1 &&
        stub.keyed[k].to === ID && files?.length === 1 && files[0].name === 'note.txt' && files[0].id === stub.uploads[u];
      check(edit ? `Send confirmed ${how} the read finishes delivers the corrected words and note.txt once` : `${how} read: ${fromLog ? 'Send' : 'Enter'} delivers "here" with note.txt once`,
        once && message.content === (edit ? 'see the lake' : 'here') && empty(after) && after.notices.length === (edit ? 1 : 0), { after, ...n, words: message?.content, files });
      if (how === 'moved') {
        check('focus moved to the transcript after Enter stays there', after.onTranscript, after);
        return;
      }
      if (how !== 'switcher') {
        check(`${how} read: focus ends in Prompt`, after.focus && !after.undo && (how !== 'undo' || after.fromUndo), after);
        return;
      }
      const kept = after.inName && after.name === 'B' && empty(after) && !after.held;
      check('the queued send leaves B focused in Go to bot and clears Prompt', kept, after);
      if (!kept) return;
      await type('ea');
      const typed = await seen();
      check('typing continues in Bot name with Prompt still empty', typed.inName && typed.name === 'Bea' && empty(typed), typed);
      if (!typed.inName || typed.name !== 'Bea') return;
      await key('Escape');
      await until(async () => !(await seen()).dialog, 8000, 'one Escape to close Go to bot');
      const closed = await seen(), final = counts();
      check('one Escape returns to the empty Prompt with just the one send', !closed.dialog && closed.focus && empty(closed) &&
        final.sent === 1 && final.uploads === 1 && final.requests === 1, { closed, ...final });
    } finally {
      await ev(() => window.__readingNote?.restore());
    }
  };
  try {
    Object.assign(stub, fixture);
    await run('after');
    await run('before');
    await run('slow');
    await run('fast');
    await run('button');
    await run('page');
    await run('transcript');
    await run('moved');
    await run('undo');
    await run('switcher');
    await run('refused');
    await run('paste');
    const totals = { sent: stub.sent.length, requests: stub.keyed.length, uploads: stub.uploads.length };
    check('twelve messages in all, with no extra send between pages', totals.sent === 12 && totals.requests === 12 && totals.uploads === 13, totals);
  } finally {
    Object.assign(stub, was);
  }
}
