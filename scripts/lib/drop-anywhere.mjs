// A file dropped anywhere on the conversation (main.convo: the transcript, the header) waits in the
// composer as one dropped on the box does, with the same refusals. Before, only the box took a drop:
// one on the transcript was silently ignored. Control: a drop on the rail adds nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, after the waiting viewer).
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

export async function dropAnywhere({ check, precondition, ev, open, base, until, stub }) {
  stub.rows = [];
  await open(`${base}/`);
  await until(() => ev(() => !!document.querySelector('.convo > .composer-wrap .composer') && !!document.querySelector('.convo [role=log]') && !!document.querySelector('.rail')), 15000, 'the composer, transcript and rail').catch(() => {});
  const ready = await ev(() => !!document.querySelector('.convo [role=log]') && !!document.querySelector('.rail') && document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])').length === 0);
  precondition('the conversation shows its transcript, the rail is there, and nothing waits in the composer', ready, { ready });
  if (!ready) return;
  const sent0 = stub.sent.length, up0 = stub.uploads.length;
  const drop = (selector, name, type) => ev(([sel, n, t, b64]) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], n, { type: t }));
    const e = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
    document.querySelector(sel).dispatchEvent(e);
    return e.defaultPrevented;
  }, [selector, name, type, PNG]);
  const seen = () => ev(() => ({
    waiting: [...document.querySelectorAll('.convo > .composer-wrap .attach-pic:not([data-read=reading])')].map((x) => x.getAttribute('aria-label')),
    line: document.querySelector('.convo > .composer-wrap .composer-refused')?.textContent ?? null,
  }));

  // Control first: a drop on the rail is kept from the browser, and nothing waits.
  const railStopped = await drop('.rail', 'rail.png', 'image/png');
  await new Promise((r) => setTimeout(r, 500));
  const rail = await seen();
  // A PNG dropped on the transcript waits in the composer.
  const logStopped = await drop('.convo [role=log]', 'onlog.png', 'image/png');
  await until(async () => (await seen()).waiting.length === 1, 5000, 'the dropped picture').catch(() => {});
  const log = await seen();
  check('a PNG dropped on the transcript waits in the composer; control: one dropped on the rail does not (a drop off the box was ignored before)',
    railStopped && rail.waiting.length === 0 && logStopped && log.waiting.length === 1 && /onlog\.png/.test(log.waiting[0] ?? '')
      && stub.sent.length === sent0 && stub.uploads.length === up0, { rail, log, sent: stub.sent.length - sent0 });
  // The same refusals: a HEIC dropped on the header is refused as one dropped on the box is.
  await drop('.convo-head', 'onhead.heic', 'image/heic');
  await until(async () => (await seen()).line?.includes('onhead.heic'), 5000, 'the refusal line').catch(() => {});
  const head = await seen();
  check('a HEIC dropped on the header is refused in the line as on the box, and only the PNG waits',
    (head.line ?? '').includes('onhead.heic is a picture BarkBot cannot send') && head.waiting.length === 1, { head });
  // Leave the box empty for what runs next.
  await ev(() => document.querySelectorAll('.convo > .composer-wrap .attach-pic-remove').forEach((b) => b.click()));
}
