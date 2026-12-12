import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gatherLibraryFiles, libraryDownloadMessage } from '../app/src/chat/library-download.ts';

const filesFor = (...ids) => ids.map((id) => ({ id, name: `${id}.txt` }));
const urlFor = (id) => `/attachments/${id}`;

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
  assert.deepEqual(completed.entries.map(({ name, bytes }) => [name, new TextDecoder().decode(bytes)]), [
    ['newer.txt', 'newer'],
    ['older.txt', 'older'],
  ]);
  assert.deepEqual(libraryDownloadMessage(completed, 2), { text: 'Download started for 2 files.', visible: false });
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
  assert.deepEqual(result.failures, { signIn: 1, denied: 1, missing: 1, temporary: 3 });
  assert.deepEqual(result.entries.map((entry) => entry.name), ['ok.txt']);
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: 'Download started for 1 of 7 files. Sign in to Barkpark again to download 1 file. You don’t have permission to download 1 file. 1 file is no longer available. 3 files could not be fetched right now. Try Download all again.',
    visible: true,
  });
});

test('permanent failures alone do not suggest retrying or produce a ZIP to save', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(null, { status: Number(url.split('/').at(-1)) }));
  const files = filesFor('401', '403', '404', '415', 'no-url');
  const result = await gatherLibraryFiles(files, (id) => id === 'no-url' ? null : urlFor(id), () => {});

  assert.deepEqual(result.entries, []);
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: 'No files downloaded. Sign in to Barkpark again to download 1 file. You don’t have permission to download 1 file. 2 files are no longer available. Barkpark refused 1 file.',
    visible: true,
  });
});
