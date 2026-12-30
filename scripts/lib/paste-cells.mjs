// Cells copied from a spreadsheet paste into Prompt as words (Composer.tsx's paste handler). Numbers,
// Excel and Google Sheets put the cells on the clipboard twice: as text/plain and as a rendered PNG.
// Before, any file on the clipboard won, so the cells waited as a picture and their words were dropped.
// Controls: a PNG alone still waits as a picture, and a file whose words are only its own name (a file
// copied in Finder) still waits as a file. A picture whose words are only its web address (a browser's
// Copy Image) waits as a picture and leaves Prompt empty. Run on the live page against the stand-in Barkpark.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function pasteCells(args) {
  const { stub } = args;
  const rows = stub.rows;
  try {
    stub.rows = [];
    await exercise(args);
  } finally {
    stub.rows = rows;
    // Start clean even after a failed read or a removal that still offers Undo.
    await fresh(args);
  }
}

async function fresh({ open, base, until, ev, precondition }) {
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap:not(.composer-opening) .prompt')), 15000, 'Prompt');
  const ready = await ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return !!p && !p.innerText.trim() && !p.textContent && !document.querySelector('.convo > .composer-wrap :is(.attach-pic, .attach-file, .composer-undo)');
  });
  precondition('Prompt is there, empty, and nothing waits in the composer', ready, { ready });
}

