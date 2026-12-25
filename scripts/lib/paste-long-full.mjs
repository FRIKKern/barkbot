// A paste over 4,000 characters into a composer already holding four files goes into Prompt as words,
// and the line says why (Composer.tsx's paste handler). Before, it was made Pasted text.txt, the full
// box refused that file, and the words were lost with only the four-at-most line to show for it.
// Control: the same paste into an empty box still waits as one Pasted text.txt.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, beside pasteLong).
export async function pasteLongFull({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt').catch(() => {});
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading]), .convo > .composer-wrap .attach-file:not([data-read=reading])').length === 0;
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  // A paste as the browser hands it over: `files` small text files, or `n` characters of words.
  const paste = (n, files = 0) => ev(([n, files]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    const dt = new DataTransfer();
    for (let i = 1; i <= files; i++) dt.items.add(new File([`note ${i}`], `note-${i}.txt`, { type: 'text/plain' }));
    if (n) dt.setData('text/plain', 'x'.repeat(n));
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, [n, files]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      words: p.innerText.length,
      files: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
    };
  });
  // One remove at a time: each takes out the chip at its place then, so four clicks at once would miss two.
  const empty = async () => {
    for (let i = 0; i < 6; i++) {
      const left = await ev(() => {
        const b = document.querySelector('.convo > .composer-wrap .attach-file-remove, .convo > .composer-wrap .attach-pic-remove');
        b?.click();
        return !!b;
      });
      if (!left) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    await ev(() => {
      document.querySelector('.convo > .composer-wrap .prompt').focus();
      document.execCommand('selectAll');
      document.execCommand('delete');
    });
  };

  // Control first: the long paste into an empty box waits as one Pasted text.txt.
  await paste(5000);
  await until(async () => (await seen()).files.length === 1, 5000, 'the pasted text file').catch(() => {});
  const control = await seen();
  check('control: pasting 5,000 characters into an empty box makes one Pasted text.txt and leaves Prompt empty',
    control.words === 0 && control.files.length === 1 && control.files[0] === 'Pasted text.txt', { control });
  await empty();

  await paste(0, 4);
  await until(async () => (await seen()).files.length === 4, 5000, 'four waiting files').catch(() => {});
  const four = await seen();
  precondition('four files wait in the composer', four.files.length === 4, { four });
  if (four.files.length !== 4) return empty();
  const taken = await paste(5000);
  await until(async () => (await seen()).words >= 5000, 5000, 'the pasted words').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const full = await seen();
  check('pasting 5,000 characters into a composer holding four files puts them in Prompt as words, the four files still wait, no Pasted text.txt is added, and the line says it went in as words',
    taken && full.words >= 5000 && full.files.length === 4 && !full.files.includes('Pasted text.txt') && /went in as words/.test(full.line ?? ''), { full });
  await empty();
}
