// Cells copied from a spreadsheet paste into Prompt as words (Composer.tsx's paste handler). Numbers,
// Excel and Google Sheets put the cells on the clipboard twice: as text/plain and as a rendered PNG.
// Before, any file on the clipboard won, so the cells waited as a picture and their words were dropped.
// Controls: a PNG alone still waits as a picture, and a file whose words are only its own name (a file
// copied in Finder) still waits as a file, and a picture copied in a browser with its web address as
// text/plain waits as a picture with Prompt left empty. Run on the live page against the stand-in Barkpark.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function pasteCells({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .prompt')), 15000, 'Prompt').catch(() => {});
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && document.querySelectorAll('.convo > .composer-wrap .attach-pic, .convo > .composer-wrap .attach-file').length === 0;
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  // A paste as the browser hands it over: cells (words and their picture), a picture alone, a picture and
  // its web address (a browser's Copy Image), or a file and its name.
  const paste = (kind) => ev(([k, b64]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    const dt = new DataTransfer();
    const png = () => new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'cells.png', { type: 'image/png' });
    if (k === 'cells') { dt.setData('text/plain', 'a\tb'); dt.items.add(png()); }
    else if (k === 'url') { dt.setData('text/plain', 'https://example.com/cat.png'); dt.items.add(new File([png()], 'image.png', { type: 'image/png' })); }
    else if (k === 'png') dt.items.add(png());
    else { dt.setData('text/plain', 'notes.txt'); dt.items.add(new File(['some notes'], 'notes.txt', { type: 'text/plain' })); }
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, [kind, PNG]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      words: p.textContent,
      pictures: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic')].map((x) => x.getAttribute('aria-label')),
      files: [...document.querySelectorAll('.convo > .composer-wrap .attach-file')].map((x) => x.getAttribute('aria-label')),
    };
  });

  const clearChips = () => ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove, .convo > .composer-wrap .attach-file-remove').forEach((b) => b.click());
  });

  const urlTaken = await paste('url');
  await until(async () => (await seen()).pictures.length === 1, 5000, 'the pasted picture with its address').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const url = await seen();
  check('a paste carrying text/plain "https://example.com/cat.png" and a PNG named image.png waits as one picture and leaves Prompt empty',
    urlTaken && url.pictures.length === 1 && /image\.png/.test(url.pictures[0] ?? '') && url.files.length === 0 && !url.words.trim(), { url });
  await clearChips();
  await until(async () => (await seen()).pictures.length === 0, 5000, 'the picture chip removed').catch(() => {});

  const cellsTaken = await paste('cells');
  await until(async () => (await seen()).words === 'a\tb', 5000, 'the pasted cells').catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const cells = await seen();
  check('a paste carrying text/plain "a\\tb" and a PNG puts a<tab>b in Prompt and adds no chip',
    cellsTaken && cells.words === 'a\tb' && cells.pictures.length === 0 && cells.files.length === 0, { cells });

  const pngTaken = await paste('png');
  await until(async () => (await seen()).pictures.length === 1, 5000, 'the pasted picture').catch(() => {});
  const png = await seen();
  check('control: a PNG alone waits as a picture, and the words stay as they were',
    pngTaken && png.pictures.length === 1 && /cells\.png/.test(png.pictures[0] ?? '') && png.words === 'a\tb', { png });

  const fileTaken = await paste('file');
  await until(async () => (await seen()).files.length === 1, 5000, 'the pasted file').catch(() => {});
  const file = await seen();
  check('control: a file whose text/plain is its own name waits as a file, and its name is not put in Prompt',
    fileTaken && file.files.length === 1 && /notes\.txt/.test(file.files[0] ?? '') && file.words === 'a\tb', { file });

  // Leave the box empty for what runs next.
  await ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove, .convo > .composer-wrap .attach-file-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });
}
