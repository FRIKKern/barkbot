// A paste of words longer than 4,000 characters (a log, a stack trace) waits in the composer as a text
// file, Pasted text.txt, instead of flooding Prompt (Composer.tsx's paste handler). Before, every paste
// of words went into Prompt whatever its length. Control: a paste of 200 characters still goes in as
// words. Run on the live page against the stand-in Barkpark.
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
  const paste = (n) => ev((len) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    const dt = new DataTransfer();
    dt.setData('text/plain', 'x'.repeat(len));
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, n);
  const seen = () => ev(() => {
    const w = document.querySelector('.convo > .composer-wrap');
    return {
      words: w.querySelector('.prompt').textContent.length,
      files: [...w.querySelectorAll('.attach-file')].map((x) => [x.getAttribute('aria-label'), x.querySelector('.file-size')?.textContent ?? null]),
      line: w.querySelector('.composer-refused')?.textContent ?? null,
    };
  });

  const longTaken = await paste(5000);
  await until(async () => (await seen()).files.length === 1, 5000, 'the pasted text as a file').catch(() => {});
  const long = await seen();
  check('pasting 5,000 characters into Prompt leaves Prompt empty and one waiting file Pasted text.txt of about 5KB, and the line says it waits as a file',
    longTaken && long.words === 0 && long.files.length === 1 && long.files[0][0] === 'Pasted text.txt' && long.files[0][1] === '5KB' && /pasted text waits as a file/.test(long.line ?? ''), { long });

  const shortTaken = await paste(200);
  await until(async () => (await seen()).words === 200, 5000, 'the pasted words').catch(() => {});
  const short = await seen();
  check('control: pasting 200 characters puts them in Prompt and adds no file',
    shortTaken && short.words === 200 && short.files.length === 1, { short });

  // Leave the box empty for what runs next.
  await ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove, .convo > .composer-wrap .attach-file-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });
}
