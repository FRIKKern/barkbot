// Enter in Composer.tsx while a file is being read waits for it. An edit ends that request, even if the
// person presses Send again before the read ends. Live page, stand-in Barkpark (behaviour.mjs).
export async function sendWhileReading({ check, precondition, ev, open, base, until, wait, page, key, stub, session, host }) {
  const ID = '00000000-0000-4000-8000-0000000003b7';
  const changed = 'Your message changed, so it was not sent. Send it again.';
  const fixture = { hosts: host(true), fleet: null, rows: [], prefs: new Map(), sessions: [session(ID)], opened: [], pictures: new Map(), idem: new Map(), sent: [], uploads: [], keyed: [], to: [] };
  const was = Object.fromEntries(Object.keys(fixture).map((k) => [k, stub[k]]));
  const seen = () => ev(() => {
    const box = document.querySelector('.convo > .composer-wrap'), p = box?.querySelector('.prompt');
    const status = box?.querySelector('.composer-quiet[role=status]'), rect = status?.getBoundingClientRect();
    const card = box?.querySelector('.attach-file[aria-label="note.txt"]');
    return {
      words: p?.innerText.trim() ?? null, focus: document.activeElement === p,
      count: box?.querySelectorAll('.attach-pic, .attach-file').length,
      reading: card?.dataset.read === 'reading', ready: !!card && !card.hasAttribute('data-read'),
      busy: box?.querySelector('.round-send')?.getAttribute('aria-busy') === 'true',
      line: status?.textContent ?? null, visible: !!rect?.height && rect.top >= 0 && rect.bottom <= innerHeight && status.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      notices: window.__readingNote?.notices, held: !!window.__readingNote?.release,
    };
  });
  const type = (text) => page.send('Input.insertText', { text });
  const press = () => ev(() => document.querySelector('.convo > .composer-wrap .round-send[aria-label="Send message"]').click());
  const release = () => ev(() => window.__readingNote.release());
  const empty = (box) => box.words === '' && box.count === 0 && !box.busy && box.line === '';
  const stayed = (box) => box.words === 'see th' && box.focus && box.count === 1 && !box.busy && box.line === changed && box.visible && box.notices.length === 1 && box.notices[0] === changed;
  const run = async (how) => {
    const edit = how === 'before' || how === 'after', slow = how !== 'fast';
    const s = stub.sent.length, u = stub.uploads.length, k = stub.keyed.length;
    const counts = () => ({ uploads: stub.uploads.length - u, requests: stub.keyed.length - k, sent: stub.sent.length - s });
    const none = () => !Object.values(counts()).some(Boolean);
    const start = await seen();
    precondition('the conversation is open with an empty Prompt and status', stub.opened.includes(ID) && empty(start), start);
    try {
      await ev((hold) => {
        const box = document.querySelector('.convo > .composer-wrap'), prompt = box.querySelector('.prompt');
        const line = box.querySelector('.composer-quiet[role=status]'), real = FileReader.prototype.readAsDataURL;
        const note = window.__readingNote = { notices: [] };
        const watch = new MutationObserver(() => { if (line.textContent) note.notices.push(line.textContent); });
        note.restore = () => {
          watch.disconnect(); FileReader.prototype.readAsDataURL = real; delete window.__readingNote;
          note.release?.();
        };
        watch.observe(line, { childList: true, characterData: true, subtree: true });
        if (hold) FileReader.prototype.readAsDataURL = function (f) {
          if (f.name !== 'note.txt') return real.call(this, f);
          note.release = () => { note.release = null; real.call(this, f); };
        };
        const dt = new DataTransfer();
        dt.items.add(new File(['a note\n'], 'note.txt', { type: 'text/plain' }));
        prompt.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        prompt.focus();
      }, slow);
      await type(edit ? 'see this' : 'here');
      if (edit) await press(); else await key('Enter');
      if (slow) {
        const pressed = await seen();
        precondition('Send waits for the held note.txt with the words still in Prompt', pressed.held && pressed.reading && pressed.count === 1 && pressed.busy && pressed.words === (edit ? 'see this' : 'here') && none(), { pressed, ...counts() });
      }
      if (edit) {
        await ev(() => getSelection().selectAllChildren(document.querySelector('.convo > .composer-wrap .prompt')));
        await type('see th');
        const during = await seen();
        check(`confirming ${how} the read ends: editing clears busy and explains once why the message stayed`, stayed(during) && during.held && during.reading && none(), { during, ...counts() });
        if (how === 'after') {
          const repeat = await ev(() => document.querySelector('.convo > .composer-wrap .round-send').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })));
          check('a repeated Enter on the Send button is stopped before it can click', !repeat, { repeat });
          await release();
          // A premature send can take the card out of the box before a draw with the finished card.
          await until(async () => (await seen()).ready || !none(), 8000, 'the card to finish or an early upload');
          await wait(800);
          const read = await seen(), kept = stayed(read) && read.ready && none();
          check('note.txt is ready beside the edit and the same visible status, with no upload or send', kept, { read, ...counts() });
          if (!kept) return;
        }
        await type('e lake'); // no refocus or caret move
        await press();
        if (how === 'before') {
          const again = await seen();
          check('a new press waits for the same read and clears the notice', again.held && again.reading && again.busy && again.words === 'see the lake' && again.line === '' && none(), { again, ...counts() });
        }
      }
      if (slow && how !== 'after') await release();
      await until(() => stub.sent.length > s, 8000, 'the message').catch(() => {});
      await wait(800);
      const after = await seen(), n = counts(), [message] = stub.sent.slice(s), files = message?.attachments;
      const once = n.sent === 1 && n.requests === 1 && n.uploads === 1 && stub.keyed[k].to === ID && files?.length === 1 && files[0].name === 'note.txt' && files[0].id === stub.uploads[u];
      check(edit ? `Send confirmed ${how} the read finishes delivers the corrected words and note.txt once` : `${how} read: Enter delivers "here" with note.txt once`,
        once && message.content === (edit ? 'see the lake' : 'here') && empty(after) && after.notices.length === (edit ? 1 : 0), { after, ...n, words: message?.content, files });
    } finally {
      await ev(() => window.__readingNote?.restore());
    }
  };
  try {
    Object.assign(stub, fixture);
    await open(`${base}/`);
    await until(() => stub.opened.includes(ID), 15000, 'the conversation to open');
    await until(async () => empty(await seen()), 15000, 'the empty composer');
    await run('after');
    await run('before');
    await run('slow');
    await run('fast');
  } finally {
    Object.assign(stub, was);
  }
}
