// Library's Download all and a file Barkpark answers 425 Too Early for (app/src/chat/library-download.ts failure).
// A 425 asks the client to send the request again later, as a 408 or 429 does: the picture viewer reads it
// as "could not be loaded just now" with Try again (components/pictureFailure.ts). Download all did not:
// a 425 fell to "Barkpark refused" in its status line and in MISSING.txt, as if the file were turned down
// for good, when trying again in a moment gets it.
// Node only: fetch is a stand-in, so no browser and no Barkpark.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gatherLibraryFiles, libraryDownloadMessage } from '../app/src/chat/library-download.ts';

const filesFor = (...ids) => ids.map((id) => ({ id, name: `${id}.txt` }));
const urlFor = (id) => `/attachments/${id}`;

test('a file answered 425 Too Early reads "try again", as a 429 does, never "refused"', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => new Response(null, { status: Number(url.split('/').at(-1)) }));
  const files = filesFor('429', '425');
  const result = await gatherLibraryFiles(files, urlFor, () => {});

  assert.deepEqual(result.missed, [
    { name: '429.txt', why: 'temporary' },
    { name: '425.txt', why: 'temporary' },
  ]);
  assert.deepEqual(libraryDownloadMessage(result, files.length), {
    text: 'No files downloaded. “429.txt”, “425.txt” could not be fetched right now. Try Download all again.',
    visible: true,
  });
});

test('beside a saved file, a 425 is listed in MISSING.txt as one to fetch again', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => (url.endsWith('/ok') ? new Response('kept') : new Response(null, { status: 425 })));
  const files = filesFor('ok', 'early');
  const result = await gatherLibraryFiles(files, urlFor, () => {});

  assert.equal(result.saved, 1);
  const report = new TextDecoder().decode(result.entries.find((e) => e.name === 'MISSING.txt').bytes);
  assert.match(report, /"early\.txt": Could not be fetched right now\. Try Download all again\./);
  assert.doesNotMatch(report, /refused/);
  assert.equal(
    libraryDownloadMessage(result, files.length).text,
    'Download started for 1 of 2 files. “early.txt” could not be fetched right now. Try Download all again. See MISSING.txt in the ZIP for details.',
  );
});
