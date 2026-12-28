// A press on Share puts its result in the page's polite status region beside the button, so a
// screen reader says what happened: 'Copied' with a stored conversation.
// Control: with no message, the region says 'Nothing to share yet'.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after shareCopy).
// The settled controls share the app's boundary. The earlier app has no marker, so its controls
// can still run alongside the early presses in save-markdown without waiting on a missing attribute.
export const waitForStored = (ev, until) => until(() => ev(() => {
  const share = document.querySelector('header.convo-head button.share');
  return !!share && (!share.hasAttribute('data-stored') || share.dataset.stored === 'known');
}), 15000, 'the conversation to finish loading');

export async function shareStatus({ check, precondition, ev, open, base, until, stub }) {
  const stubClipboard = () => ev(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } });
  });
  const press = () => ev(() => document.querySelector('header.convo-head button.share')?.click());
  const look = () => ev(() => {
    const r = document.querySelector('header.convo-head [role=status]');
    return { region: !!r, live: r?.getAttribute('aria-live') ?? null, said: r?.textContent ?? null, copied: window.__copied?.length ?? null };
  });

  // Control: no stored rows.
  stub.rows = [];
  await open(`${base}/`);
  await waitForStored(ev, until);
  const before = await look();
  precondition('the status region is on the page before Share is pressed, and empty', before.region && !before.said, before);
  await stubClipboard();
  await press();
  await until(async () => !!(await look()).said, 3000, 'the share status').catch(() => {});
  const bare = await look();
  check('control: Share with no message puts Nothing to share yet in the polite status region',
    bare.live === 'polite' && bare.said === 'Nothing to share yet' && bare.copied === 0, bare);

  stub.rows = [
    { seq: 1, role: 'user', source_markdown: 'status question', inserted_at: '2026-11-30T10:00:00Z' },
    { seq: 2, role: 'assistant', source_markdown: 'status answer', inserted_at: '2026-11-30T10:01:00Z' },
  ];
  await open(`${base}/`);
  await until(async () => /status answer/.test(await ev(() => document.body.innerText)), 30000, 'the stored rows').catch(() => {});
  precondition('the stored rows are on the page', /status answer/.test(await ev(() => document.body.innerText)), {});
  await waitForStored(ev, until);
  await stubClipboard();
  await press();
  await until(async () => (await look()).said === 'Copied', 3000, 'the Copied status').catch(() => {});
  const done = await look();
  check('a press on Share with a stored conversation puts Copied in the polite status region',
    done.live === 'polite' && done.said === 'Copied' && done.copied === 1, done);

  stub.rows = [];
}
