// A number another file of the message already reads is skipped (fileNumbers.ts): a stored message
// with note.txt, a file sent as "note.txt (1)" and note.txt reads "note.txt (2)", "note.txt (1)" and
// "note.txt (3)". Before this the two note.txt read (1) and (2) beside the card already reading
// note.txt (1), so two cards shared a label and an Open name. Each still opens under the name as sent.
// Control: two note.txt alone still read (1) and (2). Run on the live page (behaviour.mjs, after fileNumbers).
import { downloadAndClose } from './text-reader.mjs';

export async function fileNumbersTaken({ check, precondition, ev, open, base, until, stub, session }) {
  const att = (id, name) => ({ id, media_type: 'text/plain', byte_size: 7, url: `/v1/chat/sessions/${session}/attachments/${id}`, name });
  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'three notes', attachments: [att('1'.repeat(64), 'note.txt'), att('2'.repeat(64), 'note.txt (1)'), att('3'.repeat(64), 'note.txt')] },
    { seq: 2, role: 'user', source_markdown: 'two notes', attachments: [att('4'.repeat(64), 'note.txt'), att('5'.repeat(64), 'note.txt')] },
    { seq: 3, role: 'user', source_markdown: 'three menus', attachments: [att('6'.repeat(64), 'Café.txt'), att('7'.repeat(64), 'Cafe\u0301.txt (1)'), att('8'.repeat(64), 'Cafe\u0301.txt')] },
  ];
  // Each message's file cards, top to bottom: [its Open name, the name the card shows].
  const cards = () => ev(() => [...document.querySelectorAll('.turn-attached')].map((t) => [...t.querySelectorAll('.file-card')]
    .map((c) => [c.getAttribute('aria-label'), c.querySelector('.file-name')?.textContent.replace(/\u00a0/g, ' ').trim() ?? null])).filter((g) => g.length));
  await open(`${base}/`);
  await until(async () => (await cards()).length === 3, 15000, 'the stored cards').catch(() => {});
  const stored = await cards();
  precondition('three stored messages show their file cards (three, two, three)', stored.length === 3 && stored[0].length === 3 && stored[1].length === 2 && stored[2].length === 3, stored);
  const opens = (stored[0] ?? []).map((c) => c[0]);
  check('a stored row with note.txt, note.txt (1) and note.txt shows three distinct Open names, note.txt (1) once; control: two note.txt alone still read (1) and (2)',
    new Set(opens).size === 3 && opens.filter((o) => o === 'Open note.txt (1)').length === 1
      && JSON.stringify(stored.slice(0, 2)) === JSON.stringify([
        [['Open note.txt (2)', 'note.txt (2)'], ['Open note.txt (1)', 'note.txt (1)'], ['Open note.txt (3)', 'note.txt (3)']],
        [['Open note.txt (1)', 'note.txt (1)'], ['Open note.txt (2)', 'note.txt (2)']],
      ]), { stored });
  check('both Café.txt cards skip the existing (1) in their labels and Open names even when the accent is stored separately',
    JSON.stringify(stored[2]) === JSON.stringify([
      ['Open Café.txt (2)', 'Café.txt (2)'], ['Open Cafe\u0301.txt (1)', 'Cafe\u0301.txt (1)'], ['Open Cafe\u0301.txt (3)', 'Cafe\u0301.txt (3)'],
    ]), { menus: stored[2] });

  // A press on "note.txt (3)" opens it under the name it was sent with.
  await ev(() => { window.__opened = []; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await ev(() => [...document.querySelectorAll('.turn-attached .file-card')].find((c) => c.getAttribute('aria-label') === 'Open note.txt (3)')?.click());
  await until(() => ev(() => !!document.querySelector('.text-reader')), 5000, 'the reader').catch(() => {});
  await downloadAndClose(ev);
  const opened = await ev(() => window.__opened);
  check('a press on the card note.txt (3) opens the reader, whose Download opens it at our route under the name as sent (name=note.txt)',
    opened.length === 1 && opened[0][0] === `/api/chat/${session}/attachments/${'3'.repeat(64)}?name=note.txt`, { opened });
  stub.rows = [];
}
