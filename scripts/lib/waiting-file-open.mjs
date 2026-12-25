// A press on the name of a file waiting in the composer opens its own bytes in a new tab before it is
// sent (Attachments.tsx): a text file as text/plain. Nothing is sent and the card stays. Control: the
// card's remove button still removes it. Before this the card's name did nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the waiting viewer).
export async function waitingFileOpen({ check, precondition, ev, open, base, until, stub, click }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const TEXT = 'a note to check before it goes\n';
  // Picked on the chooser as a pick sets it: the file lands in input.files and a change event fires.
  await ev((x) => {
    const input = document.querySelector('.convo > .composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([x], 'note.txt', { type: 'text/plain' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, TEXT);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-file:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    at: (() => { const b = document.querySelector('.convo > .composer-wrap button[aria-label="Open note.txt"]'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })(),
  }));
  // Its Open button is there before the file is read: read is when it waits.
  await until(async () => (await seen()).waiting.length, 5000, 'the note.txt card, read').catch(() => {});
  const s = await seen();
  precondition('a picked note.txt waits in the composer as a file card with an Open note.txt button', s.at && JSON.stringify(s.waiting) === '["note.txt"]', { s });
  if (!s.at) return;

  await ev(() => { window.__opened = []; window.__open = window.open; window.open = (...a) => { window.__opened.push(a); return null; }; });
  await click(...s.at);
  await until(() => ev(() => window.__opened.length > 0), 3000, 'a new tab').catch(() => {});
  const tab = await ev(async () => {
    const o = window.__opened;
    window.open = window.__open;
    const u = o[0]?.[0];
    if (!u) return { count: o.length };
    const r = await fetch(u);
    return { count: o.length, url: u, target: o[0][1], type: r.headers.get('content-type'), body: await r.text() };
  });
  const after = await seen();
  check('a picked note.txt waiting in the composer: a press on Open note.txt opens one new tab whose body reads its text, the chip stays and nothing is sent',
    tab.count === 1 && tab.url?.startsWith('blob:') && tab.target === '_blank' && /^text\/plain/.test(tab.type ?? '') && tab.body === TEXT
      && JSON.stringify(after.waiting) === '["note.txt"]' && stub.sent.length === sent0 && stub.uploads.length === up0, { tab, after, sent: stub.sent.length - sent0 });

  // Control: the remove button beside it still only removes it.
  await ev(() => document.querySelector('.convo > .composer-wrap button[aria-label="Remove note.txt"]')?.click());
  await until(async () => (await seen()).waiting.length === 0, 3000, 'the card to go').catch(() => {});
  const gone = await seen();
  check('control: Remove note.txt removes the waiting card and nothing is sent', gone.waiting.length === 0 && stub.sent.length === sent0, { gone });
}