async function exercise(args) {
  const { check, ev, until } = args;
  // A paste as the browser hands it over: cells (words and their picture), a picture alone, or a file and its name.
  const paste = (text, names, picture = false) => ev(([words, files, b64]) => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    p.focus();
    const dt = new DataTransfer();
    if (words) dt.setData('text/plain', words);
    for (const name of files) {
      dt.items.add(b64 ? new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type: 'image/png' })
        : new File(['some notes in ' + name], name, { type: 'text/plain' }));
    }
    const e = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
    const data = e.clipboardData;
    if (data.getData('text/plain') !== words || data.files.length !== files.length || files.some((name, i) => data.files[i].name !== name)) {
      throw new Error('Clipboard changed the text or file names');
    }
    p.dispatchEvent(e);
    return e.defaultPrevented;
  }, [text, names, picture ? PNG : null]);
  const seen = () => ev(() => {
    const p = document.querySelector('.convo > .composer-wrap .prompt');
    return {
      words: p.textContent,
      reading: !!document.querySelector('.convo > .composer-wrap [data-read=reading]'),
      pictures: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
      files: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    };
  });

  const settled = async (when, label) => {
    let s;
    try {
      await until(async () => {
        s = await seen();
        return !s.reading && when(s);
      }, 5000, label);
      return s;
    } catch (e) {
      return { ...s, late: e.message || 'wait failed' };
    }
  };

  // Empty the box: chips removed, words deleted.
  const clear = () => ev(() => {
    document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove, .convo > .composer-wrap .attach-file-remove').forEach((b) => b.click());
    document.querySelector('.convo > .composer-wrap .prompt').focus();
    document.execCommand('selectAll');
    document.execCommand('delete');
  });
  const empty = async () => {
    await clear();
    return settled((s) => !s.words && !s.pictures.length && !s.files.length, 'an empty composer');
  };
  const observe = async (text, names, when, label, { picture = false, start = empty } = {}) => {
    try {
      const before = await start?.();
      if (before?.late) return before;
      const taken = await paste(text, names, picture);
      return { taken, ...await settled(when, label) };
    } catch (e) {
      return { taken: false, error: e.message };
    }
  };

  const cells = await observe('a\tb', ['cells.png'], (s) => s.words === 'a\tb', 'the pasted cells', { picture: true, start: () => fresh(args) });
  check('a paste carrying text/plain "a\\tb" and a PNG puts a<tab>b in Prompt and adds no chip',
    !cells.late && cells.taken && cells.words === 'a\tb' && cells.pictures.length === 0 && cells.files.length === 0, { cells });

  // Only these two controls build on the preceding paste. Clear any unexpected starting state.
  const onlyCells = !cells.late && cells.words === 'a\tb' && !cells.pictures.length && !cells.files.length;
  const png = await observe('', ['cells.png'], (s) => s.pictures.length === 1, 'the pasted picture', { picture: true, start: onlyCells ? null : empty });
  check('control: a PNG alone waits as a picture, and the words stay as they were',
    onlyCells && !png.late && png.taken && png.pictures.length === 1 && /cells\.png/.test(png.pictures[0] ?? '') && png.words === 'a\tb', { onlyCells, png });

  const cellsAndPicture = !png.late && png.words === 'a\tb' && png.pictures.length === 1 && !png.files.length;
  const file = await observe('notes.txt', ['notes.txt'], (s) => s.files.length === 1, 'the pasted file', { start: cellsAndPicture ? null : empty });
  check('control: a file whose text/plain is its own name waits as a file, and its name is not put in Prompt',
    cellsAndPicture && !file.late && file.taken && file.files.length === 1 && /notes\.txt/.test(file.files[0] ?? '') && file.words === 'a\tb', { cellsAndPicture, file });

  const url = await observe('https://example.com/cat.png', ['image.png'], (s) => s.pictures.length === 1, 'the pasted picture with its address', { picture: true });
  check('a paste carrying text/plain "https://example.com/cat.png" and a PNG named image.png waits as one picture and leaves Prompt empty',
    !url.late && url.taken && url.pictures.length === 1 && /image\.png/.test(url.pictures[0] ?? '') && url.files.length === 0 && !url.words.trim(), { url });

  const withImage = (text) => observe(text, ['image.png'], (s) => s.words || s.pictures.length || s.files.length,
    'the pasted words or picture', { picture: true });
  for (const path of ['image.png', '/assets/image.png', ' \t/assets/image.png\t ']) {
    const s = await withImage(path);
    check('a PNG with just its name or path leaves Prompt empty: ' + JSON.stringify(path),
      !s.late && s.taken && !s.words && !s.files.length && s.pictures.length === 1 && s.pictures[0] === 'image.png', { path, s });
  }
  const row = await withImage('SKU42\t/assets/image.png\r\n');
  check('a sheet row ending in the picture path keeps both cells and no attachment',
    !row.late && row.taken && row.words.replace(/\n$/, '') === 'SKU42\t/assets/image.png' && !row.pictures.length && !row.files.length, { row });

  const fromEmpty = async (label, text, names, attach) => {
    // A name pasted as words is a result to report, not a reason to time out.
    const s = await observe(text, names, (s) => s.words || s.files.length || s.pictures.length, label);
    const right = !s.late && s.taken && !s.pictures.length && (attach
      ? names.length > 0 && !s.words && s.files.length === names.length && names.every((name, i) => s.files[i] === name)
      : text.length > 0 && s.words === text && !s.files.length);
    check(label, right, { text, names, s });
  };
  await fromEmpty('a name without a file stays text', '\u00c5.txt', [], false);
  await fromEmpty('different case stays text', '\u00e5.txt', ['\u00c5.txt'], false);
  await fromEmpty('one more letter stays text', 'x\u00c5.txt', ['\u00c5.txt'], false);
  await fromEmpty('another accent stays text', '\u00c1.txt', ['\u00c5.txt'], false);
  await fromEmpty('empty text leaves the file', '', ['\u00c5.txt'], true);
  await fromEmpty('two padded paths with CRLF leave both files', ' /tmp/a.txt \r\n/tmp/b.txt\r\n', ['a.txt', 'b.txt'], true);
  await fromEmpty('a composed name leaves the decomposed file', '\u00c5.txt', ['A\u030a.txt'], true);
  await fromEmpty('a decomposed path leaves the composed file', '/tmp/A\u030a.txt', ['\u00c5.txt'], true);
  await fromEmpty('the first space belongs to the name', '\u3000\u00c5.txt', ['\u3000\u00c5.txt'], true);
  await fromEmpty('the last space belongs to the name after a slash', '/tmp/\u00c5.txt\u3000', ['\u00c5.txt\u3000'], true);
}
