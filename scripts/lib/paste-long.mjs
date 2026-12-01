// A paste of more than 4,000 characters of words waits as a text file, Pasted text.txt, instead of
// flooding Prompt (Composer.tsx's paste handler, through add(): the usual size and four-at-most
// refusals). Controls: a 200-character paste still goes in as words, and a long paste started with
// Shift+Command+V goes in as words too. Run on the live page against the stand-in Barkpark.
export async function pasteLong({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt').catch(() => {});
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && document.querySelectorAll('.convo > .composer-wrap .attach-pic, .convo > .composer-wrap .attach-file').length === 0;
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  // A paste of n characters of plain words, as the browser hands it over; `asWords`: Shift+Command+V first.
  const paste = (n, asWords = false) => ev(([n, asWords]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    if (asWords) p.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', code: 'KeyV', metaKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    const dt = new DataTransfer();
    dt.setData('text/plain', 'log line 0123456789\n'.repeat(Math.ceil(n / 20)).slice(0, n));
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, [n, asWords]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      length: p.innerText.replace(/\n+$/, '').length,
      files: [...document.querySelectorAll('.convo > .composer-wrap .attach-file')].map((x) => [x.getAttribute('aria-label'), x.querySelector('.file-size')?.textContent ?? null]),
      line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
    };
  });

  const longTaken = await paste(5000);
  await until(async () => (await seen()).files.length === 1, 5000, 'the pasted text as a file').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const long = await seen();
  check('pasting 5,000 characters into Prompt leaves Prompt empty and one waiting file Pasted text.txt of about 5KB, and the line says so',
    longTaken && long.length === 0 && long.files.length === 1 && long.files[0][0] === 'Pasted text.txt' && long.files[0][1] === '5KB' &&
    /The pasted text waits as a file/.test(long.line ?? ''), { long });

  const shortTaken = await paste(200);
  await until(async () => (await seen()).length > 0, 5000, 'the pasted words').catch(() => {});
  const short = await seen();
  check('control: pasting 200 characters puts them in Prompt and adds no file',
    shortTaken && short.length >= 195 && short.files.length === 1, { short });

  await paste(5000, true);
  await until(async () => (await seen()).length > 5000, 5000, 'the words pasted with Shift+Command+V').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const plain = await seen();
  check('control: 5,000 characters pasted with Shift+Command+V go in Prompt as words, and no second file waits',
    plain.length > 5000 && plain.files.length === 1, { plain });

  // Leave the box empty for what runs next.
  await ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove, .convo > .composer-wrap .attach-file-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });
}
