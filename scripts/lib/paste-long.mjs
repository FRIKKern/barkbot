// A paste of words longer than 4,000 characters waits as a text file, Pasted text.txt, instead of
// filling Prompt (Composer.tsx's paste handler), and the composer's line says so. Before, a long log
// went into Prompt, which grew to its limit and sent one huge bubble. Controls: 200 characters still
// go in as words, and Shift+Command+V pastes a long text as words anyway.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside pasteCells).
export async function pasteLong({ check, precondition, ev, open, base, until, stub }) {
  const rows = stub.rows;
  try {
    stub.rows = [];
    await open(`${base}/`);
    await checkPastes({ check, precondition, ev, until });
  } finally {
    stub.rows = rows;
  }
}

async function checkPastes({ check, precondition, ev, until }) {
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt');
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length === 0;
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  // A paste of n characters as the browser hands it over; `plain`: Shift+Command+V's keydown comes first.
  const paste = (n, plain = false, withEmpty = false) => ev(([n, plain, withEmpty]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    if (plain) p.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', code: 'KeyV', metaKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    const dt = new DataTransfer();
    dt.setData('text/plain', 'x'.repeat(n));
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    // Pick before the paste's FileReader can finish, so the two reasons belong to the same note.
    if (withEmpty) {
      const input = p.closest('.composer-wrap').querySelector('input[type=file]'), pick = new DataTransfer();
      pick.items.add(new File([], 'empty.txt', { type: 'text/plain' }));
      input.files = pick.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return e.defaultPrevented;
  }, [n, plain, withEmpty]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      words: p.textContent.length,
      sameWords: p.textContent === 'x'.repeat(5000),
      undo: !!document.querySelector('.convo > .composer-wrap .composer-undo button'),
      waiting: document.querySelectorAll('.convo > .composer-wrap .attach-file').length,
      files: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      sizes: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading]) .file-size')].map((x) => x.textContent),
      line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
    };
  });
  const waitFor = async (ready, what) => {
    let state;
    await until(async () => {
      state = await seen();
      return ready(state);
    }, 15000, what);
    return state;
  };
  const pasted = 'The pasted text waits as a file';
  const remove = async (left = 0) => {
    await ev(() => document.querySelector('.convo > .composer-wrap .attach-file-remove').click());
    return waitFor((s) => s.waiting === left && s.files.length === left && s.undo, 'Remove to leave Undo');
  };
  const empty = () => ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-file-remove, .convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });

  const longTaken = await paste(5000);
  const long = await waitFor((s) => s.files.length === 1, 'the pasted text file');
  check('pasting 5,000 characters into Prompt leaves Prompt empty and one waiting file Pasted text.txt of about 5KB, and the line says it waits as a file',
    longTaken && long.words === 0 && long.files.length === 1 && long.files[0] === 'Pasted text.txt' && long.sizes[0] === '5KB' && /The pasted text waits as a file/.test(long.line ?? ''), { long });
  precondition('the file and its line are both there before Remove', long.files[0] === 'Pasted text.txt' && long.line === pasted, { long });
  const removed = await remove();
  check('removing the pasted file takes its line away while Undo is available', removed.line === null, { removed });
  await ev(() => document.querySelector('.convo > .composer-wrap .composer-undo button').click());
  const back = await waitFor((s) => s.files.length === 1 && !s.undo, 'Undo to put the file back');
  check('Undo restores the pasted file and its line together', back.files[0] === 'Pasted text.txt' && back.line === pasted, { back });
  await remove();
  const gone = await waitFor((s) => !s.undo, 'Undo to disappear by itself');
  check('the paste line stays gone after Undo expires', gone.waiting === 0 && gone.line === null, { gone });

  const plainTaken = await paste(5000, true);
  const plain = await waitFor((s) => s.words === 5000, 'the words pasted with Shift+Command+V');
  check('Shift+Command+V pastes 5,000 characters into Prompt as words and adds no file', plainTaken && plain.words === 5000 && plain.files.length === 0, { plain });
  check('the same 5,000 characters pasted as words have no waiting file or paste line',
    plain.sameWords && plain.waiting === 0 && plain.line === null, { plain });
  await empty();

  const shortTaken = await paste(200);
  const short = await waitFor((s) => s.words === 200, 'the pasted words');
  check('control: pasting 200 characters puts them in Prompt and adds no file', shortTaken && short.words === 200 && short.files.length === 0 && short.waiting === 0, { short });
  await empty();

  try {
    await paste(5000);
    await waitFor((s) => s.files.length === 1 && s.line === pasted, 'the first paste and its line');
    await paste(5001, false, true);
    const both = await waitFor((s) => s.files.length === 2, 'both pasted files');
    const refusal = 'empty.txt is empty';
    precondition('both reasons are in the note before Remove', both.line === `${refusal}. ${pasted}` || both.line === `${pasted}. ${refusal}`, { both });
    const one = await remove(1);
    check('one pasted file still waits, with the same two reasons', one.line === both.line, { one });
    const none = await remove();
    check('removing the last paste leaves the empty file refusal word for word', none.line === refusal, { none });
  } finally {
    await empty();
  }
}
