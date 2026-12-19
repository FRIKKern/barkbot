// Library's Download all and a file Barkpark answers 410 Gone for (app/src/chat/library-download.ts failure).
// A 410 says the file was there and is gone for good, as a 404 does: the picture viewer reads both as
// "no longer there" (components/pictureFailure.ts) and Check for updates reads both as not found
// (chat/version.ts). Download all read only 404 so: a 410 fell to "Barkpark refused" in its status line and
// in MISSING.txt, as if the server had turned the request down, when the file is simply no longer there.
// Node only: fetch is a stand-in, so no browser and no Barkpark.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gatherLibraryFiles, libraryDownloadMessage } from '../app/src/chat/library-download.ts';

const filesFor = (...ids) => ids.map((id) => ({ id, name: `${id}.txt` }));
const urlFor = (id) => `/attachments/${id}`;

test('a file answered 410 Gone reads "no longer available", as a 404 does, never "refused"', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(null, { status: Number(url.split('/').at(-1)) }));
  const files = filesFor('404', '410');
  const result = await gatherLibraryFiles(files, urlFor, () => {});

  assert.deepEqual(result.missed, [
    { name: '404.txt', why: 'missing' },
    { name: '410.txt', why: 'missing' },
  ]);
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: 'No files downloaded. “404.txt”, “410.txt” are no longer available.',
    visible: true,
  });
});

test('beside a saved file, a 410 is listed in MISSING.txt as no longer available', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => (url.endsWith('/ok') ? new Response('kept') : new Response(null, { status: 410 })));
  const files = filesFor('ok', 'gone');
  const result = await gatherLibraryFiles(files, urlFor, () => {});

  assert.equal(result.saved, 1);
  const report = new TextDecoder().decode(result.entries.find((e) => e.name === 'MISSING.txt').bytes);
  assert.match(report, /"gone\.txt": This file is no longer available\./);
  assert.doesNotMatch(report, /refused/);
  assert.equal(
    libraryDownloadMessage(result, files.length).text,
    'Download started for 1 of 2 files. “gone.txt” is no longer available. See MISSING.txt in the ZIP for details.',
  );
});
