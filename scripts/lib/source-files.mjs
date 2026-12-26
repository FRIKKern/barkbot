// A source file is taken as text whatever type the browser guessed: a .ts arrives typed video/mp2t,
// which the box refused as "not a picture, a text file or a PDF". Barkpark still judges the bytes at
// the send. The chooser also offers the common source kinds (.py, .go, .rs, .tsx, .html, ...).
// Control: a real video (b.mp4, video/mp4) is still refused. Run on the live page (behaviour.mjs).
export async function sourceFiles({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.composer-wrap input[type=file]')), 15000, 'the composer').catch(() => {});
  const empty = await ev(() => document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])').length === 0);
  precondition('the composer has its file chooser and nothing waits in it', empty, { empty });
  if (!empty) return;
  // Set on the chooser as a pick sets it: the files land in input.files and a change event fires.
  const pick = (name, type, text) => ev(([n, t, x]) => {
    const input = document.querySelector('.composer-wrap input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File([x], n, { type: t }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, [name, type, text]);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.composer-attachments [role=listitem]:not([data-read=reading])')].map((x) => x.getAttribute('aria-label') ?? ''),
    line: document.querySelector('.composer-wrap .composer-refused')?.textContent ?? null,
    accept: document.querySelector('.composer-wrap input[type=file]')?.getAttribute('accept') ?? '',
  }));
  await pick('b.mp4', 'video/mp4', 'not a video');
  await until(async () => (await seen()).line?.includes('b.mp4'), 5000, 'the refusal line').catch(() => {});
  const video = await seen(); // the next pick clears this line
  await pick('a.ts', 'video/mp2t', 'export const a = 1\n');
  await until(async () => (await seen()).waiting.length === 1, 5000, 'the a.ts card').catch(() => {});
  const s = await seen();
  const accept = s.accept.split(',');
  check('a File a.ts of type video/mp2t set on the chooser waits as a file card; control: b.mp4 of type video/mp4 is still refused; the chooser offers .ts, .tsx, .py, .go, .rs and .html',
    video.waiting.length === 0 && /b\.mp4/.test(video.line ?? '') && s.waiting.length === 1 && /a\.ts/.test(s.waiting[0]) && !/a\.ts/.test(s.line ?? '')
      && ['.ts', '.tsx', '.py', '.go', '.rs', '.html'].every((x) => accept.includes(x)), { video, s });
}
