// A paste of words longer than 4,000 characters waits as a text file, Pasted text.txt, instead of
// filling Prompt (Composer.tsx's paste handler), and the composer's line says so. Before, a long log
// went into Prompt, which grew to its limit and sent one huge bubble. Controls: 200 characters still
// go in as words, and Shift+Command+V pastes a long text as words anyway.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside pasteCells).
export async function pasteLong({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt').catch(() => {});
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length === 0;
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  // A paste of n characters as the browser hands it over; `plain`: Shift+Command+V's keydown comes first.
  const paste = (n, plain = false) => ev(([n, plain]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    if (plain) p.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', code: 'KeyV', metaKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    const dt = new DataTransfer();
    dt.setData('text/plain', 'x'.repeat(n));
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, [n, plain]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      words: p.textContent.length,
      files: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      sizes: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading]) .file-size')].map((x) => x.textContent),
      line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
    };
  });
  const empty = () => ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-file-remove, .convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });

  const longTaken = await paste(5000);
  await until(async () => (await seen()).files.length === 1, 5000, 'the pasted text file').catch(() => {});
  const long = await seen();
  check('pasting 5,000 characters into Prompt leaves Prompt empty and one waiting file Pasted text.txt of about 5KB, and the line says it waits as a file',
    longTaken && long.words === 0 && long.files.length === 1 && long.files[0] === 'Pasted text.txt' && long.sizes[0] === '5KB' && /The pasted text waits as a file/.test(long.line ?? ''), { long });
  await empty();

  const shortTaken = await paste(200);
  await until(async () => (await seen()).words === 200, 5000, 'the pasted words').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const short = await seen();
  check('control: pasting 200 characters puts them in Prompt and adds no file', shortTaken && short.words === 200 && short.files.length === 0, { short });
  await empty();

  const plainTaken = await paste(5000, true);
  await until(async () => (await seen()).words === 5000, 5000, 'the words pasted with Shift+Command+V').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const plain = await seen();
  check('Shift+Command+V pastes 5,000 characters into Prompt as words and adds no file', plainTaken && plain.words === 5000 && plain.files.length === 0, { plain });
  await empty();
}
