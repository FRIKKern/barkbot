import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOO_LARGE, ZIP_BUDGET, dropRead, gatherLibraryFiles, gettingOf, hearDownloads, lastTold, libraryDownloadMessage, noteOf, noteRead, sayDownload, setGetting } from '../app/src/chat/library-download.ts';
import { zip } from '../app/src/chat/zip.ts';
import { saveName } from '../app/src/components/savePicture.ts';
import { readZip } from './lib/library-zip.mjs';

const filesFor = (...ids) => ids.map((id) => ({ id, name: `${id}.txt` }));
const urlFor = (id) => `/attachments/${id}`;
const MiB = 1024 * 1024;
const contents = async (result) => readZip(Buffer.from(await zip(result.entries).arrayBuffer()));

test('a pending attachment keeps the result pending and successes keep their Library order', async (t) => {
  const bodies = new Map();
  t.mock.method(globalThis, 'fetch', (url) => new Promise((resolve) => bodies.set(url, resolve)));
  const progress = [];
  let finished = false;
  const gathering = gatherLibraryFiles(filesFor('newer', 'older'), urlFor, (done) => progress.push(done));
  const result = gathering.then((result) => { finished = true; return result; });

  assert.equal(bodies.size, 2);
  assert.deepEqual(progress, []);
  bodies.get(urlFor('older'))(new Response('older'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finished, false);
  assert.deepEqual(progress, [1]);
  bodies.get(urlFor('newer'))(new Response('newer'));

  const completed = await result;
  assert.deepEqual(progress, [1, 2]);
  assert.deepEqual((await contents(completed)).map(({ name, bytes }) => [name, bytes.toString()]), [
    ['newer.txt', 'newer'],
    ['older.txt', 'older'],
  ]);
  assert.deepEqual(libraryDownloadMessage(completed, 2), { text: 'Download started for 2 files.', visible: false });
});

test('a picture redrawn as PNG keeps its sent name but ends in .png in the ZIP', async (t) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  t.mock.method(globalThis, 'fetch', async () => new Response(png, { headers: { 'Content-Type': 'image/png' } }));
  const name = 'map.webp';
  const result = await gatherLibraryFiles([{ id: 'map', name, saveAs: saveName(name, 'image/png') }], urlFor, () => {});
  assert.deepEqual(await contents(result), [{ name: 'map.webp.png', bytes: png }]);
  assert.equal(saveName('map.JPEG', 'image/jpeg'), 'map.JPEG');
  assert.equal(saveName('map.jpg', 'image/jpeg'), 'map.jpg');
  assert.equal(saveName('map.WEBP', 'image/webp'), 'map.WEBP');
  assert.equal(saveName(name), name);
});

test('only saved files take ZIP names, while both reports keep the missing file’s numbered label', async (t) => {
  const files = [
    { id: 'second', name: 'note.txt (2)', saveAs: 'note.txt' },
    { id: 'first', name: 'note.txt (1)', saveAs: 'note.txt' },
    { id: 'jpeg', name: 'image', saveAs: saveName('image', 'image/jpeg') },
    { id: 'unknown', name: 'scan', saveAs: saveName('scan', 'image/unknown') },
  ];
  t.mock.method(globalThis, 'fetch', async (url) => new Response(url.split('/').at(-1)));
  const full = await gatherLibraryFiles(files, urlFor, () => {});
  assert.deepEqual((await contents(full)).map(({ name, bytes }) => [name, bytes.toString()]), [
    ['note.txt', 'second'], ['note (2).txt', 'first'], ['image.jpg', 'jpeg'], ['scan', 'unknown'],
  ]);

  const part = await gatherLibraryFiles(files, (id) => id === 'second' ? null : urlFor(id), () => {});
  const entries = await contents(part);
  assert.deepEqual(entries.map(({ name }) => name), ['note.txt', 'image.jpg', 'scan', 'MISSING.txt']);
  assert.equal(entries[0].bytes.toString(), 'first');
  assert.match(entries[3].bytes.toString(), /"note\.txt \(2\)".*no longer available/);
  assert.deepEqual(libraryDownloadMessage(part, files.length), {
    text: 'Download started for 3 of 4 files. “note.txt (2)” is no longer available. See MISSING.txt in the ZIP for details.',
    visible: true,
  });
});

