// Same-named files of one message read numbered in the Library and in the composer too, as their cards
// do (fileNumbers.ts; Grok 1.2.3, oracle-main-1600): before this the Library listed two identical
// "note.txt" rows and the composer two identical cards. Each still opens under the name as sent.
// Control: one note.txt alone reads note.txt. Run on the live page (behaviour.mjs, after fileNumbers).
import { downloadAndClose } from './text-reader.mjs';

export async function fileNumbersEverywhere({ check, precondition, ev, open, base, until, stub, session }) {
  // The Library: a stored message with two note.txt, then one with a note.txt alone (newest first).
  const att = (id, name) => ({ id, media_type: 'text/plain', byte_size: 7, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'two notes', attachments: [att('e'.repeat(64), 'note.txt'), att('f'.repeat(64), 'note.txt')] },
    { seq: 2, role: 'user', source_markdown: 'one note', attachments: [att('9'.repeat(64), 'note.txt')] },
  ];
  await open(`${base}/`);
  await until(async () => (await ev(() => document.querySelectorAll('.turn-attached').length)) >= 2, 30000, 'the stored rows').catch(() => {});
  await ev(() => [...document.querySelectorAll('aside.details [role=tab]')].find((t) => t.textContent.trim() === 'Library')?.click());
  const library = () => ev(() => [...document.querySelectorAll('aside.details .library-items .library-item')]
    .map((b) => [b.getAttribute('aria-label'), b.querySelector('.library-name')?.textContent ?? null]));
  await until(async () => (await library()).length === 3, 8000, 'the Library items').catch(() => {});
  const listed = await library();
  precondition('the Library is open with the three stored files', listed.length === 3, listed);
  check('a stored message with two note.txt lists Open note.txt (1) and Open note.txt (2) in the Library; control: one note.txt alone in its own message reads note.txt',
    JSON.stringify(listed) === JSON.stringify([['Open note.txt', 'note.txt'], ['Open note.txt (2)', 'note.txt (2)'], ['Open note.txt (1)', 'note.txt (1)']]), { listed });

  // A press on the Library's "note.txt (2)" opens it under the name it was sent with.
  const reader = () => ev(() => ({ name: document.querySelector('.text-reader .reader-name')?.textContent ?? null, tabs: window.__opened }));
  try {
    await ev(() => { window.__ownOpen = window.open; window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
    const before = await reader(), rows = (await library()).filter(([label]) => label === 'Open note.txt (2)').length;
    precondition('note.txt (2) has one row, with no reader open and no new tab asked for', rows === 1 && before.name === null && before.tabs.length === 0, { rows, before });
    await ev(() => [...document.querySelectorAll('aside.details .library-item')].find((b) => b.getAttribute('aria-label') === 'Open note.txt (2)').click());
    const came = await until(async () => (await reader()).name !== null, 5000, 'the reader').then(() => true, () => false);
    const read = await reader();
    await downloadAndClose(ev);
    const { tabs: opened } = await reader();
    check('a press on the Library\'s note.txt (2) opens the reader of that very row and no tab, and its Download opens it at our route under the name as sent (name=note.txt)',
      came && read.name === 'note.txt (2)' && read.tabs.length === 0 && opened.length === 1 && opened[0][0] === `/api/chat/${session}/attachments/${'f'.repeat(64)}?name=note.txt`, { came, read, opened });
  } finally {
    await ev(() => { if (window.__ownOpen) window.open = window.__ownOpen; delete window.__ownOpen; delete window.__opened; });
  }

  // The composer: one note.txt waiting reads note.txt; a second one numbers both.
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
  const pick = (...files) => ev((files) => {
    const input = document.querySelector('.composer-wrap input[type=file]');
    const dt = new DataTransfer();
    for (const [name, words] of files) dt.items.add(new File([words], name, { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, files);
  const waiting = () => ev(() => [...document.querySelectorAll('.composer-attachments .attach-file:not([data-read=reading])')].map((x) => ({
    item: x.getAttribute('aria-label'),
    open: x.querySelector('.attach-file-open')?.getAttribute('aria-label') ?? null,
    shown: x.querySelector('.file-name')?.textContent.replace(/ /g, ' ').trim() ?? null,
    remove: x.querySelector('.attach-file-remove')?.getAttribute('aria-label') ?? null,
  })));
  const empty = (await waiting()).length === 0;
  precondition('nothing waits in the composer', empty, { empty });
  await pick(['note.txt', 'the first\n']);
  await until(async () => (await waiting()).length === 1, 5000, 'the first card').catch(() => {});
  const one = await waiting();
  await pick(['note.txt', 'the second\n']);
  await until(async () => (await waiting()).length === 2, 5000, 'the second card').catch(() => {});
  const two = await waiting();
  check('two note.txt picked into the composer read note.txt (1) and (2), their Remove buttons keep the name as picked; control: one note.txt reads note.txt',
    JSON.stringify(one) === JSON.stringify([{ item: 'note.txt', open: 'Open note.txt', shown: 'note.txt', remove: 'Remove note.txt' }])
      && JSON.stringify(two) === JSON.stringify([
        { item: 'note.txt (1)', open: 'Open note.txt (1)', shown: 'note.txt (1)', remove: 'Remove note.txt' },
        { item: 'note.txt (2)', open: 'Open note.txt (2)', shown: 'note.txt (2)', remove: 'Remove note.txt' },
      ]), { one, two });

  // Each note has a copy under another name. Remove just the first numbered card.
  const line = () => ev(() => document.querySelector('.composer-wrap .picture-refused')?.textContent ?? null);
  const remove = () => ev(() => document.querySelector('.composer-attachments .attach-file-remove')?.click());
  await pick(['first.txt', 'the first\n'], ['second.txt', 'the second\n']);
  const both = 'first.txt and second.txt are in this message already';
  await until(async () => (await line()) === both, 5000, 'both copies refused').catch(() => {});
  const before = await line();
  precondition('each numbered note has a refused copy', before === both && (await waiting()).length === 2, { before });
  await remove();
  await until(async () => (await waiting()).length === 1, 3000, 'one note left').catch(() => {});
  const left = await waiting(), after = await line();
  check('removing note.txt (1) leaves the reason second.txt has no card beside the remaining note.txt',
    left.length === 1 && left[0].item === 'note.txt' && after === 'second.txt is in this message already', { left, after });
  await remove();
  await until(async () => (await waiting()).length === 0, 3000, 'the box to empty').catch(() => {});
  const last = await line();
  check('removing the last note clears the last copy warning', !(await waiting()).length && last === null, { last });
}
