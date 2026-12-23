// A move in the picture viewer is said once through a polite live region out of sight,
// "<name>, 2 of 3"; opening it says nothing more than its dialog's name. Before, the caption and the
// media group's label changed silently, so stepping through pictures told a screen reader nothing.
// Run on the live page against the stand-in Barkpark (behaviour.mjs, right after pictureViewer).
import { createHash } from 'node:crypto';

const NAMES = ['one.png', 'two.png', 'three.png'];

export async function viewerAnnounce({ check, precondition, ev, open, base, until, key, stub, click, session }) {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const ids = NAMES.map((n) => createHash('sha256').update(`viewer announce ${n}`).digest('hex'));
  ids.forEach((id) => stub.pictures.set(`${session}/${id}`, { data: PNG.toString('base64'), media_type: 'image/png' }));
  stub.rows = [{ seq: 1, role: 'user', source_markdown: 'three pictures', attachments: ids.map((id, i) => ({ id, media_type: 'image/png', byte_size: PNG.length, url: `/v1/chat/sessions/${session}/attachments/${id}`, name: NAMES[i] })) }];
  await open(`${base}/`);
  const tiles = () => ev(() => [...document.querySelectorAll('.turn-attached .picture-tiles .tile-open')].map((t) => { const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  await until(async () => (await tiles()).length >= 1, 30000, 'the tiles').catch(() => {});
  const t = await tiles();
  precondition('the stored row with three pictures shows its tiles', t.length >= 1, { t: t.length });
  const seen = () => ev(() => {
    const d = document.querySelector('[role=dialog].viewer');
    if (!d) return { open: false };
    const all = [...d.querySelectorAll('[role=status]')], s = all.filter((x) => x.matches('.viewer-said'));
    const r = s[0]?.getBoundingClientRect();
    return {
      open: true,
      line: d.querySelector('.viewer-caption')?.textContent,
      statuses: s.length,
      said: s[0]?.textContent ?? null,
      others: all.filter((x) => !s.includes(x)).map((x) => x.textContent).join(''), // the message box has one of its own, empty until it has something to say
      live: s[0]?.getAttribute('aria-live') ?? null,
      small: !!r && r.width <= 1 && r.height <= 1,
    };
  });
  if (t[0]) await click(...t[0]);
  await until(async () => (await seen()).open, 3000, 'the viewer').catch(() => {});
  const start = await seen();
  precondition('the first tile opens the viewer at "one.png · 1 / 3"', start.open && start.line === 'one.png · 1 / 3', { start });
  check('a three-picture message opened at the first: the viewer has one polite status of its own, out of sight, and it and any other in it are empty (opening says nothing more than the dialog\'s name)',
    start.statuses === 1 && start.said === '' && start.others === '' && start.live === 'polite' && start.small, { start });
  await key('ArrowRight');
  await until(async () => (await seen()).said === 'two.png, 2 of 3', 2000, 'the status').catch(() => {});
  const right = await seen();
  check('Right makes the viewer\'s status read "two.png, 2 of 3" (it had no status before), and no other says anything; control: the caption still reads "two.png · 2 / 3"',
    right.said === 'two.png, 2 of 3' && right.line === 'two.png · 2 / 3' && right.statuses === 1 && right.others === '', { right });
  await key('Escape');
  stub.rows = [];
  ids.forEach((id) => stub.pictures.delete(`${session}/${id}`));
}