// Two messages can have the same Library label, even at the same minute. Only their order matters.
for (const [broken, kept, position] of [['newer', 'older', 1], ['older', 'newer', 2]]) {
  test(`both reports identify the ${broken} note.txt when its stream breaks`, async (t) => {
    const files = ['newer', 'older'].map((id) => ({ id, name: 'note.txt', saveAs: 'note.txt' }));
    let pulled = 0;
    const download = async (fail) => {
      const standIn = t.mock.method(globalThis, 'fetch', async (url) => {
        if (url === fail) return chunkedResponse({ count: 1, bytes: 3, fail: true, onChunk: (n) => { pulled += n; } });
        return new Response(url.split('/').at(-1));
      });
      try {
        return await gatherLibraryFiles(files, urlFor, () => {});
      } finally {
        standIn.mock.restore();
      }
    };
    const part = await download(urlFor(broken));
    assert.equal(pulled, 3);
    const entries = await contents(part);
    assert.deepEqual(entries.map((e) => e.name), ['note.txt', 'MISSING.txt']);
    assert.equal(entries[0].bytes.toString(), kept);

    const retry = await download(null);
    assert.deepEqual((await contents(retry)).map(({ name, bytes }) => [name, bytes.toString()]), [
      ['note.txt', 'newer'], ['note (2).txt', 'older'],
    ]);
    assert.deepEqual(libraryDownloadMessage(retry, files.length), { text: 'Download started for 2 files.', visible: false });

    const place = `(${position} of 2 in Library order)`;
    assert.deepEqual([libraryDownloadMessage(part, files.length), entries[1].bytes.toString()], [
      { text: `Download started for 1 of 2 files. “note.txt” ${place} could not be fetched right now. Try Download all again. See MISSING.txt in the ZIP for details.`, visible: true },
      `These files from the Library are not in this ZIP:\n\n"note.txt" ${place}: Could not be fetched right now. Try Download all again.\n`,
    ]);
  });
}

test('both reports place a missing Årsplan.csv even when its ring is stored separately', async (t) => {
  const older = 'A\u030arsplan.csv';
  const files = ['Årsplan.csv', 'Arsplan.csv', 'årsplan.csv', older].map((name, i) => ({ id: String(i), name }));
  t.mock.method(globalThis, 'fetch', async (url) =>
    url === urlFor('3') ? new Response(null, { status: 404 }) : new Response(url));
  const result = await gatherLibraryFiles(files, urlFor, () => {});
  const entries = await contents(result);
  assert.equal(entries.at(-1).name, 'MISSING.txt');
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: `Download started for 3 of 4 files. “${older}” (2 of 2 in Library order) is no longer available. See MISSING.txt in the ZIP for details.`,
    visible: true,
  });
  assert.ok(entries.at(-1).bytes.toString().includes(`"${older}" (2 of 2 in Library order): This file is no longer available.`));
});

test('a different label between two copies does not count towards the missing copy’s place', async (t) => {
  const files = ['note.txt', 'other.txt', 'note.txt'].map((name, i) => ({ id: String(i), name }));
  const standIn = t.mock.method(globalThis, 'fetch', async (url) =>
    url === urlFor('0') ? new Response('newer') : new Response(null, { status: 410 }));
  try {
    const result = await gatherLibraryFiles(files, urlFor, () => {});
    const entries = await contents(result);
    assert.deepEqual(entries.map((e) => e.name), ['note.txt', 'MISSING.txt']);
    assert.equal(entries[0].bytes.toString(), 'newer');
    assert.deepEqual([libraryDownloadMessage(result, files.length), entries[1].bytes.toString()], [
      { text: 'Download started for 1 of 3 files. “other.txt”, “note.txt” (2 of 2 in Library order) are no longer available. See MISSING.txt in the ZIP for details.', visible: true },
      'These files from the Library are not in this ZIP:\n\n"other.txt": This file is no longer available.\n"note.txt" (2 of 2 in Library order): This file is no longer available.\n',
    ]);
  } finally {
    standIn.mock.restore();
  }
});

test('a partial download distinguishes sign-in, permission, missing files and temporary failures', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const id = url.split('/').at(-1);
    if (id === 'offline') throw new TypeError('Network error');
    if (id === 'ok') return new Response('kept');
    return new Response(null, { status: Number(id) });
  });
  const files = filesFor('401', '403', '404', '429', '503', 'offline', 'ok');
  const progress = [];
  const result = await gatherLibraryFiles(files, urlFor, (done) => progress.push(done));

  assert.deepEqual(progress, [1, 2, 3, 4, 5, 6, 7]);
  const entries = await contents(result);
  assert.deepEqual(entries.map(({ name }) => name), ['ok.txt', 'MISSING.txt']);
  const report = entries[1].bytes.toString();
  assert.match(report, /"401\.txt".*sign in/i);
  assert.match(report, /"403\.txt".*permission/i);
  assert.match(report, /"404\.txt".*no longer available/i);
  for (const name of ['429.txt', '503.txt', 'offline.txt']) {
    assert.ok(report.split('\n').some((line) => line.includes(`"${name}"`) && /try.*again/i.test(line)), report);
  }
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: 'Download started for 1 of 7 files. Sign in to Barkpark again to download “401.txt”. You don’t have permission to download “403.txt”. “404.txt” is no longer available. “429.txt”, “503.txt” and 1 more could not be fetched right now. Try Download all again. See MISSING.txt in the ZIP for details.',
    visible: true,
  });
});

test('MISSING.txt names the original filter even when read away from the Library', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('/ok') ? new Response('kept') : new Response(null, { status: Number(url.split('/').at(-1)) }));
  const report = async (filter) => {
    const result = await gatherLibraryFiles(filesFor('ok', '502', '401', '410'), urlFor, () => {}, undefined, filter);
    const entries = await contents(result);
    assert.deepEqual(entries.map((e) => e.name), ['ok.txt', 'MISSING.txt']);
    assert.equal(entries[0].bytes.toString(), 'kept');
    return entries[1].bytes.toString();
  };
  const header = 'These files from the Library are not in this ZIP:\n\n';
  const gone = '"410.txt": This file is no longer available.\n';
  assert.equal(await report(), header
    + '"502.txt": Could not be fetched right now. Try Download all again.\n'
    + '"401.txt": Sign in to Barkpark again, then try Download all again.\n' + gone);
  assert.equal(await report('Files'), 'Library filter: Files\n' + header
    + '"502.txt": Could not be fetched right now. Try Download all again under Files.\n'
    + '"401.txt": Sign in to Barkpark again, then try Download all again under Files.\n' + gone);
});

test('permanent failures alone do not suggest retrying or produce a ZIP to save', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(null, { status: Number(url.split('/').at(-1)) }));
  const files = filesFor('401', '403', '404', '415', 'no-url');
  const result = await gatherLibraryFiles(files, (id) => id === 'no-url' ? null : urlFor(id), () => {});

  assert.deepEqual(result.entries, []);
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: 'No files downloaded. Sign in to Barkpark again to download “401.txt”. You don’t have permission to download “403.txt”. “404.txt”, “no-url.txt” are no longer available. Barkpark refused “415.txt”.',
    visible: true,
  });
});

test('ZIP names remain distinct on a case-insensitive filesystem and stay inside the archive root', async (t) => {
  const names = ['Report.txt', 'report.txt', 'report (2).txt', '../foo\\bar\x00.txt', 'é.txt', 'e\u0301.TXT', 'missing.TXT'];
  t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('/gone') ? new Response(null, { status: 404 }) : new Response(url));
  const files = [...names.map((name, i) => ({ id: String(i), name })), ...filesFor('gone')];
  const result = await gatherLibraryFiles(files, urlFor, () => {});
  const entries = await contents(result);

  assert.deepEqual(entries.map(({ name }) => name), [
    'Report.txt', 'report (3).txt', 'report (2).txt', '--foo-bar-.txt', 'é.txt', 'é (2).TXT', 'missing (2).TXT', 'MISSING.txt',
  ]);
  assert.deepEqual(entries.slice(0, -1).map(({ bytes }) => bytes.toString()), names.map((_, i) => urlFor(i)));

  const full = await gatherLibraryFiles([{ id: '0', name: 'MISSING.txt' }], urlFor, () => {});
  assert.deepEqual((await contents(full)).map(({ name }) => name), ['MISSING.txt']);
});

function chunkedResponse({ count, bytes = MiB, value = 0, onChunk = () => {}, onCancel = () => {}, fail = false }) {
  return new Response(new ReadableStream({
    pull(controller) {
      if (count-- === 0) {
        if (fail) controller.error(new Error('Connection lost mid-body'));
        else controller.close();
        return;
      }
      onChunk(bytes);
      controller.enqueue(new Uint8Array(bytes).fill(value));
    },
    cancel: onCancel,
  }, { highWaterMark: 0 }));
}

test('a 48 MiB batch, over the old 32 MiB cap, is kept whole under the 256 MiB cap', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => chunkedResponse({ count: 16, value: Number(url.split('-').at(-1)) }));

  const result = await gatherLibraryFiles(filesFor('part-1', 'part-2', 'part-3'), urlFor, () => {});
  assert.equal(result.tooLarge, false);
  assert.deepEqual(result.missed, []);
  assert.deepEqual(result.entries.map(({ name, bytes }) => [name, bytes.length]), [
    ['part-1.txt', 16 * MiB], ['part-2.txt', 16 * MiB], ['part-3.txt', 16 * MiB],
  ]);
  result.entries.forEach(({ bytes }, i) => assert.ok(bytes.every((byte) => byte === i + 1)));
  assert.deepEqual(libraryDownloadMessage(result, 3), { text: 'Download started for 3 files.', visible: false });
});

test('the 256 MiB cap cancels real chunked bodies just past it, before an oversized batch is read', async (t) => {
  assert.equal(ZIP_BUDGET, 256 * MiB);
  let produced = 0;
  let cancelled = 0;
  t.mock.method(globalThis, 'fetch', async () => chunkedResponse({
    count: 50,
    bytes: 4 * MiB,
    value: 7,
    onChunk: (bytes) => { produced += bytes; },
    onCancel: () => { cancelled++; },
  }));

  const result = await gatherLibraryFiles(filesFor('large-a', 'large-b'), urlFor, () => {});
  assert.equal(result.tooLarge, true);
  assert.ok(produced > 256 * MiB && produced <= 264 * MiB, `pulled ${produced / MiB} MiB of 400`);
  assert.equal(cancelled, 2);
  const { text, visible } = libraryDownloadMessage(result, 2);
  assert.equal(visible, true);
  assert.equal(text, TOO_LARGE);
  assert.match(text, /memory.*256 MiB/);
  assert.match(text, /Show only Pictures or Files.*fewer at once/);
});

test('Content-Length past the 256 MiB cap stops the batch: one file before its body is read, three said to be 100 MB each', async (t) => {
  let pulled = 0;
  const said = (bytes) => async () => {
    const response = chunkedResponse({ count: 1, bytes: 1, onChunk: () => { pulled++; } });
    return new Response(response.body, { headers: { 'content-length': String(bytes) } });
  };
  t.mock.method(globalThis, 'fetch', said(300 * MiB));
  assert.equal((await gatherLibraryFiles(filesFor('huge'), urlFor, () => {})).tooLarge, true);
  assert.equal(pulled, 0);

  t.mock.method(globalThis, 'fetch', said(100_000_000));
  assert.equal((await gatherLibraryFiles(filesFor('a', 'b', 'c'), urlFor, () => {})).tooLarge, true);
});

test('bytes from an interrupted body give their budget back to the next file', async (t) => {
  let resume;
  const mayReadSecond = new Promise((resolve) => { resume = resolve; });
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/interrupted')) return chunkedResponse({ count: 20, fail: true });
    await mayReadSecond;
    return chunkedResponse({ count: 20, value: 42 });
  });

  // A 32 MiB budget: the 20 MiB read before the break and the 20 MiB kept would not both fit.
  const result = await gatherLibraryFiles(filesFor('interrupted', 'kept'), urlFor, resume, 32 * MiB);
  assert.equal(result.tooLarge, false);
  const [kept, report] = await contents(result);
  assert.equal(kept.name, 'kept.txt');
  assert.equal(kept.bytes.length, 20 * MiB);
  assert.ok(kept.bytes.every((byte) => byte === 42));
  assert.match(report.bytes.toString(), /"interrupted\.txt".*try.*again/i);
});

test('what a download does and says is kept by bot, outside the panel; its line goes with the next bot once it was on show, and waits till then', () => {
  let heard = 0;
  const off = hearDownloads(() => { heard++; });
  const from = lastTold().event;
  setGetting('ada', { done: 0, of: 2 });
  sayDownload('ada', 'Preparing', false);
  assert.deepEqual([gettingOf('ada'), gettingOf('bea'), noteOf('ada'), lastTold()], [{ done: 0, of: 2 }, undefined, undefined, { event: from + 1, text: 'Preparing' }]);
  const same = gettingOf('ada');
  assert.equal(gettingOf('ada'), same, 'the same object till it changes: React asks again and again');
  // Bea is opened, and it ends there: told at once, and kept for Ada's Library, past any bot opened meanwhile.
  dropRead('bea');
  sayDownload('ada', 'No files downloaded.', true); setGetting('ada', null);
  assert.deepEqual([gettingOf('ada'), noteOf('ada'), noteOf('bea'), lastTold().text], [undefined, 'No files downloaded.', undefined, 'No files downloaded.']);
  dropRead('cleo'); noteRead('bea'); dropRead('ada');
  assert.equal(noteOf('ada'), 'No files downloaded.', 'nobody has seen it yet');
  // On show in Ada's Library: it stays while she is open, and goes with the next bot.
  noteRead('ada'); dropRead('ada');
  assert.equal(noteOf('ada'), 'No files downloaded.');
  dropRead('bea');
  assert.equal(noteOf('ada'), undefined);
  // Told again in the same words: news again, and not taken for seen because the last one was.
  sayDownload('ada', 'No files downloaded.', true); noteRead('ada');
  sayDownload('ada', 'No files downloaded.', true); dropRead('bea');
  assert.deepEqual([lastTold().event, noteOf('ada')], [from + 4, 'No files downloaded.']);
  sayDownload('ada', 'Download started for 2 files.', false);
  assert.equal(noteOf('ada'), undefined, 'one that went well leaves no line');
  const n = heard; off(); setGetting('ada', null);
  assert.deepEqual([n, heard], [7, 7], 'each change is heard, and none once it is let go');
});
